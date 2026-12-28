package io.github.poteto317.dailyroutine.core

import java.time.DayOfWeek.MONDAY
import java.time.LocalDate
import kotlin.math.floor

private val fixed = setOf(101, 211, 223, 429, 503, 504, 505, 811, 1103, 1123)
private val mondays = mapOf(1 to 2, 7 to 3, 9 to 3, 10 to 2)

/** Web の src/lib/holidays-modules と同じ休日判定を使う。 */
fun isHoliday(date: LocalDate): Boolean {
    val month = date.monthValue
    val day = date.dayOfMonth
    if (month * 100 + day in fixed) return true
    val delta = date.year - 1980
    val shift = 0.242194 * delta - floor(delta / 4.0)
    if (month == 3 && day == floor(20.8431 + shift).toInt()) return true
    if (month == 9 && day == floor(23.2488 + shift).toInt()) return true
    return date.dayOfWeek == MONDAY &&
        (mondays[month] == (day - 1) / 7 + 1 || isHoliday(date.minusDays(1)))
}
