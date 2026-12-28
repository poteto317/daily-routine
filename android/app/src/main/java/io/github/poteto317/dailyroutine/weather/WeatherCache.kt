package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.*
import java.time.Duration
import java.time.LocalDateTime
import org.json.JSONObject

internal const val FORECAST_CACHE = "weatherForecast"
internal const val NAME_CACHE = "weatherNames"
private val freshFor = Duration.ofMinutes(30)
private val showFor = Duration.ofHours(12)
private val keepNameFor = Duration.ofDays(30)

internal data class StoredForecast(val data: Forecast, val updated: LocalDateTime, val stale: Boolean = false) {
    fun visibleAt(now: LocalDateTime): StoredForecast? {
        val age = Duration.between(updated, now)
        if (age.isNegative || age > showFor) return null
        val visible = data.from(now.toLocalDate()) ?: return null
        return copy(data = visible, stale = age > freshFor)
    }
}

internal fun JSONObject.storedForecast(selection: WeatherSelection, now: LocalDateTime): StoredForecast? {
    val cached = optJSONObject(FORECAST_CACHE) ?: return null
    if (!selection.accepted || cached.optString("point") != selection.place.point.key) return null
    return runCatching {
        val updated = LocalDateTime.parse(cached.getString("updated"))
        StoredForecast(decodeForecast(cached), updated).visibleAt(now)
    }.getOrNull()
}

internal fun JSONObject.rememberForecast(choice: WeatherSelection, now: LocalDateTime, data: Forecast) {
    if (!choice.accepted || weatherSelection() != choice) return
    put(FORECAST_CACHE, data.encodeForecast().put("point", choice.place.point.key).put("updated", now.toString()))
}

private fun JSONObject.freshNames(now: LocalDateTime): List<JSONObject> = objects(NAME_CACHE).filter { entry ->
    val timestamp = runCatching { LocalDateTime.parse(entry.getString("updated")) }.getOrNull()
    timestamp != null && timestamp <= now && Duration.between(timestamp, now) <= keepNameFor &&
        (entry.opt("name") as? String)?.length in 1..180
}

internal fun JSONObject.nameFor(point: WeatherPoint, now: LocalDateTime): String? =
    freshNames(now).find { it.optString("point") == point.key }?.optString("name")

/** 地名が予報より遅れて届いても、予報の日時や消去済みの設定を変更しない。 */
internal fun JSONObject.rememberName(choice: WeatherSelection, now: LocalDateTime, name: String) {
    if (!choice.accepted || weatherSelection() != choice || name.isBlank()) return
    val key = choice.place.point.key
    val others = freshNames(now).filterNot { it.optString("point") == key }.takeLast(9)
    val entry = json("point" to key, "name" to name, "updated" to now.toString())
    put(NAME_CACHE, org.json.JSONArray(others + entry))
}
