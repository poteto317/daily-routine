package io.github.poteto317.dailyroutine.weather

import java.time.LocalDate
import java.time.LocalDateTime

internal enum class Sky(val label: String, val description: String) {
    Clear("晴れ", "快晴です。お出かけ日和ですね。"),
    Fair("晴れ時々曇り", "晴れたり曇ったりです。"),
    Overcast("曇り", "雲が広がりそうです。"),
    Rain("雨", "傘をお忘れなく。"),
    Snow("雪", "暖かい服装でお出かけください。"),
    Fog("霧", "見通しが悪くなりそうです。"),
    Unknown("不明", "天気の情報がありません。"),
}

internal fun weatherCode(code: Int?): Sky = when (code) {
    0 -> Sky.Clear
    1 -> Sky.Fair
    2, 3 -> Sky.Overcast
    45, 48 -> Sky.Fog
    in 51..67, in 80..82, in 95..99 -> Sky.Rain
    in 71..77, 85, 86 -> Sky.Snow
    else -> Sky.Unknown
}

internal data class Day(
    val date: LocalDate, val code: Int?, val high: Int?, val low: Int?, val rain: Int?,
) {
    val sky get() = weatherCode(code)
}

internal data class Hour(
    val time: LocalDateTime, val code: Int?, val temperature: Int?,
    val rain: Int?, val humidity: Int?, val wind: Int?,
) {
    val sky get() = weatherCode(code)
}

internal data class Forecast(val days: List<Day>, val hours: List<Hour>) {
    init { require(days.isNotEmpty()) }

    fun selected(selection: LocalDate?, today: LocalDate): LocalDate =
        days.find { it.date == selection }?.date ?: days.find { it.date == today }?.date ?: days.first().date

    /** 今日は今から24件（明日を含む）、他の日はその日の0時から。 */
    fun hoursFor(date: LocalDate, now: LocalDateTime): List<Hour> = hours.filter { hour ->
        if (date == now.toLocalDate()) hour.time >= now else hour.time.toLocalDate() == date
    }.take(24)

    fun from(today: LocalDate): Forecast? {
        if (days.first().date >= today) return this
        val remaining = days.filter { it.date >= today }
        return if (remaining.isEmpty()) null else Forecast(remaining, hours.filter { it.time.toLocalDate() >= today })
    }
}
