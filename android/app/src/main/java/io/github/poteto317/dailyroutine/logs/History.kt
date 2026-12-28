package io.github.poteto317.dailyroutine.logs

import io.github.poteto317.dailyroutine.core.*
import java.io.Serializable
import java.time.DayOfWeek
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

internal enum class Log(val key: String, val prefix: String, val multiple: Boolean) {
    Journal("journalHistory", "journal", true),
    Weekly("weeklyLogHistory", "weekly-log", false),
    Weight("weightHistory", "weight", false),
    Meal("mealHistory", "meal", true),
    Workout("workoutRecordHistory", "workout", true),
}

/** フォームを開いた時点の対象。保存・削除時に同期後の最新データと照合する。 */
internal data class LogRef(
    val kind: Log,
    val date: LocalDate,
    val id: String,
    val updatedAt: String,
) : Serializable

internal data class LogEntry(val kind: Log, val date: LocalDate, val value: JSONObject) {
    fun text(key: String) = value.opt(key) as? String ?: ""
    fun number(key: String) = value.optDouble(key).takeIf { it.isFinite() }?.compact().orEmpty()
    val id get() = text("id")
    val ref get() = LogRef(kind, date, id, text("updatedAt"))
}

internal fun JSONObject.records(kind: Log): List<LogEntry> {
    val history = obj(kind.key)
    val entries = mutableListOf<LogEntry>()
    for (key in history.keys()) {
        val day = runCatching { LocalDate.parse(key) }.getOrNull() ?: continue
        if (day.year !in 1..9999) continue
        if (kind == Log.Weekly && day.dayOfWeek != DayOfWeek.MONDAY) continue
        val raw = history.opt(key)
        val values = when {
            kind.multiple && raw is JSONArray -> raw.objects()
            raw is JSONObject && (!kind.multiple || kind == Log.Journal) -> listOf(raw)
            else -> continue
        }
        for (value in values) {
            val entry = LogEntry(kind, day, value)
            if (entry.id.isBlank()) continue
            if (kind == Log.Weekly && value.opt("content") !is String) continue
            if (kind == Log.Weight && value.optDouble("weight").let { !it.isFinite() || it <= 0 }) continue
            entries += entry
        }
    }
    val order = when (kind) {
        Log.Meal -> "time"
        Log.Workout -> "createdAt"
        else -> "updatedAt"
    }
    return entries.sortedWith(compareByDescending<LogEntry> { it.date }.thenByDescending { it.text(order) })
}

private const val stale = "記録が変更または削除されました。最新の記録を開き直してください。"
private const val invalid = "この日の保存形式を確認できないため、変更を中止しました。"

/** 日記の旧形式（オブジェクト1件）も読み、変更した日だけ現行の配列へ変換する。 */
private fun JSONObject.bucket(kind: Log, day: String): JSONArray = when {
    !has(day) -> JSONArray()
    optJSONArray(day) != null -> getJSONArray(day)
    kind == Log.Journal && optJSONObject(day) != null -> JSONArray().put(getJSONObject(day))
    else -> throw IllegalArgumentException(invalid)
}

private fun JSONArray.indexOfRecord(ref: LogRef): Int {
    val index = (0 until length()).singleOrNull { optJSONObject(it)?.optString("id") == ref.id }
    require(index != null && LogEntry(ref.kind, ref.date, getJSONObject(index)).ref == ref) { stale }
    return index
}

private fun JSONObject.requireSingle(ref: LogRef): JSONObject {
    val original = optJSONObject(ref.date.toString())
    require(original != null && LogEntry(ref.kind, ref.date, original).ref == ref) { stale }
    return original
}

internal fun JSONObject.deleteLog(ref: LogRef) {
    val history = obj(ref.kind.key)
    val key = ref.date.toString()
    if (ref.kind.multiple) {
        val bucket = history.bucket(ref.kind, key)
        bucket.remove(bucket.indexOfRecord(ref))
        if (bucket.length() == 0) history.remove(key) else history.put(key, bucket)
    } else {
        history.requireSingle(ref)
        history.remove(key)
    }
    put(ref.kind.key, history)
}

internal fun JSONObject.writeLog(
    kind: Log,
    date: LocalDate,
    ref: LogRef?,
    update: JSONObject.() -> Unit,
) {
    require(date.year in 1..9999) { "実在する日付を選んでください。" }
    require(ref == null || (ref.kind == kind && (kind.multiple || ref.date == date))) { stale }
    val history = obj(kind.key)
    val key = date.toString()
    val source = ref?.date?.toString() ?: key
    val before = if (kind.multiple) history.bucket(kind, source) else null
    val index = if (ref != null && before != null) before.indexOfRecord(ref) else null
    val now = isoNow()
    val record = when {
        ref == null -> {
            require(kind.multiple || !history.has(key)) { stale }
            json("id" to "${kind.prefix}-${id()}", "createdAt" to now)
        }
        index != null -> requireNotNull(before).getJSONObject(index).copyJson()
        else -> history.requireSingle(ref).copyJson()
    }
    record.update()
    record.put(if (kind == Log.Weekly) "weekStart" else "date", key)
    record.put("updatedAt", now)
    when {
        before == null -> history.put(key, record)
        index == null -> history.put(key, before.put(record))
        source == key -> history.put(key, before.put(index, record))
        else -> {
            val destination = history.bucket(kind, key)
            require((0 until destination.length()).none {
                destination.optJSONObject(it)?.optString("id") == ref?.id
            }) { stale }
            before.remove(index)
            if (before.length() == 0) history.remove(source) else history.put(source, before)
            history.put(key, destination.put(record))
        }
    }
    put(kind.key, history)
}
