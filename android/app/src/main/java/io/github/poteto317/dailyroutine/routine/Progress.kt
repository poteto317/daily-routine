package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import java.time.format.DateTimeParseException
import org.json.JSONArray
import org.json.JSONObject

internal data class DayProgress(
    val completed: Set<String>,
    val totalMinutes: Int,
    val completedMinutes: Int,
    val count: Int,
    val completedCount: Int,
) {
    val fraction: Float get() = if (totalMinutes > 0) completedMinutes.toFloat() / totalMinutes else 0f
}

internal fun completedIds(data: JSONObject, date: LocalDate): Set<String> {
    val progress = data.obj("dailyProgress")
    if (progress.string("date") != date.toString()) return emptySet()
    return progress.arr("completedRoutineIds").strings().toSet()
}

internal fun dayProgress(
    data: JSONObject, today: LocalDate, rows: List<RoutineRow> = schedule(data, today),
): DayProgress {
    val completed = completedIds(data, today)
    val day = routineDay(today)
    val shown = rows.filter { it.day == day }
    val checked = shown.filter { it.id in completed }
    return DayProgress(
        completed, shown.sumOf { it.duration.coerceIn(0, 1440) },
        checked.sumOf { it.duration.coerceIn(0, 1440) }, shown.size, checked.size,
    )
}

private fun saveHistory(
    data: JSONObject, date: LocalDate, rows: List<RoutineRow>, completed: Set<String>, archive: Boolean = false,
) {
    val history = data.obj("dailyHistory")
    val entry = history.obj(date.toString())
    val saved = entry.objects("routineSnapshots")
    val previous = saved.associateBy { it.string("id") }
    val day = routineDay(date)
    val today = rows.filter { it.day == day }
    // 進捗だけを復元する場合、過去の予定名や削除済みの予定を残し、不足分だけ補う。
    val missing = if (archive) today.filterNot { it.id in previous } else today
    val snapshots = missing.map { row ->
        val snapshot = previous[row.id]?.copyJson() ?: JSONObject()
        for (field in listOf("id", "title", "category", "startTime", "groupId", "weeklyGoal")) {
            if (row.json.isNull(field)) snapshot.remove(field)
            else if (field == "weeklyGoal") snapshot.put(field, row.json.obj(field).copyJson())
            else snapshot.put(field, row.json.get(field))
        }
        snapshot
    }
    // 他の曜日でのチェックは当日分の達成数に含めない。旧履歴の補完時は既に削除された ID を保持する。
    val ids = if (archive) {
        completed - rows.filter { it.day != day }.map { it.id }.toSet()
    } else today.map { it.id }.filter { it in completed }
    entry.put("date", date.toString()).put("completedRoutineIds", JSONArray(ids))
        .put("routineSnapshots", JSONArray(if (archive) saved + snapshots else snapshots))
    data.put("dailyHistory", history.put(date.toString(), entry))
}

internal fun restoreProgressHistory(data: JSONObject, date: LocalDate, today: LocalDate) {
    saveHistory(data, date, checkedRows(data, date), completedIds(data, date), archive = true)
    rollDay(data, today)
}

/** 初回の null、当日、未来、解釈できない日付には書き込まない。 */
fun rollDay(data: JSONObject, today: LocalDate) {
    val progress = data.optJSONObject("dailyProgress") ?: return
    val previous = try {
        LocalDate.parse(progress.string("date"))
    } catch (_: DateTimeParseException) {
        return
    }
    if (!previous.isBefore(today) || !validSchedule(data)) return
    // 当時のスナップショットは、以降の曜日変更や削除で作り直さない。
    val history = data.obj("dailyHistory")
    val entry = history.optJSONObject(previous.toString())
    if (entry == null && history.has(previous.toString())) return
    if (entry == null || !entry.has("routineSnapshots")) {
        val archived = entry?.optJSONArray("completedRoutineIds")?.strings()?.toSet() ?: completedIds(data, previous)
        saveHistory(data, previous, schedule(data, previous), archived, archive = true)
    }
    data.put("dailyProgress", progress.put("date", today.toString())
        .put("completedRoutineIds", JSONArray()).put("lastResetTime", isoNow()))
}

private fun writeProgress(
    data: JSONObject, today: LocalDate, rows: List<RoutineRow>, ids: Set<String>,
) {
    val current = data.obj("dailyProgress")
    require(!current.has("date") || current.string("date") == today.toString()) {
        "進捗の日付を確認してください。記録を保護するため変更を中止しました。"
    }
    if (current.string("lastResetTime").isBlank()) current.put("lastResetTime", isoNow())
    current.put("date", today.toString()).put("completedRoutineIds", JSONArray(ids))
    data.put("dailyProgress", current)
    saveHistory(data, today, rows, ids)
}

internal fun saveSchedule(data: JSONObject, today: LocalDate, rows: List<RoutineRow>) {
    rollDay(data, today)
    val validIds = rows.map { it.id }.toSet()
    val retained = completedIds(data, today).intersect(validIds)
    writeProgress(data, today, rows, retained)
    data.put("routines", JSONArray(rows.sortedBy { it.order }.map { it.json }))
}

internal fun toggleRoutine(data: JSONObject, today: LocalDate, id: String) {
    val rows = checkedRows(data, today)
    require(rows.any { it.id == id }) { "このルーティンはすでに削除されています。" }
    rollDay(data, today)
    val ids = completedIds(data, today).toMutableSet()
    if (!ids.add(id)) ids.remove(id)
    if (data.objects("routines").any { routineDays(it).size > 1 } || rows.size != data.arr("routines").length()) {
        data.put("routines", JSONArray(rows.map { it.json }))
    }
    writeProgress(data, today, rows, ids)
}
