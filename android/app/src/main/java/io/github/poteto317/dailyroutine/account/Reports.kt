package io.github.poteto317.dailyroutine.account

import io.github.poteto317.dailyroutine.core.id
import io.github.poteto317.dailyroutine.core.json
import java.security.MessageDigest
import java.util.Base64
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import org.json.JSONObject

private fun String.trimReport() = trim { it.isWhitespace() || it == '\uFEFF' }

internal data class ReportBody(val title: String = "", val description: String = "", val steps: String = "") {
    fun problem(): String? = when {
        description.trimReport().isEmpty() -> "報告・問い合わせの内容を入力してください。"
        description.trimReport().length > 2000 -> "内容は2000文字以内で入力してください。"
        title.trimReport().length > 100 -> "タイトルは100文字以内で入力してください。"
        steps.trimReport().length > 2000 -> "再現手順は2000文字以内で入力してください。"
        else -> null
    }

    fun content(): Map<String, String> = mapOf(
        "title" to title.trimReport(),
        "description" to description.trimReport(),
        "stepsToReproduce" to steps.trimReport(),
    )

    fun textFields(uid: String, meta: Map<String, String>, serverTime: Any): Map<String, Any> {
        require(uid.isNotBlank() && problem() == null)
        return content() + mapOf(
            "uid" to uid, "status" to "pending", "meta" to meta,
            "createdAt" to serverTime, "updatedAt" to serverTime,
        )
    }

    fun imageRequest(meta: Map<String, String>, images: List<ReportImage>): JSONObject {
        require(images.isNotEmpty() && reportProblem(this, images, true, false) == null)
        val encoded = images.map {
            json("contentType" to it.mime, "base64" to Base64.getEncoder().encodeToString(it.bytes))
        }
        return json("meta" to meta, "images" to encoded).apply {
            content().forEach { (key, text) -> put(key, text) }
        }
    }
}

internal fun reportMeta(version: String, agent: String, locale: String, zone: String, created: String) =
    mapOf(
        "appVersion" to version.take(50), "userAgent" to agent.take(500), "url" to "/bug-report",
        "locale" to locale.take(20), "timezone" to zone.take(30), "createdAtClient" to created.take(30),
    )

internal const val REPORT_LOGIN = "匿名ログインでは送信できません。メールアドレスでログインしてください。"
internal const val REPORT_MAX_IMAGES = 3
internal const val REPORT_MAX_BYTES = 5 * 1024 * 1024
internal const val TOO_MANY = "画像は3枚までです。4枚目以降は追加しませんでした。"
internal const val TOO_LARGE = "画像は1枚あたり5 MiB以下にしてください。"
internal const val BAD_IMAGE = "PNG・JPEG・WebP・GIF 形式の画像を選択してください。"
internal val reportImageTypes = listOf("image/png", "image/jpeg", "image/webp", "image/gif")

internal class ReportImage(val mime: String, val bytes: ByteArray) {
    fun problem(): String? = when {
        bytes.size > REPORT_MAX_BYTES -> TOO_LARGE
        mime !in reportImageTypes || mime != detectedType() -> BAD_IMAGE
        else -> null
    }

    // Functions の sniffImageMediaType と同じシグネチャを調べ、拡張子の付け替えも拒否する。
    private fun detectedType(): String? {
        val header = String(bytes, 0, minOf(12, bytes.size), Charsets.ISO_8859_1)
        return when {
            header.startsWith("\u0089PNG\r\n\u001a\n") -> "image/png"
            header.startsWith("\u00ff\u00d8\u00ff") -> "image/jpeg"
            header.startsWith("GIF87a") || header.startsWith("GIF89a") -> "image/gif"
            header.startsWith("RIFF") && header.startsWith("WEBP", 8) -> "image/webp"
            else -> null
        }
    }
}

internal fun reportProblem(
    body: ReportBody, images: List<ReportImage>, enabled: Boolean, anonymous: Boolean,
): String? = when {
    anonymous -> REPORT_LOGIN
    !enabled && images.isNotEmpty() -> "現在は画像を添付できません。"
    images.size > REPORT_MAX_IMAGES -> TOO_MANY
    else -> body.problem() ?: images.firstNotNullOfOrNull { it.problem() }
}

/** 報告本文を保持せず、送信の成否を確認できない間だけ内容と UID に対応する ID を再利用する。 */
internal class ReportRetries {
    private val pending = ConcurrentHashMap<String, String>()

    suspend fun submit(
        uid: String, report: ReportBody,
        alreadySaved: suspend (String) -> Boolean,
        write: suspend (String) -> Unit,
    ): String {
        val data = json("uid" to uid, "report" to report.content()).toString().toByteArray()
        val key = Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(data))
        val fresh = id()
        val previous = pending.putIfAbsent(key, fresh)
        val ref = previous ?: fresh
        if (previous == null || !alreadySaved(ref)) {
            try {
                write(ref)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (!alreadySaved(ref)) throw e
            }
        }
        pending.remove(key, ref)
        return ref
    }
}
