package io.github.poteto317.dailyroutine.todo

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDateTime
import java.time.format.DateTimeFormatterBuilder
import kotlin.math.roundToInt
import org.json.JSONArray
import org.json.JSONObject

private val webInstant = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
internal fun todoTime(now: LocalDateTime): String = webInstant.format(now.atZone(japan).toInstant())

internal val JSONObject.todoId: String get() = optString("id")
internal val JSONObject.todoTitle: String get() = optString("title")
internal val JSONObject.todos: List<JSONObject> get() = objects("items")
internal val JSONObject.done: Boolean get() = optBoolean("isCompleted")
internal val JSONObject.depth: Int get() = optInt("indent").coerceIn(0, 3)
internal val JSONObject.categories: Map<String, JSONObject>
    get() = objects("todoCategories").associateBy { it.todoId }

internal const val changedTodo = "Todoが変更されました。内容を確認してもう一度操作してください。"

internal fun JSONObject.todoList(id: String) =
    requireNotNull(objects("todoLists").singleOrNull { it.todoId == id }) { changedTodo }

internal fun JSONObject.todo(id: String) = requireNotNull(todos.singleOrNull { it.todoId == id }) { changedTodo }

private fun JSONObject.validRows(key: String, valid: (JSONObject) -> Boolean): Boolean {
    val rows = optJSONArray(key) ?: return false
    val seen = mutableSetOf<String>()
    for (i in 0 until rows.length()) {
        val row = rows.optJSONObject(i) ?: return false
        val id = row.opt("id") as? String ?: return false
        if (id.isBlank() || !seen.add(id) || !valid(row)) return false
    }
    return true
}

// 不正な配列を objects() で読み飛ばしたまま書き戻さない。
internal fun JSONObject.validTodoData(): Boolean =
    validRows("todoLists") { list ->
        list.todoId != "management" && list.opt("title") is String && list.validRows("items") { item ->
            item.opt("title") is String && (item.isNull("isCompleted") || item.opt("isCompleted") is Boolean) &&
                (item.isNull("indent") || (item.opt("indent") as? Number)?.toDouble() == item.depth.toDouble())
        }
    } && validRows("todoCategories") { it.opt("name") is String }

internal fun JSONObject.todoCategory(categories: Map<String, JSONObject>): JSONObject? =
    categories[opt("categoryId") as? String]

internal fun JSONObject.todoDisplayColor(categories: Map<String, JSONObject>): String? =
    todoCategory(categories)?.opt("color") as? String ?: opt("bgColor") as? String

internal data class TodoProgress(val completed: Int, val total: Int) {
    val fraction get() = if (total == 0) 0f else completed.toFloat() / total
    val percent get() = if (total == 0) 0 else (completed * 100.0 / total).roundToInt()
}

internal fun JSONObject.todoProgress() = todos.let { TodoProgress(it.count { item -> item.done }, it.size) }

internal fun String.validName() = trim().also { require(it.isNotBlank()) { "名前を入力してください。" } }

internal fun JSONObject.setTodoTitle(title: String) {
    put("title", title.validName())
}

internal fun JSONObject.setOptional(key: String, value: String?) {
    if (value == null) remove(key) else put(key, value)
}

internal fun JSONObject.createTodoList(name: String, at: String): JSONObject {
    val list = json("id" to id(), "title" to name.validName(), "items" to JSONArray(), "createdAt" to at, "updatedAt" to at)
    getJSONArray("todoLists").put(list)
    return list
}

internal fun JSONObject.removeTodoList(id: String) {
    todoList(id)
    put("todoLists", JSONArray(objects("todoLists").filterNot { it.todoId == id }))
}

internal fun JSONObject.createTodoCategory(name: String, color: String?, at: String): JSONObject {
    val category = json("id" to id(), "createdAt" to at)
    category.editTodoCategory(name, color)
    getJSONArray("todoCategories").put(category)
    return category
}

internal fun JSONObject.editTodoCategory(name: String, color: String?) {
    put("name", name.validName())
    setOptional("color", color)
}

internal fun JSONObject.removeTodoCategory(id: String) {
    require(id in categories) { changedTodo }
    // Web と同様に参照先が消えた項目は未分類として描画し、元の categoryId は維持する。
    put("todoCategories", JSONArray(objects("todoCategories").filterNot { it.todoId == id }))
}

internal fun JSONObject.moveTodoCategory(from: String, to: String) {
    val rows = objects("todoCategories").toMutableList()
    val start = rows.indexOfFirst { it.todoId == from }
    val end = rows.indexOfFirst { it.todoId == to }
    if (start < 0 || end < 0 || start == end) return
    rows.add(end, rows.removeAt(start))
    put("todoCategories", JSONArray(rows))
}
