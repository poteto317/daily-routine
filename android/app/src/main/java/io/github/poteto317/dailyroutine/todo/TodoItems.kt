package io.github.poteto317.dailyroutine.todo

import io.github.poteto317.dailyroutine.core.id
import io.github.poteto317.dailyroutine.core.json
import org.json.JSONArray
import org.json.JSONObject

internal fun JSONObject.addTodo(
    title: String,
    at: String,
    below: String? = null,
    collapsed: Set<String> = emptySet(),
): JSONObject {
    val item = json("id" to id(), "title" to title.validName(), "isCompleted" to false, "createdAt" to at)
    item.setOptional("bgColor", opt("defaultItemBgColor") as? String)
    val items = todos.toMutableList()
    val index = when {
        below != null -> placeBelow(items, item, below, collapsed)
        optString("addItemPosition") == "first" -> 0
        else -> items.size
    }
    items.add(index, item)
    put("items", JSONArray(items))
    return item
}

private fun JSONObject.placeBelow(
    items: List<JSONObject>, item: JSONObject, below: String, collapsed: Set<String>,
): Int {
    val index = items.indexOfFirst { it.todoId == below }
    require(index >= 0) { changedTodo }
    val target = items[index]
    val visible = items.visibleTodos(optBoolean("hideCompleted"), collapsed).mapTo(mutableSetOf()) { it.todoId }
    require(below in visible) { changedTodo }
    val root = (0 until index).none { items[it].depth < target.depth }
    require(!root || !target.done) { "完了済みの親の下には追加できません。" }

    // 子孫が見えるときは最初の子、それ以外は折りたたんだ子孫の後ろに同じ深さで入れる。
    val end = items.familyEnd(index)
    val asChild = (index + 1 until end).any { items[it].todoId in visible }
    val indent = if (asChild) maxOf(target.depth + 1, items[index + 1].depth) else target.depth
    if (indent > 0) item.put("indent", indent)
    item.setOptional("categoryId", target.opt("categoryId") as? String)
    return if (asChild) index + 1 else end
}

internal fun JSONObject.toggleTodo() {
    put("isCompleted", !done)
}

internal fun JSONObject.removeTodo(id: String) {
    todo(id)
    put("items", JSONArray(todos.filterNot { it.todoId == id }))
}

internal fun JSONObject.setAllTodoColors(color: String?) {
    setOptional("defaultItemBgColor", color)
    todos.forEach { it.setOptional("bgColor", color) }
}

/** 貼り付けの確定時にだけ両リストをまとめて変更する。キャンセル・中断では元の項目が残る。 */
internal fun JSONObject.pasteTodos(from: String, to: String, selected: Set<String>) {
    val source = todoList(from)
    val target = todoList(to)
    val (moving, remaining) = source.todos.partition { it.todoId in selected }
    require(selected.isNotEmpty() && moving.size == selected.size) { changedTodo }
    val existing = if (from == to) remaining else target.todos
    require(existing.none { it.todoId in selected }) { "貼り付け先に同じTodoがあります。" }
    val base = moving.minOf { it.depth }
    if (base > 0) moving.forEach { it.put("indent", it.depth - base) }
    if (from != to) source.put("items", JSONArray(remaining))
    target.put("items", JSONArray(existing + moving))
}
