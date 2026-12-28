package io.github.poteto317.dailyroutine.insights

import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.routine.*
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale
import org.json.JSONObject

internal enum class Mode(val label: String) { WEEK("週次"), MONTH("月次"), CATEGORY("カテゴリ別") }

internal fun LocalDate.monday(): LocalDate = minusDays(dayOfWeek.value - 1L)
internal fun percent(value: Double): String = String.format(Locale.JAPAN, "%.1f%%", value)
internal fun ratio(done: Int, total: Int): Double = if (total > 0) done * 100.0 / total else 0.0

internal data class Day(
    val date: LocalDate,
    val entries: List<JSONObject>,
    val completed: List<String>,
    val focus: Int,
    val future: Boolean,
    val recorded: Boolean,
) {
    val total = entries.size
    val checked = completed.toSet()
    val done = entries.count { it.optString("id") in checked }
    val rate = ratio(done, total)
    val holiday = isHoliday(date)
    val weekend = date.dayOfWeek.value >= 6
}

internal data class Category(val key: String, val done: Int, val total: Int) {
    val rate = ratio(done, total)
    val label = categories[key] ?: "その他"
}

internal class Stats(val days: List<Day>) {
    val completed = days.sumOf { it.done }
    val total = days.sumOf { it.total }
    val average = ratio(completed, total)
    private val active = days.filter { it.total > 0 }
    val best = active.maxByOrNull { it.rate }
    val worst = active.minByOrNull { it.rate }
    val categories = days.flatMap { day ->
        day.entries.map { entry -> entry.optString("category", "other") to (entry.optString("id") in day.checked) }
    }.groupBy({ it.first }, { it.second }).map { (key, results) -> Category(key, results.count { it }, results.size) }
}

internal fun stats(data: JSONObject, selection: LocalDate, today: LocalDate, mode: Mode): Stats {
    val week = mode == Mode.WEEK
    val start = if (week) selection.monday() else selection.withDayOfMonth(1)
    val history = data.obj("dailyHistory")
    val focus = data.obj("pomodoroHistory")
    return Stats(List(if (week) 7 else YearMonth.from(start).lengthOfMonth()) { offset ->
        val date = start.plusDays(offset.toLong())
        val key = date.toString()
        val row = history.obj(key)
        Day(
            date, row.objects("routineSnapshots"), row.arr("completedRoutineIds").strings(),
            focus.obj(key).optInt("completedPomodoros"), date > today, history.has(key),
        )
    })
}
