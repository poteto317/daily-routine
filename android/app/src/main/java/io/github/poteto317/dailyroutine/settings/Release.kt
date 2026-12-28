package io.github.poteto317.dailyroutine.settings

import io.github.poteto317.dailyroutine.ui.readLimited
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private const val METADATA = "https://daily-routine-murex.vercel.app/android-version.json"

internal fun releaseStatus(info: JSONObject, installed: Int): String {
    val code = info.get("versionCode") as? Number ?: error("versionCode")
    val current = code.toInt()
    require(current > 0 && current.toDouble() == code.toDouble())
    val name = info.get("versionName") as? String ?: error("versionName")
    require(name.matches(Regex("""[0-9]+(?:\.[0-9]+){1,3}(?:[-+][A-Za-z0-9.-]+)?""")) && name.length <= 50)
    return when {
        installed == current -> "最新版です"
        installed > current -> "公開されている版より新しいバージョンです。"
        else -> "新しいバージョン v$name があります。同じ署名の APK を上書きインストールしてください。"
    }
}

internal suspend fun checkRelease(installed: Int) = withContext(Dispatchers.IO) {
    val connection = URL(METADATA + "?t=" + System.currentTimeMillis()).openConnection() as HttpURLConnection
    try {
        connection.connectTimeout = 8_000
        connection.readTimeout = 10_000
        connection.useCaches = false
        connection.instanceFollowRedirects = false
        connection.setRequestProperty("Cache-Control", "no-cache")
        require(connection.responseCode == 200)
        val json = connection.inputStream.use { it.readLimited(4096) }.decodeToString(throwOnInvalidSequence = true)
        releaseStatus(JSONObject(json), installed)
    } finally {
        connection.disconnect()
    }
}
