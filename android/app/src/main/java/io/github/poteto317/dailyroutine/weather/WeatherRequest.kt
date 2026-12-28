package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.Session
import java.net.SocketTimeoutException
import kotlinx.coroutines.*

internal class WeatherProblem(message: String) : Exception(message)

private suspend fun <T : Any> weatherCall(
    subject: String,
    timeout: Long = 10_000,
    request: suspend () -> T,
): T {
    val timeoutMessage = "${subject}の取得が時間内に終わりませんでした。通信状態を確認してください。"
    return try {
        withTimeoutOrNull(timeout) { request() }
    } catch (e: CancellationException) {
        throw e
    } catch (_: SocketTimeoutException) {
        null
    } catch (_: Exception) {
        throw WeatherProblem("${subject}を取得できませんでした。通信状態を確認して再試行してください。")
    } ?: throw WeatherProblem(timeoutMessage)
}

internal suspend fun searchCities(service: WeatherService, query: String): List<WeatherPlace> =
    weatherCall("地域の候補") { cityResults(service.get(cityUrl(query))) }

/** 予報と地名は別々に受け取る。地名が取得できなくても、予報は座標表示で利用できる。 */
internal suspend fun fetchWeather(
    s: Session,
    service: WeatherService,
    force: Boolean = false,
    preload: Boolean = false,
    latest: () -> Session = { s },
    onForecast: (StoredForecast) -> Unit = {},
    onName: (String) -> Unit = {},
) = coroutineScope {
    val choice = s.local.weatherSelection()
    if (!choice.accepted || !s.isCurrent()) return@coroutineScope
    fun selected() = s.isCurrent() && latest().local.weatherSelection() == choice
    val point = choice.place.point
    val now = s.actionNow()
    val saved = s.local.storedForecast(choice, now)
    val needsForecast = force || saved == null || saved.stale || saved.data.hours.isEmpty()
    if (preload && (!choice.preload || !needsForecast)) return@coroutineScope

    if (choice.place.name == null && s.local.nameFor(point, now) == null) launch {
        val address = try {
            weatherCall("地名", 3_000) { service.get(reverseUrl(point)) }
        } catch (_: WeatherProblem) {
            return@launch
        }
        val name = placeName(address) ?: return@launch
        ensureActive()
        if (!selected()) return@launch
        val received = s.actionNow()
        onName(name)
        s.editLocal { rememberName(choice, received, name) }
    }

    if (needsForecast) {
        val result = weatherCall("天気予報") {
            val data = decodeForecast(service.get(forecastUrl(point)))
            val received = s.actionNow()
            val remaining = requireNotNull(data.from(received.toLocalDate()))
            require(remaining.days.first().date == received.toLocalDate())
            StoredForecast(remaining, received)
        }
        ensureActive()
        if (!selected()) return@coroutineScope
        onForecast(result)
        s.editLocal { rememberForecast(choice, result.updated, result.data) }
    }
}
