package io.github.poteto317.dailyroutine.todo

import org.json.JSONArray
import org.json.JSONObject

internal data class TodoRow(val item: JSONObject, val parent: Boolean, val canInsert: Boolean)
internal data class TodoSection(val completed: Boolean, val category: String?)
internal data class TodoBlock(val rows: List<TodoRow>, val section: TodoSection) {
    val root get() = rows.first().item
}

/** todoBlocks で同じセクションが隣り合うため、最初と最後の添字が移動可能な範囲になる。 */
internal fun List<TodoBlock>.sectionRanges(): Map<TodoSection, IntRange> = buildMap {
    for ((index, block) in this@sectionRanges.withIndex()) {
        val first = get(block.section)?.first ?: index
        put(block.section, first..index)
    }
}

internal fun List<JSONObject>.familyEnd(index: Int): Int {
    var end = index + 1
    while (end < size && this[end].depth > this[index].depth) end++
    return end
}

private fun List<JSONObject>.families(): List<List<JSONObject>> = buildList {
    var index = 0
    while (index < this@families.size) {
        val end = this@families.familyEnd(index)
        add(this@families.subList(index, end))
        index = end
    }
}

internal fun List<JSONObject>.visibleTodos(hideCompleted: Boolean, collapsed: Set<String>): List<JSONObject> {
    var collapsedDepth = Int.MAX_VALUE
    return filter { item ->
        if (item.depth > collapsedDepth) return@filter false
        val shown = !hideCompleted || !item.done
        collapsedDepth = if (shown && item.todoId in collapsed) item.depth else Int.MAX_VALUE
        shown
    }
}

private fun JSONObject.section(categories: Map<String, JSONObject>) =
    TodoSection(done, todoCategory(categories)?.todoId)

/** 折りたたみ・完了非表示を適用した後、親の完了状態とカテゴリの管理順で子孫ごと並べる。 */
internal fun JSONObject.todoBlocks(
    categories: Map<String, JSONObject>,
    collapsed: Set<String>,
): List<TodoBlock> {
    val items = todos
    val hide = optBoolean("hideCompleted")
    val roots = items.families().mapTo(mutableSetOf()) { it.first().todoId }
    val parents = items.indices.filter { i ->
        (i + 1 until items.familyEnd(i)).any { !hide || !items[it].done }
    }.mapTo(mutableSetOf()) { items[it].todoId }
    val ranks = categories.keys.withIndex().associate { it.value to it.index }
    return items.visibleTodos(hide, collapsed).families().map { family ->
        val rows = family.map { item ->
            TodoRow(item, item.todoId in parents, !(item.done && item.todoId in roots))
        }
        TodoBlock(rows, family.first().section(categories))
    }.sortedWith(compareBy({ it.section.completed }, { ranks[it.section.category] ?: Int.MAX_VALUE }))
}

internal fun List<JSONObject>.maxDepth(index: Int): Int =
    if (index == 0) 0 else minOf(3, this[index - 1].depth + 1)

internal fun JSONObject.shiftIndent(id: String, direction: Int) {
    val items = todos
    val index = items.indexOfFirst { it.todoId == id }
    require(index >= 0) { changedTodo }
    val item = items[index]
    val next = item.depth + direction
    if (direction == 1 && next > items.maxDepth(index)) return
    if ((direction == -1 || direction == 1) && next in 0..3) item.put("indent", next)
}

/** 並べ替えは同じセクションの親同士だけ。着地点の子孫を移動元に取り込まない。 */
internal fun JSONObject.moveTodoBlock(from: String, to: String, categories: Map<String, JSONObject>) {
    if (from == to || (optBoolean("hideCompleted") && todos.any { it.done })) return
    val blocks = todos.families().toMutableList()
    val start = blocks.indexOfFirst { it.first().todoId == from }
    val end = blocks.indexOfFirst { it.first().todoId == to }
    if (start < 0 || end < 0) return
    if (blocks[start].first().section(categories) != blocks[end].first().section(categories)) return
    blocks.add(end, blocks.removeAt(start))
    put("items", JSONArray(blocks.flatten()))
}
