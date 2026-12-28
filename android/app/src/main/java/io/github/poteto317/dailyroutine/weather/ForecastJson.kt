package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import java.time.LocalDateTime
import kotlin.math.roundToInt
import org.json.JSONObject

private fun JSONObject.number(key: String, index: Int, range: IntRange): Int? {
    val value = (optJSONArray(key)?.opt(index) as? Number)?.toDouble() ?: return null
    return value.takeIf { it >= range.first && it <= range.last }?.roundToInt()
}

private fun JSONObject.code(index: Int): Int? {
    val raw = (optJSONArray("weather_code")?.opt(index) as? Number)?.toDouble() ?: return null
    return raw.toInt().takeIf { it.toDouble() == raw && it in 0..99 }
}

internal fun decodeForecast(raw: JSONObject): Forecast {
    val daily = raw.getJSONObject("daily")
    val dates = daily.getJSONArray("time")
    val days = (0 until minOf(7, dates.length())).map { i ->
        val date = LocalDate.parse(dates.getString(i))
        val high = daily.number("temperature_2m_max", i, -150..100)
        val low = daily.number("temperature_2m_min", i, -150..100)
        val rain = daily.number("precipitation_probability_max", i, 0..100)
        val code = daily.code(i)
        require(high == null || low == null || low <= high)
        require(high != null || low != null || rain != null || code != null)
        Day(date, code, high, low, rain)
    }
    require(days.isNotEmpty() && days.zipWithNext().all { (a, b) -> b.date == a.date.plusDays(1) })
    val hourly = raw.obj("hourly")
    val times = hourly.arr("time")
    val hours = (0 until minOf(7 * 24, times.length())).mapNotNull { i ->
        val time = runCatching { LocalDateTime.parse(times.getString(i)) }.getOrNull() ?: return@mapNotNull null
        if (time.toLocalDate() !in days.first().date..days.last().date) return@mapNotNull null
        val hour = Hour(
            time, hourly.code(i), hourly.number("temperature_2m", i, -150..100),
            hourly.number("precipitation_probability", i, 0..100),
            hourly.number("relative_humidity_2m", i, 0..100),
            hourly.number("wind_speed_10m", i, 0..600),
        )
        hour.takeIf { it.code != null || it.temperature != null || it.humidity != null || it.rain != null || it.wind != null }
    }.distinctBy { it.time }.sortedBy { it.time }
    return Forecast(days, hours)
}

/** 外部応答のうち表示に必要な列だけを保持し、キャッシュも同じ検証を通して読む。 */
internal fun Forecast.encodeForecast(): JSONObject = json(
    "daily" to json(
        "time" to days.map { it.date.toString() },
        "temperature_2m_max" to days.map { it.high },
        "temperature_2m_min" to days.map { it.low },
        "precipitation_probability_max" to days.map { it.rain },
        "weather_code" to days.map { it.code },
    ),
    "hourly" to json(
        "time" to hours.map { it.time.toString() },
        "temperature_2m" to hours.map { it.temperature },
        "precipitation_probability" to hours.map { it.rain },
        "relative_humidity_2m" to hours.map { it.humidity },
        "wind_speed_10m" to hours.map { it.wind },
        "weather_code" to hours.map { it.code },
    ),
)
