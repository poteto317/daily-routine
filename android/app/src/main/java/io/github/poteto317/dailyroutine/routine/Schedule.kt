package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

internal val categories = linkedMapOf(
    "hobby" to "趣味", "life" to "生活", "health" to "健康",
    "study" to "勉強", "work" to "仕事", "other" to "その他",
)

internal val dayNames = listOf("日", "月", "火", "水", "木", "金", "土", "祝")

internal fun dayName(day: Int) = if (day == 7) "祝日" else "${dayNames[day]}曜日"
internal fun dayLabels(days: Collection<Int>) = days.sorted().joinToString("・") { dayNames[it] }
internal fun JSONObject.string(key: String) = opt(key) as? String ?: ""
internal fun JSONArray.strings() = (0 until length()).mapNotNull { opt(it) as? String }

fun routineDay(date: LocalDate): Int = if (isHoliday(date)) 7 else date.dayOfWeek.value % 7

internal fun orderedDays(date: LocalDate): List<Int> {
    val week = List(7) { (date.dayOfWeek.value + it) % 7 }
    return if (isHoliday(date)) listOf(7) + week else week + 7
}

/** Web の storageMigration と同じ優先順で、旧形式を読み取り時に解釈する。 */
fun routineDays(row: JSONObject): Set<Int> {
    val sets = row.arr("sets").strings()
    val explicit = row.optJSONArray("daysOfWeek")
    if (row.has("daysOfWeek") && explicit == null) return emptySet()
    val days = when {
        explicit != null -> (0 until explicit.length()).map { index ->
            val n = explicit.opt(index) as? Number ?: return emptySet()
            n.toInt().takeIf { it in 0..7 && it.toDouble() == n.toDouble() } ?: return emptySet()
        }.toSet()
        "weekday" in sets -> (1..5).toSet()
        "weekend" in sets -> setOf(0, 6)
        else -> (0..6).toSet()
    }
    return when {
        row.string("holidayMode") == "only" -> setOf(7)
        row.string("holidayMode") == "include" -> days + 7
        row.string("holidayMode").isNotEmpty() -> days
        row.optBoolean("isHolidayPriority") -> setOf(7)
        row.optBoolean("showOnHoliday") -> days + 7
        row.string("holidayBehavior") == "only" -> setOf(7)
        row.string("holidayBehavior") == "show" || "holiday" in sets -> days + 7
        else -> days
    }
}

internal class RoutineRow(val json: JSONObject) {
    val id = json.string("id")
    val group = json.string("groupId").ifBlank { id }
    val day = json.arr("daysOfWeek").optInt(0, -1)
    val title = json.string("title")
    val category = json.string("category").takeIf { it in categories } ?: "other"
    val startTime = json.string("startTime")
    val duration = json.optInt("duration")
    val order = json.optInt("sortOrder")
    val goal = json.obj("weeklyGoal").optInt("targetPerWeek").takeIf { it in 1..7 }
    val notification = json.optInt("notificationMinutes").coerceAtLeast(0)
    val description = json.string("description")

    fun draft() = RoutineDraft(
        title = title, days = setOf(day), category = category, startTime = startTime,
        duration = duration.toString(), description = description,
        notification = if (json.isNull("notificationMinutes")) "" else notification.toString(),
        goal = goal?.toString().orEmpty(),
    )
}

private val legacyFields = listOf("sets", "showOnHoliday", "holidayBehavior", "isHolidayPriority", "holidayMode")

private fun JSONObject.normalized(day: Int, key: String, order: Int): RoutineRow {
    val row = copyJson()
    legacyFields.forEach { row.remove(it) }
    row.put("id", key).put("groupId", string("groupId").ifBlank { string("id") })
        .put("sortOrder", order).put("daysOfWeek", JSONArray().put(day))
        .put("isCompleted", false)
    if (row.string("category").isBlank()) row.put("category", "other")
    return RoutineRow(row)
}

/**
 * 旧データの複数曜日を 1 曜日 1 件に分ける。派生 ID は表示のたびに変えない。
 * 同じグループ・曜日が重複した旧版では、当日完了済みの単一曜日の ID を優先する。
 * 初回表示で同期世代を進めないよう、書き戻すのは利用者の変更時だけ。
 */
internal fun schedule(data: JSONObject, date: LocalDate): List<RoutineRow> {
    val completed = completedIds(data, date)
    val source = data.objects("routines").filter { it.string("id").isNotBlank() }
    val ids = source.map { it.string("id") }.toMutableSet()
    var last = source.maxOfOrNull { it.optInt("sortOrder") }?.coerceAtLeast(0) ?: 0
    val grouped = source.groupBy { it.string("groupId").ifBlank { it.string("id") } }
    val result = mutableListOf<RoutineRow>()
    for (members in grouped.values) {
        val entries = members.map { it to routineDays(it) }
        val used = mutableSetOf<Int>()
        val priority = compareBy<Pair<JSONObject, Set<Int>>> { it.first.string("id") !in completed }
        for ((raw, days) in entries.filter { it.second.size == 1 }.sortedWith(priority)) {
            val day = days.single()
            if (used.add(day)) result += raw.normalized(day, raw.string("id"), raw.optInt("sortOrder"))
        }
        val multiple = entries.filter { it.second.size > 1 }.sortedWith(
            priority.thenBy { it.first.optInt("sortOrder") }.thenBy { it.first.string("id") },
        )
        val slots = multiple.flatMap { it.second }.distinct().filterNot { it in used }.toMutableList()
        val primary = multiple.mapNotNull { (raw, days) ->
            val currentDay = routineDay(date)
            val day = currentDay.takeIf { raw.string("id") in completed && it in days && it in slots }
                ?: slots.firstOrNull { it in days } ?: return@mapNotNull null
            slots.remove(day)
            result += raw.normalized(day, raw.string("id"), raw.optInt("sortOrder"))
            raw to days
        }
        for (day in slots) {
            val raw = primary.first { day in it.second }.first
            var suffix = 0
            var key: String
            do {
                key = UUID.nameUUIDFromBytes("routine/${raw.string("id")}/$day/${suffix++}".toByteArray()).toString()
            } while (!ids.add(key))
            result += raw.normalized(day, key, ++last)
        }
    }
    return result.sortedBy { it.order }
}

internal fun displayRows(
    rows: List<RoutineRow>, day: Int, category: String, completed: Set<String>,
) = rows.filter { it.day == day && (category == "all" || it.category == category) }
    .sortedWith(compareBy<RoutineRow> { it.id in completed }.thenBy { it.startTime })

internal fun validSchedule(data: JSONObject): Boolean {
    val source = data.objects("routines")
    return source.size == data.arr("routines").length() &&
        source.all { it.string("id").isNotBlank() && routineDays(it).isNotEmpty() } &&
        source.distinctBy { it.string("id") }.size == source.size
}

internal fun checkedRows(data: JSONObject, today: LocalDate): List<RoutineRow> {
    require(validSchedule(data)) { "曜日または識別子が不正な予定があるため、変更できません。" }
    return schedule(data, today)
}

internal fun sameRows(a: List<RoutineRow>, b: List<RoutineRow>): Boolean {
    val byId = a.associateBy { it.id }
    return a.size == b.size && byId.size == a.size && b.distinctBy { it.id }.size == b.size &&
        b.all { row -> byId[row.id]?.let { sameJson(it.json, row.json) } == true }
}
