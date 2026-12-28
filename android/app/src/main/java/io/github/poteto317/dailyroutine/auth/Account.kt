package io.github.poteto317.dailyroutine.auth

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.TransactionOptions
import io.github.poteto317.dailyroutine.core.isoNow
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout

class Credentials(val email: String, val password: String, val register: Boolean) {
    fun problem(): String? = when {
        !Regex("""[^@\s]+@[^@\s]+""").matches(email) -> errorText("ERROR_INVALID_EMAIL")
        password.length < 6 -> errorText("ERROR_WEAK_PASSWORD")
        else -> null
    }
}

data class User(val uid: String, val email: String?, val anonymous: Boolean) {
    fun registration(now: String) = mapOf(
        "email" to email.orEmpty(),
        "displayName" to (email?.substringBefore('@') ?: if (anonymous) "匿名ユーザー" else ""),
        "isAdmin" to false, "isAnonymous" to anonymous, "isTestUser" to (email == "test@example.com"),
        "createdAt" to now, "updatedAt" to now,
    )
}

fun FirebaseUser.user() = User(uid, email, isAnonymous)

internal fun errorText(code: String) = when (code) {
    "ERROR_INVALID_EMAIL" -> "メールアドレスの形式を確認してください。"
    "ERROR_EMAIL_ALREADY_IN_USE" -> "このメールアドレスは既に使用されています。"
    "ERROR_WEAK_PASSWORD" -> "パスワードは6文字以上で設定してください。"
    "ERROR_WRONG_PASSWORD", "ERROR_INVALID_CREDENTIAL", "ERROR_USER_NOT_FOUND" ->
        "メールアドレスまたはパスワードが正しくありません。"
    "ERROR_NETWORK_REQUEST_FAILED" -> "通信状態を確認して再試行してください。"
    "ERROR_TOO_MANY_REQUESTS" -> "時間をおいてからもう一度お試しください。"
    else -> "認証できませんでした。入力内容と通信状態を確認してください。"
}

fun loginError(error: Exception): String = errorText(when (error) {
    is FirebaseNetworkException -> "ERROR_NETWORK_REQUEST_FAILED"
    is FirebaseAuthException -> error.errorCode
    else -> ""
})

suspend fun FirebaseAuth.login(request: Credentials?) {
    when {
        request == null -> signInAnonymously()
        request.register -> createUserWithEmailAndPassword(request.email, request.password)
        else -> signInWithEmailAndPassword(request.email, request.password)
    }.await()
}

suspend fun User.registerProfile(active: () -> Boolean) = withTimeout(30_000) {
    val db = FirebaseFirestore.getInstance()
    val account = db.collection("accounts").document(uid)
    val scope = currentCoroutineContext()
    db.runTransaction(TransactionOptions.Builder().setMaxAttempts(1).build()) { tx ->
        scope.ensureActive()
        if (!tx.get(account).exists()) {
            scope.ensureActive()
            check(active())
            tx.set(account, registration(isoNow()))
        }
    }.await()
    Unit
}

/** 管理者の判定にはサーバーで確認した専用レコードだけを使う。 */
fun User.watchGrant(onChange: (Boolean) -> Unit) = FirebaseFirestore.getInstance()
    .collection("accountAdminGrants").document(uid)
    .addSnapshotListener(MetadataChanges.INCLUDE) { doc, error ->
        onChange(error == null && doc != null && !doc.metadata.isFromCache &&
            !doc.metadata.hasPendingWrites() && doc.exists())
    }
