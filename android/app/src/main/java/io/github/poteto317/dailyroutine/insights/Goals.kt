package io.github.poteto317.dailyroutine.insights

import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.routine.strings
import java.text.Collator
import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import org.json.JSONObject

internal data class GoalProgress(
    val title: String, val target: Int, val done: Int, val current: Int, val longest: Int,
)
private data class Definition(val title: String, val target: Int, val first: LocalDate)

private fun JSONObject.group() = optString("groupId").ifBlank { optString("id") }

private fun JSONObject.definition(): Definition? {
    val raw = obj("weeklyGoal")
    val count = raw.opt("targetPerWeek") as? Number ?: return null
    if (count.toInt() !in 1..7 || count.toInt().toDouble() != count.toDouble()) return null
    val text = raw.optString("startedAt")
    val start = runCatching { Instant.parse(text).atZone(japan).toLocalDate() }
        .recoverCatching { LocalDate.parse(text) }.getOrNull() ?: return null
    return Definition(optString("title"), count.toInt(), start.monday())
}

internal fun goals(data: JSONObject, selection: LocalDate, today: LocalDate): List<GoalProgress> {
    val week = selection.monday()
    val present = today.monday()
    val definitions = mutableMapOf<String, Definition>()
    val routines = data.objects("routines").associateBy { it.optString("id") }
    for (routine in routines.values) {
        val definition = routine.definition() ?: continue
        if (definition.first <= week) definitions[routine.group()] = definition
    }
    val totals = mutableMapOf<String, MutableMap<LocalDate, Int>>()
    val history = data.obj("dailyHistory")
    for (key in history.keys().asSequence().sorted()) {
        val date = runCatching { LocalDate.parse(key) }.getOrNull() ?: continue
        val monday = date.monday()
        if (monday > week) continue
        val row = history.obj(key)
        val snapshots = row.objects("routineSnapshots").associateBy { it.optString("id") }
        if (week != present && week == monday) {
            for (entry in snapshots.values) entry.definition()?.let { definitions[entry.group()] = it }
        }
        // 同じグループで2件以上完了しても1日分として集計する。
        val completed = row.arr("completedRoutineIds").strings().mapNotNull { id ->
            val item = snapshots[id]
            item?.optString("groupId")?.takeIf { it.isNotBlank() } ?: routines[id]?.group() ?: item?.group()
        }.toSet()
        for (id in completed) {
            val byWeek = totals.getOrPut(id) { mutableMapOf() }
            byWeek[monday] = byWeek.getOrDefault(monday, 0) + 1
        }
    }
    val order = Collator.getInstance(Locale.JAPAN)
    return definitions.entries.sortedWith { a, b ->
        order.compare(a.value.title, b.value.title).takeUnless { it == 0 } ?: a.key.compareTo(b.key)
    }.map { (id, goal) ->
        val counts = totals[id].orEmpty()
        val end = minOf(week, present)
        val achieved = counts.filter { (date, count) ->
            date in goal.first..end && count >= goal.target
        }.keys.sorted()
        // 記録のある週だけを走査し、開始日が古いデータでも週数分の配列を作らない。
        var longest = 0
        var running = 0
        var last: LocalDate? = null
        for (monday in achieved) {
            running = if (last?.plusWeeks(1) == monday) running + 1 else 1
            longest = maxOf(longest, running)
            last = monday
        }
        val intact = last == end || (end == present && last == end.minusWeeks(1))
        GoalProgress(goal.title, goal.target, counts[week] ?: 0, if (intact) running else 0, longest)
    }
}
