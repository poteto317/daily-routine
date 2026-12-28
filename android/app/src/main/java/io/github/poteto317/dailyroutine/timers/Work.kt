package io.github.poteto317.dailyroutine.timers

import io.github.poteto317.dailyroutine.core.*
import java.time.Instant
import java.time.LocalDateTime
import java.time.format.DateTimeFormatterBuilder
import org.json.JSONObject

private const val WORK = "workStopwatch"
private const val DRAFT = "workForm"
private val timestamp = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
private fun Long.iso() = timestamp.format(Instant.ofEpochMilli(this))

internal enum class WorkAction { START, STOP, DISCARD }

internal data class WorkClock(
    val id: String,
    val start: Long,
    val resumed: Long = start,
    val elapsed: Long = 0,
    val end: Long? = null,
) {
    val running get() = end == null
    fun elapsedAt(now: Long) = elapsed + if (running) (now - resumed).coerceAtLeast(0L) else 0L
    fun seconds(now: Long) = elapsedAt(now) / 1000

    fun save(local: JSONObject) {
        local.put(WORK, json(
            "id" to id, "start" to start, "resumed" to resumed, "elapsed" to elapsed, "end" to end,
        ))
    }
}

internal fun readWork(local: JSONObject): WorkClock? {
    val raw = local.optJSONObject(WORK) ?: return null
    val start = raw.optLong("start")
    val resumed = raw.optLong("resumed")
    val elapsed = raw.optLong("elapsed")
    val id = raw.optString("id")
    if (id.isBlank() || start <= 0 || resumed < start || elapsed < 0) return null
    return WorkClock(id, start, resumed, elapsed, raw.optLong("end").takeIf { it > 0 })
}

private fun clearWork(local: JSONObject) {
    local.remove(WORK)
    local.remove(DRAFT)
}

internal fun controlWork(
    local: JSONObject,
    now: LocalDateTime,
    action: WorkAction,
    expected: WorkClock? = readWork(local),
) {
    val watch = readWork(local)
    if (watch != expected) return
    val at = now.millis()
    when (action) {
        WorkAction.START -> when {
            watch == null -> {
                clearWork(local)
                WorkClock("ws-" + id(), at).save(local)
            }
            !watch.running -> {
                require(at >= (watch.end ?: watch.start)) { "停止時刻より前です。端末の日時を確認してください。" }
                watch.copy(resumed = at, end = null).save(local)
            }
        }
        WorkAction.STOP -> if (watch?.running == true) {
            require(at >= watch.resumed) { "計測開始より前です。端末の日時を確認してください。" }
            watch.copy(elapsed = watch.elapsedAt(at), end = at).save(local)
        }
        WorkAction.DISCARD -> clearWork(local)
    }
}

internal data class Mood(val value: String, val label: String, val emoji: String)
internal val moods = listOf(
    Mood("great", "絶好調", "😄"), Mood("good", "良い", "😊"), Mood("normal", "普通", "😐"),
    Mood("tired", "疲れた", "😮‍💨"), Mood("stressed", "ストレス", "😰"),
)

internal data class WorkForm(val name: String = "", val mood: String = "normal", val notes: String = "") {
    fun saveDraft(local: JSONObject, workId: String) {
        if (readWork(local)?.id == workId) {
            local.put(DRAFT, json("id" to workId, "name" to name, "mood" to mood, "notes" to notes))
        }
    }
}

internal fun readDraft(local: JSONObject, workId: String): WorkForm {
    val form = local.obj(DRAFT)
    if (form.optString("id") != workId) return WorkForm()
    return WorkForm(form.optString("name"), form.optString("mood", "normal"), form.optString("notes"))
}

/** Web と同じく、保存日の履歴に秒数・テンプレート・気分を記録する。終了は停止操作の時刻。 */
internal fun saveWork(
    data: JSONObject,
    local: JSONObject,
    expected: WorkClock,
    form: WorkForm,
    now: LocalDateTime,
) {
    if (expected != readWork(local)) return
    val end = expected.end ?: return
    val name = form.name.trim()
    require(name.isNotBlank()) { "作業名を入力してください。" }
    require(moods.any { it.value == form.mood }) { "気分を選択してください。" }
    val date = now.toLocalDate().toString()
    val history = data.obj("workSessionHistory")
    require(!history.has(date) || history.optJSONArray(date) != null) { "この日の作業履歴を読み込めません。" }
    val today = history.arr(date)
    require(today.objects().none { it.optString("id") == expected.id }) { "この計測はすでに記録されています。" }

    val created = now.millis().iso()
    val templates = data.arr("workTemplates")
    val template = templates.objects().firstOrNull { it.optString("name") == name }
        ?: json(
            "id" to "work-template-" + id(), "name" to name, "createdAt" to created, "updatedAt" to created,
        ).also { templates.put(it) }
    require(template.optString("id").isNotBlank()) { "テンプレートを読み込めません。" }
    template.put("lastUsedAt", created)
    val row = json(
        "id" to expected.id, "workTemplateId" to template.getString("id"), "workName" to name,
        "mood" to form.mood, "startTime" to expected.start.iso(), "endTime" to end.iso(),
        "duration" to expected.elapsed / 1000, "createdAt" to created,
    )
    if (form.notes.isNotBlank()) row.put("notes", form.notes.trim())
    data.put("workTemplates", templates)
    data.put("workSessionHistory", history.put(date, today.put(row)))
    clearWork(local)
}

internal fun deleteWork(data: JSONObject, date: String, expected: JSONObject) {
    val today = data.obj("workSessionHistory").arr(date)
    val index = (0 until today.length()).singleOrNull { i ->
        today.optJSONObject(i)?.optString("id") == expected.optString("id")
    }
    require(index != null && sameJson(today.getJSONObject(index), expected)) {
        "作業履歴が変更されました。内容を確認してください。"
    }
    today.remove(index)
}
