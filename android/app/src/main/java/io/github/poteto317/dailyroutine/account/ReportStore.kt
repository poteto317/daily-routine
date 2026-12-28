package io.github.poteto317.dailyroutine.account

import android.os.Build
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Source
import com.google.firebase.functions.FirebaseFunctionsException
import io.github.poteto317.dailyroutine.BuildConfig
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.callCloud
import io.github.poteto317.dailyroutine.core.isoNow
import java.util.Locale
import java.util.TimeZone
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject

private val reports = ReportRetries()

internal suspend fun Session.sendReport(body: ReportBody, images: List<ReportImage>) {
    reportProblem(body, images, BuildConfig.BUG_REPORT_IMAGES_ENABLED, isAnonymous)?.let { throw AccountProblem(it) }
    accountRequest(::isCurrent) { guard ->
        fun checkIdentity() {
            guard()
            val user = FirebaseAuth.getInstance().currentUser
            if (user == null || user.uid != uid || user.isAnonymous) throw AccountProblem(REPORT_LOGIN)
        }
        checkIdentity()
        ensureAppCheck()
        checkIdentity()
        val meta = reportMeta(
            BuildConfig.VERSION_NAME, "Android " + Build.VERSION.RELEASE, Locale.getDefault().toLanguageTag(),
            TimeZone.getDefault().id, isoNow(),
        )
        if (images.isEmpty()) {
            sendText(uid, body, meta, ::checkIdentity)
        } else {
            val payload = withContext(Dispatchers.Default) { body.imageRequest(meta, images) }
            checkIdentity()
            val result = callCloud("submitBugReportWithImages", payload)
            check(acceptedImageReport(result))
        }
    }
}

internal fun acceptedImageReport(result: JSONObject?): Boolean {
    val receipt = result?.opt("reportId") as? String ?: return false
    return receipt.isNotBlank() && '/' !in receipt
}

private suspend fun ensureAppCheck() {
    try {
        check(FirebaseAppCheck.getInstance().getAppCheckToken(false).await().token.isNotBlank())
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        throw AccountProblem("端末の認証ができません。通信状態を確認し、時間をおいて再度お試しください。")
    }
}

private suspend fun sendText(
    uid: String, body: ReportBody, meta: Map<String, String>, guard: () -> Unit,
) {
    val db = FirebaseFirestore.getInstance()
    val collection = db.collection("bugReports")
    reports.submit(uid, body, alreadySaved = { id ->
        guard()
        try {
            val saved = collection.document(id).get(Source.SERVER).await()
            guard()
            check(!saved.metadata.isFromCache && !saved.metadata.hasPendingWrites())
            saved.exists() && saved.get("uid") == uid && body.content().all { (k, v) -> saved.get(k) == v }
        } catch (e: FirebaseFirestoreException) {
            // 未作成の文書は resource.data.uid が無く、ルールで読み取りを拒否される。
            if (e.code != FirebaseFirestoreException.Code.PERMISSION_DENIED) throw e
            false
        }
    }) { id ->
        db.writeOnce(guard) { tx ->
            tx.set(collection.document(id), body.textFields(uid, meta, FieldValue.serverTimestamp()))
        }
    }
}

internal fun reportError(e: Exception, withImages: Boolean): String = when {
    e is AccountProblem -> e.message.orEmpty()
    e is FirebaseFunctionsException && e.code == FirebaseFunctionsException.Code.RESOURCE_EXHAUSTED ->
        "画像の保管上限に達しました。画像を外すと本文のみ送信できます。"
    e is FirebaseFunctionsException && e.code == FirebaseFunctionsException.Code.INVALID_ARGUMENT ->
        "入力内容と画像の形式・容量を確認してください。"
    e is FirebaseFirestoreException && e.code == FirebaseFirestoreException.Code.PERMISSION_DENIED ->
        "報告が許可されませんでした。ログインと端末の認証を確認してください。"
    withImages -> "画像付き報告の送信結果を確認できません。送り直すと重複する場合があります。"
    else -> "送信を確認できません。通信状態を確認して、内容を変えずにもう一度送信してください。"
}
