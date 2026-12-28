package io.github.poteto317.dailyroutine.core

import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.auth.FirebaseAuth
import java.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

/** 送信を確認した写真だけを処理する。端末の認証待ちも判定の制限時間に含める。 */
internal class PhotoUpload(
    private val signedInUid: () -> String? = {
        FirebaseAuth.getInstance().currentUser?.takeUnless { it.isAnonymous }?.uid
    },
    private val verified: suspend () -> Boolean = {
        FirebaseAppCheck.getInstance().getAppCheckToken(false).await().token.isNotBlank()
    },
) {
    suspend fun <T> send(
        session: SessionView,
        jpeg: ByteArray,
        request: suspend (String, () -> Boolean) -> T,
    ): T = withTimeout(30_000) {
        fun current() = session.isCurrent() && !session.isAnonymous && signedInUid() == session.uid
        check(current())
        check(verified())
        ensureActive()
        check(current())
        val encoded = withContext(Dispatchers.Default) { Base64.getEncoder().encodeToString(jpeg) }
        ensureActive()
        check(current())
        val result = request(encoded, ::current)
        ensureActive()
        check(current())
        result
    }
}
