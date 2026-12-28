package io.github.poteto317.dailyroutine.todo

import io.github.poteto317.dailyroutine.core.*
import org.json.JSONArray
import org.json.JSONObject

internal fun JSONObject.orderedTodoLists(): List<JSONObject> {
    val lists = objects("todoLists").associateBy { "todo-list-${it.todoId}" }
    return menuFor(this, isAdmin = true, includeHidden = true).mapNotNull { lists[it.id] }
}

/** 固定項目以外は全件保存する。未登録のリストも旧 todo-lists の位置に展開する。 */
private fun JSONObject.fullOrder(): List<String> {
    val visible = menuFor(this, isAdmin = true, includeHidden = true).filterNot { it.fixed }.map { it.id }
    val saved = obj("settings").arr("menuOrder")
    val ids = (0 until saved.length()).mapNotNull { saved.opt(it) as? String }
    val unknown = (ids.distinct() - visible.toSet()) - "todo-lists"
    if (unknown.isEmpty()) return visible
    val anchor = ids.indexOf("todo-lists").takeIf { it >= 0 }
        ?: ids.indexOfLast { it.startsWith("todo-list-") && it != "todo-list-management" }
    val dynamic = objects("todoLists").mapTo(mutableSetOf()) { "todo-list-${it.todoId}" }
    // menuFor に現れない将来版の機能や削除済みのリストも、保存順の同じ位置に残す。
    return (visible + unknown).sortedBy { key ->
        val index = ids.indexOf(key)
        when {
            index >= 0 -> index.toDouble()
            key in dynamic && anchor >= 0 -> anchor + 0.5
            else -> Double.POSITIVE_INFINITY
        }
    }
}

internal fun JSONObject.moveTodoList(from: String, to: String) {
    val slots = orderedTodoLists().map { it.todoId }.toMutableList()
    val start = slots.indexOf(from)
    val end = slots.indexOf(to)
    if (start < 0 || end < 0 || start == end) return
    slots.add(end, slots.removeAt(start))
    val ids = slots.map { "todo-list-$it" }
    val members = ids.toSet()
    val replacements = ids.iterator()
    val order = fullOrder().map { if (it in members) replacements.next() else it }
    getJSONObject("settings").put("menuOrder", JSONArray(order))
}
