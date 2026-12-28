package io.github.poteto317.dailyroutine.account

import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Source
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.id
import io.github.poteto317.dailyroutine.core.isoNow
import kotlinx.coroutines.tasks.await

private val FirebaseFirestore.profiles get() = collection("accounts")
private val FirebaseFirestore.grants get() = collection("accountAdminGrants")

internal suspend fun Session.loadAccounts() = adminRequest { db, guard ->
    val profiles = db.profiles.fromServer(guard).associate { it.id to requireNotNull(it.data) }
    val admins = db.grants.fromServer(guard).map { it.id }.toSet()
    if (uid !in admins) throw AccountProblem("管理者権限を確認できませんでした。")
    accounts(profiles, admins)
}

internal suspend fun Session.saveAccount(change: AccountChange) = adminRequest { db, guard ->
    db.applyChange(uid, change, guard)
}

internal suspend fun Session.registerAccount(
    registration: Registration,
    onRegistered: (AccountChange.Create) -> Unit,
) = adminRequest { db, guard ->
    registration.problem()?.let { throw AccountProblem(it) }
    val access = db.grants.document(uid).get(Source.SERVER).await()
    guard()
    if (!access.exists() || access.metadata.isFromCache || access.metadata.hasPendingWrites()) {
        throw AccountProblem("管理者権限を確認できませんでした。")
    }
    val target = createAuthUser(registration, guard)
    guard()
    val change = AccountChange.Create(target, registration.profile())
    onRegistered(change)
    db.applyChange(uid, change, guard)
}

private suspend fun <T> Session.adminRequest(
    block: suspend (FirebaseFirestore, () -> Unit) -> T,
): T {
    if (!isAdmin) throw AccountProblem("管理者のみ利用できます。")
    return accountRequest(::isCurrent) { guard -> block(FirebaseFirestore.getInstance(), guard) }
}

private suspend fun FirebaseFirestore.applyChange(actor: String, change: AccountChange, guard: () -> Unit) {
    val profile = profiles.document(change.uid)
    val grant = grants.document(change.uid)
    writeOnce(guard) { tx ->
        val authorized = tx.get(grants.document(actor)).exists()
        val currentData = tx.get(profile).data
        val hasGrant = if (actor == change.uid) authorized else tx.get(grant).exists()
        val current = currentData?.let { account(change.uid, it, hasGrant) }
        guard()
        // 登録後に応答だけを失った場合は既存のプロフィールに上書きしない。
        if (change is AccountChange.Create && authorized && current != null &&
            current.email == change.profile.email && current.admin == change.profile.admin &&
            current.displayName == change.profile.displayName) return@writeOnce
        if (current == null && hasGrant) throw AccountProblem("既存の権限があります。一覧を確認してください。")
        val plan = change.plan(actor, authorized, current, isoNow())
        when {
            plan.fields == null -> tx.delete(profile)
            change is AccountChange.Create -> tx.set(profile, plan.fields)
            else -> tx.update(profile, plan.fields)
        }
        when (plan.grant) {
            GrantChange.KEEP -> Unit
            GrantChange.ADD -> tx.set(grant, emptyMap<String, Any>())
            GrantChange.REMOVE -> tx.delete(grant)
        }
    }
}

/** 管理者のセッションを切り替えず、登録に使う FirebaseApp を完了時に破棄する。 */
private suspend fun createAuthUser(form: Registration, guard: () -> Unit): String {
    val main = FirebaseApp.getInstance()
    val app = FirebaseApp.initializeApp(main.applicationContext, main.options, "register-" + id())
    val task = try {
        FirebaseAppCheck.getInstance(app).installAppCheckProviderFactory(
            PlayIntegrityAppCheckProviderFactory.getInstance(),
        )
        val auth = FirebaseAuth.getInstance(app)
        guard()
        auth.createUserWithEmailAndPassword(form.email, form.password).addOnCompleteListener {
            // 画面を離れた場合やタイムアウト時も SDK の処理完了まで後始末を残す。
            try {
                auth.signOut()
            } finally {
                app.delete()
            }
        }
    } catch (e: Exception) {
        app.delete()
        throw e
    }
    return requireNotNull(task.await().user?.uid)
}
