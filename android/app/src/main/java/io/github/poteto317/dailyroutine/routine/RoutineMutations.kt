package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

private const val CHANGED = "ルーティンが更新されました。内容を確認してやり直してください。"

internal fun newMember(
    fields: JSONObject, group: String, day: Int, order: Int, now: String,
): RoutineRow = RoutineRow(
    fields.copyJson().put("id", id()).put("groupId", group).put("daysOfWeek", JSONArray().put(day))
        .put("isCompleted", false).put("sortOrder", order).put("createdAt", now).put("updatedAt", now),
)

private fun withoutTargets(rows: List<RoutineRow>, targets: List<RoutineRow>): List<RoutineRow> {
    val ids = targets.map { it.id }.toSet()
    val (found, others) = rows.partition { it.id in ids }
    require(sameRows(found, targets)) { CHANGED }
    return others
}

internal fun deleteRoutines(data: JSONObject, today: LocalDate, targets: List<RoutineRow>) {
    require(targets.isNotEmpty()) { CHANGED }
    val others = withoutTargets(checkedRows(data, today), targets)
    saveSchedule(data, today, others)
}

private fun RoutineDraft.writeTo(row: JSONObject): JSONObject {
    row.put("title", title.trim()).put("category", category).put("startTime", startTime).put("duration", duration.toInt())
    if (description.isBlank()) row.remove("description") else row.put("description", description)
    if (notification.isEmpty()) row.remove("notificationMinutes") else row.put("notificationMinutes", notification.toInt())
    return row
}

private fun JSONObject.updateGoal(goal: JSONObject?) {
    if (goal == null) {
        remove("weeklyGoal")
    } else {
        put("weeklyGoal", obj("weeklyGoal").put("targetPerWeek", goal.getInt("targetPerWeek"))
            .put("startedAt", goal.getString("startedAt")))
    }
}

/** 単体の変更は対象の曜日だけに、週間目標の変更は同じグループ全体に反映する。 */
internal fun saveRoutine(
    data: JSONObject, today: LocalDate, draft: RoutineDraft, targets: List<RoutineRow> = emptyList(),
) {
    val rows = checkedRows(data, today)
    require(targets.map { it.group }.distinct().size <= 1) { CHANGED }
    val others = withoutTargets(rows, targets)
    val first = targets.firstOrNull()
    val error = routineProblem(others, draft, first?.group)
    require(error == null) { error.orEmpty() }
    val now = isoNow()
    val group = first?.group ?: id()
    val goal = draft.goal.toIntOrNull()?.let { count ->
        val started = first?.json?.obj("weeklyGoal")?.string("startedAt")
            ?.takeIf { first.goal == count && it.isNotBlank() } ?: now
        json("targetPerWeek" to count, "startedAt" to started)
    }
    val kept = others.map { row ->
        if (row.group != group || (row.goal == null && goal == null)) row
        else {
            val changed = row.json.copyJson().apply { updateGoal(goal) }
            if (sameJson(row.json, changed)) row else RoutineRow(changed.put("updatedAt", now))
        }
    }
    var order = rows.maxOfOrNull { it.order } ?: -1
    val byDay = targets.associateBy { it.day }
    val moved = targets.filterNot { it.day in draft.days }.iterator()
    // 変更のない曜日の ID と作成日時は保つ。曜日自体の移動でも元の ID を再利用する。
    val updated = draft.days.sorted().map { day ->
        val original = byDay[day] ?: if (moved.hasNext()) moved.next() else null
        val fields = draft.writeTo(original?.json?.copyJson() ?: JSONObject()).apply { updateGoal(goal) }
        if (original == null) newMember(fields, group, day, ++order, now)
        else {
            fields.put("daysOfWeek", JSONArray().put(day))
            if (sameJson(original.json, fields)) original else RoutineRow(fields.put("updatedAt", now))
        }
    }
    if (sameRows(rows, kept + updated)) return
    saveSchedule(data, today, kept + updated)
}

internal fun <T> moved(list: List<T>, from: Int, to: Int): List<T> {
    require(from in list.indices && to in list.indices) { CHANGED }
    return list.toMutableList().apply { add(to, removeAt(from)) }
}

/**
 * 表示順の移動範囲だけを先頭の開始時刻から詰める。
 * フィルター外の予定も含めた重複検査が通った後、元の並びの対象箇所だけを置き換える。
 */
internal fun reorderRoutines(
    data: JSONObject, today: LocalDate, source: List<RoutineRow>, from: Int, to: Int,
) {
    val rows = checkedRows(data, today)
    val byId = rows.associateBy { it.id }
    val ids = source.map { it.id }.toSet()
    require(ids.size == source.size && source.all { old ->
        val row = byId[old.id]
        row != null && row.startTime == old.startTime && row.duration == old.duration && row.day == old.day
    }) { CHANGED }
    if (from == to) return
    val order = moved(source, from, to)
    val range = minOf(from, to)..maxOf(from, to)
    var minutes = requireNotNull(minuteOf(source[range.first].startTime)) { "開始時間が不正です。" }
    val now = isoNow()
    val entries = order.mapIndexed { index, original ->
        val latest = byId.getValue(original.id)
        if (index !in range) return@mapIndexed latest
        require(minutes < 1440) { "並べ替えにより開始時間が翌日になります。" }
        val start = timeOf(minutes)
        minutes += latest.duration
        if (start == latest.startTime) latest
        else RoutineRow(latest.json.copyJson().put("startTime", start).put("updatedAt", now))
    }.iterator()
    val result = rows.mapIndexed { index, existing ->
        val row = if (existing.id in ids) entries.next() else existing
        RoutineRow(row.json.copyJson().put("sortOrder", index))
    }
    for (row in result.filter { it.id in ids }) {
        val conflict = conflicts(result, row.draft()).firstOrNull { it.id != row.id }
        require(conflict == null) { "「${conflict?.title}」と時間が重なるため並べ替えできません。" }
    }
    saveSchedule(data, today, result)
}
