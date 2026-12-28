package io.github.poteto317.dailyroutine.matrix

import io.github.poteto317.dailyroutine.core.objects
import kotlin.math.roundToInt
import org.json.JSONObject

private const val RESULTS = "testMatrix"

internal enum class Device(val field: String) { PC("pc"), SP("sp") }

internal enum class Status(val value: String, val label: String) {
    UNCHECKED("unchecked", "未確認"),
    OK("ok", "OK"),
    NG("ng", "NG"),
    NA("na", "対象外");

    fun next() = entries[(ordinal + 1) % entries.size]
}

internal class Matrix(source: JSONObject, local: JSONObject) {
    private val details = source.getJSONObject("details")
    val categories = source.getJSONArray("categories").objects().map {
        MatrixCategory(it, details, local.optJSONObject(RESULTS))
    }
    val items = categories.flatMap { it.items }
    val stats = MatrixStats(items)
}

internal class MatrixCategory(raw: JSONObject, details: JSONObject, saved: JSONObject?) {
    val id: String = raw.getString("id")
    val title: String = raw.getString("title")
    val badge: String? = raw.optJSONObject("badge")?.getString("text")
    val items = raw.getJSONArray("items").objects().map { item ->
        val itemId = item.getString("id")
        val cases = details.objects(itemId).map { MatrixRow(it, saved, parentId = itemId) }
        MatrixRow(item, saved, details = cases)
    }
    val stats = MatrixStats(items)

    fun matching(query: String, status: Status?): List<MatrixRow> {
        val text = query.trim()
        val entireCategory = text.isEmpty() || title.contains(text, ignoreCase = true)
        return items.filter { item ->
            (status == null || item.pc == status || item.sp == status) &&
                (entireCategory || item.contains(text) || item.details.any { it.contains(text) })
        }
    }
}

internal class MatrixRow(
    private val initial: JSONObject,
    saved: JSONObject?,
    parentId: String? = null,
    val details: List<MatrixRow> = emptyList(),
) {
    val id: String = initial.getString("id")
    val label: String = initial.getString(if (parentId == null) "label" else "scenario")
    val expected: String? = if (parentId == null) null else initial.getString("expected")
    private val key = if (parentId == null) id else "$parentId/$id"
    val pc: Status
    val sp: Status
    val note: String

    init {
        val row = saved?.optJSONObject(key)
        pc = if (details.isEmpty()) read(row, Device.PC) else aggregate { it.pc }
        sp = if (details.isEmpty()) read(row, Device.SP) else aggregate { it.sp }
        note = row?.opt("note") as? String ?: initial.getString("note")
    }

    fun contains(text: String) =
        id.contains(text, ignoreCase = true) || label.contains(text, ignoreCase = true) ||
            note.contains(text, ignoreCase = true) || expected?.contains(text, ignoreCase = true) == true

    fun matchingCaseIndex(query: String): Int {
        val text = query.trim()
        if (text.isEmpty() || contains(text)) return -1
        return details.indexOfFirst { it.contains(text) }
    }

    operator fun get(device: Device) = if (device == Device.PC) pc else sp

    fun okCount(device: Device) = details.count { it[device] == Status.OK }

    private fun read(saved: JSONObject?, device: Device): Status {
        val value = saved?.opt(device.field) ?: initial.getString(device.field)
        return Status.entries.firstOrNull { it.value == value } ?: Status.UNCHECKED
    }

    // Web と同じく、OK と対象外が混在する場合も未確認になる。
    private fun aggregate(status: (MatrixRow) -> Status) = when {
        details.any { status(it) == Status.NG } -> Status.NG
        details.all { status(it) == Status.OK } -> Status.OK
        details.all { status(it) == Status.NA } -> Status.NA
        else -> Status.UNCHECKED
    }

    fun toggle(local: JSONObject, device: Device) {
        if (details.isNotEmpty()) return
        edit(local) { put(device.field, read(this, device).next().value) }
    }

    fun setNote(local: JSONObject, note: String) {
        edit(local) { put("note", note) }
    }

    // 端末には変更したフィールドだけを保存し、手順と期待結果は常に同梱版を使う。
    private fun edit(local: JSONObject, change: JSONObject.() -> Unit) {
        val results = if (local.has(RESULTS)) local.getJSONObject(RESULTS) else JSONObject()
        val row = if (results.has(key)) results.getJSONObject(key) else JSONObject()
        results.put(key, row.apply(change))
        local.put(RESULTS, results)
    }
}

internal class MatrixStats(items: List<MatrixRow>) {
    val total = items.size
    val ok = items.count { it.pc == Status.OK && it.sp == Status.OK }
    val ng = items.count { it.pc == Status.NG || it.sp == Status.NG }
    val unchecked = items.count { it.pc == Status.UNCHECKED || it.sp == Status.UNCHECKED }
    val progress = if (total == 0) 0 else ((total - unchecked).toDouble() / total * 100).roundToInt()
}

internal fun resetMatrix(local: JSONObject) {
    local.remove(RESULTS)
}
