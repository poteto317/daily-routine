package io.github.poteto317.dailyroutine.weather

import android.os.SystemClock
import io.github.poteto317.dailyroutine.BuildConfig
import io.github.poteto317.dailyroutine.core.readBackupJson
import io.github.poteto317.dailyroutine.ui.readLimited
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.atomic.AtomicReference
import kotlin.coroutines.EmptyCoroutineContext
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject

internal fun forecastUrl(point: WeatherPoint) =
    "https://api.open-meteo.com/v1/forecast?latitude=${point.latitude}&longitude=${point.longitude}" +
        "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code" +
        "&forecast_days=7&timezone=Asia%2FTokyo" +
        "&hourly=temperature_2m,precipitation_probability,relative_humidity_2m,wind_speed_10m,weather_code"

internal fun reverseUrl(point: WeatherPoint) =
    "https://nominatim.openstreetmap.org/reverse?format=json&lat=${point.latitude}&lon=${point.longitude}&accept-language=ja"

internal fun cityUrl(query: String): String {
    val name = query.trim()
    require(name.length in 2..80 && name.none { it.isISOControl() })
    return "https://geocoding-api.open-meteo.com/v1/search?name=${URLEncoder.encode(name, "UTF-8")}" +
        "&count=10&language=ja&format=json"
}

internal fun interface WeatherService {
    suspend fun get(url: String): JSONObject
}

internal fun readWeatherResponse(connection: HttpURLConnection): JSONObject {
    connection.apply {
        connectTimeout = 8_000
        readTimeout = 10_000
        useCaches = false
        instanceFollowRedirects = false
        setRequestProperty("Accept", "application/json")
        setRequestProperty("User-Agent", "DailyRoutine/${BuildConfig.VERSION_NAME} (https://github.com/poteto317/daily-routine)")
    }
    require(connection.responseCode == 200)
    val raw = connection.inputStream.use { it.readLimited(256 * 1024) }
        .decodeToString(throwOnInvalidSequence = true)
    return readBackupJson(raw)
}

internal object WeatherHttp : WeatherService {
    private val reverseLock = Mutex()
    private var nextReverseTime = 0L

    override suspend fun get(url: String): JSONObject {
        val endpoint = URL(url)
        require(endpoint.protocol == "https" && endpoint.userInfo == null && endpoint.port == -1)
        return when (endpoint.host) {
            "api.open-meteo.com", "geocoding-api.open-meteo.com" -> request(endpoint)
            "nominatim.openstreetmap.org" -> reverseLock.withLock {
                delay((nextReverseTime - SystemClock.elapsedRealtime()).coerceAtLeast(0))
                nextReverseTime = SystemClock.elapsedRealtime() + 1_000
                request(endpoint)
            }
            else -> error("送信先が正しくありません。")
        }
    }

    /** DNS や読み込みがブロックしても中止時に画面を待たせず、接続を別のスレッドから閉じる。 */
    private suspend fun request(url: URL) = suspendCancellableCoroutine<JSONObject> { result ->
        val pending = AtomicReference<HttpURLConnection?>()
        result.invokeOnCancellation {
            pending.get()?.let { connection ->
                Dispatchers.IO.dispatch(EmptyCoroutineContext) {
                    try {
                        connection.disconnect()
                    } catch (_: Exception) {
                        // 応答を破棄済み。読み取り側でも接続を閉じる。
                    }
                }
            }
        }
        Dispatchers.IO.dispatch(result.context) {
            if (!result.isActive) return@dispatch
            val response = runCatching {
                val connection = url.openConnection() as HttpURLConnection
                pending.set(connection)
                try {
                    if (!result.isActive) throw CancellationException()
                    readWeatherResponse(connection)
                } finally {
                    pending.set(null)
                    connection.disconnect()
                }
            }
            if (result.isActive) result.resumeWith(response)
        }
    }
}
