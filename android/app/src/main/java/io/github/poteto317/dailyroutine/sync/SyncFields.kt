package io.github.poteto317.dailyroutine.sync

import io.github.poteto317.dailyroutine.core.emptyPayload
import io.github.poteto317.dailyroutine.core.json
import java.time.Instant
import org.json.JSONArray
import org.json.JSONObject

class LargeUploadException(val bytes: Int) : IllegalStateException(
    "同期データが大きいため、保存に失敗する可能性があります。続けますか？",
)

private const val INVALID = "同期データの形式が正しくありません。"
private const val TOO_LARGE = "同期データが大きすぎます。記録を整理してから再実行してください。"
private val payloadKeys by lazy { emptyPayload().keys().asSequence().toSet() }
private val monthPattern = Regex("^[0-9]{4}-[0-9]{2}-")

internal fun documentId(id: String): String {
    require(id.isNotEmpty() && id != "." && id != ".." && '/' !in id &&
        !(id.startsWith("__") && id.endsWith("__")) && id.toByteArray().size <= 1_500) { INVALID }
    return id
}

private fun modified(value: Any?): Long {
    val time = when (value) {
        is Number -> value.toLong().also { require(value.toDouble() == it.toDouble()) { INVALID } }
        is String -> runCatching { Instant.parse(value).toEpochMilli() }.getOrNull()
        else -> null
    }
    require(time != null && time in 0..8_640_000_000_000_000L) { INVALID }
    return time
}

private fun Fields.deviceId(): String {
    val device = get("deviceId")
    require(device is String && device.isNotBlank()) { INVALID }
    return device
}

internal fun remoteVersion(fields: Fields) = RemoteVersion(modified(fields["lastModified"]), fields.deviceId())

internal fun snapshotMeta(id: String, fields: Fields) =
    RemoteSnapshot(documentId(id), modified(fields["uploadedAt"]), fields.deviceId())

internal fun Fields.monthKeys(): List<String>? {
    if (!containsKey("dailyHistoryMonths")) return null
    val months = this["dailyHistoryMonths"]
    require(months is List<*>) { INVALID }
    return months.map {
        require(it is String) { INVALID }
        documentId(it)
    }.also { require(it.distinct().size == it.size) { INVALID } }
}

internal fun Any?.asFields(): Fields {
    require(this is Map<*, *> && keys.all { it is String }) { INVALID }
    @Suppress("UNCHECKED_CAST")
    return this as Fields
}

private fun Any?.isObjectList() = this is List<*> && all { it is Map<*, *> }

private fun validDay(day: Any?): Boolean {
    if (day !is Map<*, *>) return false
    val ids = day["completedRoutineIds"]
    return day["date"] is String && ids is List<*> && ids.all { it is String } &&
        ("routineSnapshots" !in day || day["routineSnapshots"].isObjectList())
}

/** 不明な端末用キーは送らず、認識している項目内の未知の属性は保持する。 */
internal fun Fields.payload(complete: Boolean = false): Fields {
    val result = filterKeys { it in payloadKeys }.toMutableMap()
    // Web 旧版の日記だけは 1 日 1 オブジェクト。複数件ある日の順序と未対応の属性を保持する。
    if ("journalHistory" in result) {
        result["journalHistory"] = result["journalHistory"].asFields().mapValues { (_, value) ->
            if (value is Map<*, *>) listOf(value) else value
        }
    }
    require(result.isNotEmpty() && (!complete || result.keys == payloadKeys)) { INVALID }
    for ((key, value) in result) {
        val valid = when (key) {
            "dailyProgress" -> value == null || validDay(value)
            "dailyHistory" -> value.asFields().values.all(::validDay)
            "settings" -> value is Map<*, *>
            "budgetData" -> value.asFields()["expenses"].asFields().values.all { it.isObjectList() }
            "weightHistory", "pomodoroHistory", "weeklyLogHistory" ->
                value.asFields().values.all { it is Map<*, *> }
            "mealHistory", "workoutRecordHistory", "workSessionHistory", "journalHistory" ->
                value.asFields().values.all { it.isObjectList() }
            else -> value.isObjectList()
        }
        require(valid) { INVALID }
    }
    return result
}

internal fun monthOf(key: String) = if (monthPattern.containsMatchIn(key)) key.take(7) else "other"

internal fun splitLocal(data: Fields) = splitHistory(data.payload(complete = true))

internal fun splitHistory(data: Fields): MonthlyData {
    val buckets = sortedMapOf<String, MutableMap<String, Any?>>()
    for ((date, entry) in data["dailyHistory"].asFields()) {
        buckets.getOrPut(monthOf(date)) { mutableMapOf() }[date] = entry
    }
    return MonthlyData(data - "dailyHistory", buckets.mapValues { mapOf("entries" to it.value) })
}

private fun Any?.firestoreValue(): Any? = when {
    this === JSONObject.NULL -> null
    this is JSONObject -> toFields()
    this is JSONArray -> List(length()) { index ->
        val value = get(index)
        require(value !is JSONArray) { INVALID }
        value.firestoreValue()
    }
    this is String || this is Boolean || this is Long || this is Int -> this
    this is Number && toDouble().isFinite() -> toDouble()
    else -> throw IllegalArgumentException(INVALID)
}

internal fun JSONObject.toFields(): Fields = keys().asSequence().associateWith { get(it).firestoreValue() }

private fun validateJson(value: Any?) {
    when (value) {
        null, is String, is Boolean -> Unit
        is Number -> require(value.toDouble().isFinite()) { INVALID }
        is Map<*, *> -> value.asFields().values.forEach(::validateJson)
        is List<*> -> value.forEach(::validateJson)
        else -> throw IllegalArgumentException(INVALID)
    }
}

internal fun Fields.toJson(): JSONObject {
    validateJson(this)
    return json("data" to this).getJSONObject("data")
}

/** Web と同じく、日次記録を分離した後の文書ごとに UTF-8 バイト数を比較する。 */
internal fun MonthlyData.checkSize(allowLarge: Boolean, id: String, deviceId: String) {
    val main = (base + ("dailyHistoryMonths" to months.keys.toList())).toJson().toString().toByteArray().size
    // 警告は Web と同じ本文の比較。上限判定には最大の文書である履歴の外側も含める。
    val timestamp = System.currentTimeMillis()
    val envelope = json(
        "id" to id, "deviceId" to deviceId, "uploadedAt" to timestamp, "updatedAt" to timestamp,
        "data" to JSONObject(),
    ).toString().toByteArray().size - 2
    var largest = main
    var total = (main + envelope) * 3L
    for (doc in months.values) {
        val size = doc.toJson().toString().toByteArray().size
        largest = maxOf(largest, size)
        total += size * 2L
    }
    require(largest < 1_048_576 && main + envelope < 1_048_576 && total < 10_485_760L) { TOO_LARGE }
    if (largest >= 786_432 && !allowLarge) throw LargeUploadException(largest)
}
