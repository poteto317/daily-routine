package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

private const val PRESET_CHANGED = "プリセットが削除または更新されました。内容を確認してやり直してください。"
private val templateFields = listOf("title", "startTime", "duration", "category", "description", "notificationMinutes")

private fun template(row: JSONObject) = JSONObject().apply {
    templateFields.forEach { key -> if (!row.isNull(key)) put(key, row.get(key)) }
}

private fun JSONObject.hasInteger(field: String, range: IntRange): Boolean {
    val number = opt(field) as? Number ?: return false
    return number.toInt() in range && number.toDouble() == number.toInt().toDouble()
}

private fun validTemplate(row: JSONObject): Boolean =
    row.string("title").isNotBlank() && minuteOf(row.string("startTime")) != null &&
        row.hasInteger("duration", 1..1440) && row.string("category") in categories &&
        (!row.has("description") || row.opt("description") is String) &&
        (!row.has("notificationMinutes") || row.hasInteger("notificationMinutes", 0..Int.MAX_VALUE))

/** Web の保存済みプリセットの正規化と同じく、タイトルと開始時刻の組で重複を除く。 */
internal fun templates(preset: JSONObject): List<JSONObject> =
    preset.objects("routineTemplates").filter(::validTemplate)
        .distinctBy { it.string("title") to it.string("startTime") }
        .sortedBy { it.string("startTime") }

internal fun sourceRows(rows: List<RoutineRow>, day: Int): List<RoutineRow> =
    rows.filter { it.day == day && validTemplate(it.json) }.sortedBy { it.startTime }

private fun currentPreset(data: JSONObject, expected: JSONObject): JSONObject {
    val found = data.objects("presets").singleOrNull { it.string("id") == expected.string("id") }
    require(found != null && sameJson(found, expected)) { PRESET_CHANGED }
    return found
}

internal fun savePreset(
    data: JSONObject, today: LocalDate, name: String, description: String, sourceDay: Int?,
    editing: JSONObject? = null, expectedSource: List<RoutineRow>? = null,
) {
    require(name.isNotBlank()) { "プリセット名を入力してください。" }
    val now = isoNow()
    val old = editing?.let { currentPreset(data, it) }
    val preset = old?.copyJson() ?: json("id" to "preset-${id()}")
    if (sourceDay != null) {
        require(sourceDay in 0..7) { "元の曜日を選択してください。" }
        val source = sourceRows(schedule(data, today), sourceDay)
        require(source.isNotEmpty()) { "ルーティンがある曜日を選択してください。" }
        require(expectedSource == null || sameRows(source, expectedSource)) { "元の曜日の内容が変わりました。確認してください。" }
        preset.put("routineTemplates", JSONArray(source.map { template(it.json) }))
    } else require(old != null && templates(old).isNotEmpty()) { "元の曜日を選択してください。" }
    preset.put("name", name.trim())
    if (description.isBlank()) preset.remove("description") else preset.put("description", description.trim())
    if (old != null && sameJson(preset, old)) return
    if (preset.string("createdAt").isBlank()) preset.put("createdAt", preset.string("updatedAt").ifBlank { now })
    preset.put("updatedAt", now)
    val list = data.objects("presets")
    val updated = if (old == null) list + preset else list.map { if (it === old) preset else it }
    data.put("presets", JSONArray(updated))
}

internal fun duplicatePreset(data: JSONObject, preset: JSONObject) {
    val current = currentPreset(data, preset)
    val now = isoNow()
    val duplicate = current.copyJson().put("id", "preset-${id()}")
        .put("name", current.string("name").trim() + "のコピー")
        .put("createdAt", now).put("updatedAt", now)
    data.put("presets", data.arr("presets").put(duplicate))
}

internal fun deletePreset(data: JSONObject, preset: JSONObject) {
    val current = currentPreset(data, preset)
    data.put("presets", JSONArray(data.objects("presets").filterNot { it === current }))
}

internal fun reorderPresets(data: JSONObject, ids: List<String>, from: Int, to: Int) {
    val current = data.objects("presets")
    require(current.map { it.string("id") } == ids && ids.distinct().size == ids.size) { PRESET_CHANGED }
    data.put("presets", JSONArray(moved(current, from, to)))
}

/** 確認した予定のみを置き換え、別の曜日や同期で増えた予定を消さない。 */
internal fun applyPreset(
    data: JSONObject, today: LocalDate, preset: JSONObject, days: Set<Int>, expected: List<RoutineRow>,
) {
    require(days.isNotEmpty() && days.all { it in 0..7 }) { "適用する曜日を選んでください。" }
    val source = templates(currentPreset(data, preset))
    require(source.isNotEmpty()) { "有効なルーティンがないプリセットは適用できません。" }
    val (replaced, keep) = checkedRows(data, today).partition { it.day in days }
    require(sameRows(replaced, expected)) { "選択した曜日の予定が変わりました。置き換える内容を再確認してください。" }
    val now = isoNow()
    var order = keep.maxOfOrNull { it.order } ?: -1
    val additions = source.flatMap { row ->
        val group = id()
        days.sorted().map { day -> newMember(template(row), group, day, ++order, now) }
    }
    saveSchedule(data, today, keep + additions)
}
