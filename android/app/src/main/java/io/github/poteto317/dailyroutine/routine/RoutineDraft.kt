package io.github.poteto317.dailyroutine.routine

import org.json.JSONObject

private val hhmm = Regex("(?:[01][0-9]|2[0-3]):[0-5][0-9]")
private val digits = Regex("[0-9]+")

internal fun minuteOf(time: String): Int? {
    if (!hhmm.matches(time)) return null
    return time.take(2).toInt() * 60 + time.takeLast(2).toInt()
}

internal fun timeOf(minutes: Int) =
    (minutes / 60).toString().padStart(2, '0') + ":" + (minutes % 60).toString().padStart(2, '0')

internal data class RoutineDraft(
    val title: String = "",
    val days: Set<Int> = emptySet(),
    val category: String = "hobby",
    val startTime: String = "09:00",
    val duration: String = "30",
    val description: String = "",
    val notification: String = "",
    val goal: String = "",
) {
    fun problem(): String? = when {
        title.isBlank() -> "タイトルを入力してください。"
        days.isEmpty() || days.any { it !in 0..7 } -> "曜日・祝日を1つ以上選択してください。"
        category !in categories -> "カテゴリを選択してください。"
        minuteOf(startTime) == null -> "開始時間を00:00〜23:59で入力してください。"
        !digits.matches(duration) || duration.toIntOrNull() !in 1..1440 -> "所要時間は1〜1440分で入力してください。"
        goal.isNotEmpty() && (goal.length != 1 || goal[0] !in '1'..'7') -> "週間目標は1〜7回で入力してください。"
        notification.isNotEmpty() && (!digits.matches(notification) || notification.toIntOrNull() == null) ->
            "通知時間は0以上の整数で入力してください。"
        else -> null
    }
}

internal fun initialDraft(settings: JSONObject, rows: List<RoutineRow>, day: Int): RoutineDraft {
    val minutes = settings.optInt("defaultDurationMinutes", 30).takeIf { it in 1..1440 } ?: 30
    val days = setOf(day)
    return RoutineDraft(
        days = days,
        startTime = nextSlot(rows, days, 540, minutes) ?: nextSlot(rows, days, 0, minutes) ?: "09:00",
        duration = minutes.toString(),
        notification = settings.optInt("defaultNotificationMinutes").coerceAtLeast(0).toString(),
    )
}

internal fun conflicts(rows: List<RoutineRow>, draft: RoutineDraft): List<RoutineRow> {
    val start = minuteOf(draft.startTime) ?: return emptyList()
    val duration = draft.duration.toIntOrNull()?.takeIf { it in 1..1440 } ?: return emptyList()
    return rows.filter { row ->
        val other = minuteOf(row.startTime) ?: return@filter false
        row.day in draft.days && start < other + row.duration.coerceIn(0, 1440) && other < start + duration
    }
}

/** 連続・包含する予定にも対応し、選択したすべての曜日で空いている最初の時刻を返す。 */
internal fun nextSlot(rows: List<RoutineRow>, days: Set<Int>, start: Int, duration: Int): String? {
    if (duration !in 1..1440 || start !in 0..1439 || days.isEmpty()) return null
    var candidate = start
    for (row in rows.filter { it.day in days }.sortedBy { it.startTime }) {
        val from = minuteOf(row.startTime) ?: continue
        if (candidate + duration <= from) break
        candidate = maxOf(candidate, from + row.duration.coerceIn(0, 1440))
        if (candidate >= 1440) return null
    }
    return timeOf(candidate)
}

internal fun routineProblem(
    others: List<RoutineRow>, draft: RoutineDraft, group: String? = null,
): String? {
    draft.problem()?.let { return it }
    if (group != null && others.any { it.group == group && it.day in draft.days }) {
        return "その曜日は同じグループに登録済みです。まとめて編集する場合は「グループ全体」を選んでください。"
    }
    if (conflicts(others, draft).isNotEmpty()) return "他の予定と時間が重なっています。"
    return null
}
