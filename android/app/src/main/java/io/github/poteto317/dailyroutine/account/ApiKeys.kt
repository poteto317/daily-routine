package io.github.poteto317.dailyroutine.account

import com.google.firebase.Timestamp
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.Date
import kotlinx.coroutines.CancellationException

private const val KEY_LIFETIME = 90L * 24 * 60 * 60 * 1000
private val keyDocument = Regex("[0-9a-f]{64}")

internal fun hashApiKey(key: String): String =
    MessageDigest.getInstance("SHA-256").digest(key.toByteArray()).joinToString("") { "%02x".format(it) }

/** 表示中の乱数はメモリだけに保持する。自動生成される toString や永続化には含めない。 */
internal class IssuedKey private constructor(private var secret: ByteArray?, val readOnly: Boolean) {
    val hash = hashApiKey(reveal())

    fun reveal() = "drk_" + Base64.getUrlEncoder().withoutPadding().encodeToString(checkNotNull(secret))

    fun info(now: Long) = ApiKeyInfo(hash, now, now + KEY_LIFETIME, readOnly)

    fun erase() {
        secret?.fill(0)
        secret = null
    }

    companion object {
        fun generate(readOnly: Boolean) = IssuedKey(ByteArray(32).also { SecureRandom().nextBytes(it) }, readOnly)
    }
}

internal data class ApiKeyInfo(val hash: String, val created: Long?, val expires: Long?, val readOnly: Boolean) {
    fun active(now: Long) = keyDocument.matches(hash) && expires != null && now < expires

    fun fields(uid: String, serverTime: Any): Map<String, Any> = buildMap {
        require(uid.isNotBlank() && keyDocument.matches(hash))
        put("uid", uid)
        put("createdAt", serverTime)
        put("expiresAt", Timestamp(Date(requireNotNull(expires))))
        // エージェント API は値にかかわらず scope の存在を読み取り専用として扱う。
        if (readOnly) put("scope", "read")
    }
}

internal fun apiKeyInfo(uid: String, hash: String, data: Map<String, Any?>): ApiKeyInfo {
    require(uid.isNotBlank() && data["uid"] == uid)
    return ApiKeyInfo(
        hash, (data["createdAt"] as? Timestamp)?.toDate()?.time,
        (data["expiresAt"] as? Timestamp)?.toDate()?.time, data.containsKey("scope"),
    )
}

internal const val KEY_UNCONFIRMED =
    "処理の完了を確認できません。状態を更新してください。新しいキーを控えていない場合は、再発行か失効を行ってください。"

/** 確認後に別の端末が発行したキーは消さない。応答を失ったら書き直さずサーバーで照合する。 */
internal suspend fun changeKeys(
    confirmed: List<ApiKeyInfo>, next: ApiKeyInfo?,
    read: suspend () -> List<ApiKeyInfo>,
    write: suspend (Set<String>, ApiKeyInfo?) -> Unit,
) {
    val current = read()
    if (current.toSet() != confirmed.toSet()) {
        throw AccountProblem("別の端末でキーが変更されました。状態を更新してください。")
    }
    val hashes = current.map { it.hash }.toSet()
    require(next == null || next.hash !in hashes)
    try {
        write(hashes, next)
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        val after = try {
            read()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            throw AccountProblem(KEY_UNCONFIRMED)
        }
        val done = if (next == null) after.isEmpty() else after.singleOrNull()?.let {
            it.hash == next.hash && it.readOnly == next.readOnly && it.expires == next.expires
        } == true
        if (!done) throw AccountProblem(KEY_UNCONFIRMED)
    }
}
