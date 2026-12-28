package io.github.poteto317.dailyroutine.notifications

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.messaging.FirebaseMessaging
import io.github.poteto317.dailyroutine.BuildConfig
import java.net.URI
import javax.net.ssl.HttpsURLConnection
import kotlin.coroutines.resume
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

internal enum class Ack { OK, MISMATCH, UNCLEAR }

internal fun decodeReply(status: Int, text: String, expected: Int): Ack {
    val body = runCatching { JSONObject(text) }.getOrNull() ?: return Ack.UNCLEAR
    return when {
        status == 200 && body.opt("success") == true && body.optInt("routinesCount", -1) == expected -> Ack.OK
        status == 403 && body.optString("code") == "subscription-owner-mismatch" -> Ack.MISMATCH
        else -> Ack.UNCLEAR
    }
}

/** 所有者の相違が明示された場合に限り新しいトークンで一度だけ試す。 */
internal suspend fun syncToken(
    token: String,
    valid: () -> Boolean,
    renew: suspend () -> String?,
    post: suspend (String) -> Ack,
): Boolean {
    if (!valid() || token.isBlank()) return false
    val first = post(token)
    if (!valid()) return false
    if (first != Ack.MISMATCH) return first == Ack.OK
    val other = renew() ?: return false
    if (!valid() || other == token || other.isBlank()) return false
    return post(other) == Ack.OK && valid()
}

private suspend fun postRoutines(
    project: String,
    idToken: String,
    token: String,
    rules: List<Rule>,
    valid: () -> Boolean,
): Ack = suspendCancellableCoroutine { continuation ->
    require(project.matches(Regex("[a-z0-9][a-z0-9-]{2,60}")))
    val endpoint = URI.create("https://asia-northeast1-$project.cloudfunctions.net/syncRoutines")
    val payload = subscriptionBody(token, rules).toString().toByteArray()
    val connection = endpoint.toURL().openConnection() as HttpsURLConnection
    continuation.invokeOnCancellation { connection.disconnect() }
    Dispatchers.IO.asExecutor().execute {
        val result = try {
            connection.instanceFollowRedirects = false
            connection.requestMethod = "POST"
            connection.connectTimeout = 5_000
            connection.readTimeout = 10_000
            connection.doOutput = true
            connection.setFixedLengthStreamingMode(payload.size)
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Authorization", "Bearer $idToken")
            check(continuation.isActive && valid())
            connection.outputStream.use {
                check(continuation.isActive && valid())
                it.write(payload)
            }
            val code = connection.responseCode
            val stream = if (code == 200) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use {
                val buffer = CharArray(4096)
                val size = it.read(buffer, 0, buffer.size)
                buildString {
                    if (size > 0) append(buffer, 0, size)
                    while (length < buffer.size) {
                        val n = it.read(buffer, 0, buffer.size - length)
                        if (n < 0) break
                        append(buffer, 0, n)
                    }
                }
            }.orEmpty()
            decodeReply(code, response, rules.size)
        } catch (_: Exception) {
            Ack.UNCLEAR
        } finally {
            connection.disconnect()
        }
        if (continuation.isActive) continuation.resume(result)
    }
}

private val tokenChanges = Mutex()

// Firebase Messaging 26 の installation ID モードは従来の通知用トークンと互換性がない。
@Suppress("DEPRECATION")
private suspend fun FirebaseMessaging.registrationToken() = token.await()

@Suppress("DEPRECATION")
private suspend fun FirebaseMessaging.retireToken() { deleteToken().await() }

internal suspend fun releaseSubscriptionToken() {
    if (!BuildConfig.FCM_ROUTINES_ENABLED) return
    withTimeoutOrNull(30_000) {
        tokenChanges.withLock { FirebaseMessaging.getInstance().retireToken() }
    }
}

internal suspend fun submitSubscription(uid: String, rules: List<Rule>, active: () -> Boolean): Boolean {
    if (!BuildConfig.FCM_ROUTINES_ENABLED) return false
    return withTimeoutOrNull(30_000) {
        tokenChanges.withLock {
            val auth = FirebaseAuth.getInstance()
            val owner = auth.currentUser ?: return@withLock false
            fun valid() = active() && owner.uid == uid && auth.currentUser === owner
            if (!valid()) return@withLock false
            val project = FirebaseApp.getInstance().options.projectId ?: return@withLock false
            val bearer = owner.getIdToken(false).await().token ?: return@withLock false
            if (!valid()) return@withLock false
            val client = FirebaseMessaging.getInstance()
            val token = client.registrationToken()
            syncToken(token, ::valid, renew = {
                val latest = client.registrationToken()
                when {
                    !valid() -> null
                    latest != token -> latest
                    else -> {
                        client.retireToken()
                        if (valid()) client.registrationToken() else null
                    }
                }
            }) { postRoutines(project, bearer, it, rules, ::valid) }
        }
    } ?: false
}
