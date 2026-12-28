package io.github.poteto317.dailyroutine.todo

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDateTime
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class TodoTest {
    private val at = "2026-12-27T23:59:00.123Z"
    private val data = emptyPayload()
    private val list = data.createTodoList(" 休日 ", at)
    private val listId = list.todoId

    private fun item(title: String, depth: Int = 0, done: Boolean = false, category: String? = null): JSONObject =
        list.addTodo(title, at).apply {
            if (depth > 0) put("indent", depth)
            if (done) put("isCompleted", true)
            if (category != null) put("categoryId", category)
        }

    private fun order(target: JSONObject = list) = target.todos.map { "${it.todoTitle}:${it.depth}" }
    private fun visible(collapsed: Set<String> = emptySet()) =
        list.todoBlocks(data.categories, collapsed).flatMap { it.rows }.map { it.item.todoTitle }

    @Test fun listLifecyclePreservesWebFieldsAndRejectsBlanks() {
        assertEquals(at, todoTime(LocalDateTime.parse("2026-12-28T08:59:00.123456")))
        assertEquals("休日", list.todoTitle)
        assertEquals(at, list.getString("createdAt"))
        assertEquals(at, list.getString("updatedAt"))
        assertTrue(list.todos.isEmpty())
        assertThrows(IllegalArgumentException::class.java) { data.createTodoList("   ", at) }
        assertThrows(IllegalArgumentException::class.java) { list.addTodo("　", at) }
        list.put("future", json("ok" to true))
        list.setTodoTitle(" 週末 ")
        list.put("isHidden", true)
        assertEquals("週末", data.orderedTodoLists().single().todoTitle)
        assertTrue(menuFor(data, false).none { it.id == "todo-list-$listId" })
        assertTrue(list.obj("future").getBoolean("ok"))
        data.removeTodoList(listId)
        assertTrue(data.objects("todoLists").isEmpty())
    }

    @Test fun managementOrderUsesOnlyTodoSlotsAndKeepsUnknownIds() {
        val hidden = data.createTodoList("非表示", at).put("isHidden", true)
        val last = data.createTodoList("平日", at)
        val settings = data.obj("settings")
        settings.put("menuOrder", JSONArray(listOf("journal", "todo-lists", "future", "budget", "todo-list-gone")))
        data.moveTodoList(last.todoId, listId)
        assertEquals(listOf("平日", "休日", "非表示"), data.orderedTodoLists().map { it.todoTitle })
        assertEquals(listOf("休日", "非表示", "平日"), data.objects("todoLists").map { it.todoTitle })
        val ids = settings.arr("menuOrder")
        assertEquals(listOf("journal", "todo-list-${last.todoId}", "todo-list-$listId",
            "todo-list-${hidden.todoId}", "future", "budget", "todo-list-gone"), (0..6).map { ids.getString(it) })
        assertFalse((0 until ids.length()).any { ids.getString(it) == "todo-lists" })
        data.createTodoList("新規", at)
        assertEquals(listOf("平日", "休日", "新規"), menuFor(data, false).filter { it.feature == "todoLists" }.map { it.label })
    }

    @Test fun firstAndLastInsertionUseListDefaultsAndKeepUnknownProperties() {
        list.setAllTodoColors("bg-green-50")
        val first = item(" 最初 ").put("other", 42)
        list.put("addItemPosition", "first")
        item("先頭")
        list.put("addItemPosition", "last")
        item("末尾")
        assertEquals(listOf("先頭:0", "最初:0", "末尾:0"), order())
        assertTrue(list.todos.all { !it.done && it.getString("bgColor") == "bg-green-50" })
        first.setTodoTitle("編集")
        first.toggleTodo()
        assertEquals("編集", list.todos[1].todoTitle)
        assertTrue(list.todos[1].done)
        assertEquals(42, list.todos[1].getInt("other"))
        list.removeTodo(first.todoId)
        assertEquals(listOf("先頭:0", "末尾:0"), order())
    }

    @Test fun insertBelowInheritsCategoryAndRespectsHiddenDescendants() {
        val parent = item("親", category = "c").put("bgColor", "bg-blue-50")
        item("子", 2, done = true)
        item("孫", 3)
        item("次")
        list.put("hideCompleted", true)
        val inserted = list.addTodo("直下", at, parent.todoId)
        assertEquals("c", inserted.getString("categoryId"))
        assertFalse(inserted.has("bgColor"))
        assertEquals(listOf("親:0", "直下:2", "子:2", "孫:3", "次:0"), order())
        list.addTodo("隣", at, parent.todoId, setOf(parent.todoId))
        assertEquals(listOf("親:0", "直下:2", "子:2", "孫:3", "隣:0", "次:0"), order())
        assertEquals(listOf("親", "隣", "次"), visible(setOf(parent.todoId)))
        assertThrows(IllegalArgumentException::class.java) { list.addTodo("追加", at, "missing") }
    }

    @Test fun hiddenCompletedParentDoesNotCollapseItsIncompleteChildrenOrStealNewChildren() {
        val a = item("A")
        val b = item("B", done = true)
        item("C", 1)
        list.put("hideCompleted", true)
        assertEquals(listOf("A", "C"), visible(setOf(b.todoId)))
        list.addTodo("D", at, a.todoId)
        assertEquals(listOf("A:0", "D:0", "B:0", "C:1"), order())
        list.put("hideCompleted", false)
        assertThrows(IllegalArgumentException::class.java) { list.addTodo("E", at, b.todoId) }
    }

    @Test fun hierarchyCannotSkipLevelsOrExceedThree() {
        val items = (0..4).map { item(it.toString()) }
        items.forEach { row -> repeat(5) { list.shiftIndent(row.todoId, 1) } }
        assertEquals(listOf(0, 1, 2, 3, 3), list.todos.map { it.depth })
        repeat(5) { list.shiftIndent(items.last().todoId, -1) }
        assertEquals(0, list.todos.last().depth)
    }

    @Test fun displayOrdersWholeFamiliesByCompletionThenCategoryAndUsesCategoryColor() {
        val work = data.createTodoCategory(" 業務 ", "bg-red-50", at)
        val home = data.createTodoCategory("家", null, at)
        assertEquals("業務", work.getString("name"))
        item("未分類", category = "deleted")
        item("完了", done = true, category = work.todoId)
        item("私用", category = home.todoId)
        val parent = item("親", category = work.todoId)
        item("子", 1, done = true, category = home.todoId)
        list.setAllTodoColors("bg-blue-50")
        assertEquals("bg-red-50", parent.todoDisplayColor(data.categories))
        assertEquals(listOf("親", "子", "私用", "未分類", "完了"), visible())
        assertEquals(2, list.todoProgress().completed)
        assertEquals(40, list.todoProgress().percent)
        data.moveTodoCategory(home.todoId, work.todoId)
        assertEquals(listOf("私用", "親", "子", "未分類", "完了"), visible())
        work.put("future", true)
        work.editTodoCategory(" 仕事 ", "bg-purple-50")
        assertTrue(work.getBoolean("future"))
        assertEquals("仕事", work.getString("name"))
        assertEquals("bg-purple-50", parent.todoDisplayColor(data.categories))
        data.removeTodoCategory(work.todoId)
        assertEquals(work.todoId, parent.getString("categoryId"))
        assertEquals("bg-blue-50", parent.todoDisplayColor(data.categories))
        list.setAllTodoColors(null)
        assertFalse(list.has("defaultItemBgColor"))
        assertTrue(list.todos.none { it.has("bgColor") })
    }

    @Test fun reorderingMovesFamiliesWithinTheSameSectionOnly() {
        val a = item("A")
        val child = item("子A", 1)
        val b = item("B")
        item("子B", 1)
        val done = item("完了", done = true)
        val cat = data.createTodoCategory("買い物", null, at)
        val other = item("別", category = cat.todoId)
        list.moveTodoBlock(a.todoId, b.todoId, data.categories)
        assertEquals(listOf("B:0", "子B:1", "A:0", "子A:1", "完了:0", "別:0"), order())
        list.moveTodoBlock(a.todoId, b.todoId, data.categories)
        val initial = order()
        list.moveTodoBlock(child.todoId, b.todoId, data.categories)
        list.moveTodoBlock(a.todoId, child.todoId, data.categories)
        list.moveTodoBlock(a.todoId, other.todoId, data.categories)
        list.moveTodoBlock(a.todoId, done.todoId, data.categories)
        list.put("hideCompleted", true)
        list.moveTodoBlock(a.todoId, b.todoId, data.categories)
        assertEquals(initial, order())
    }

    @Test fun pasteIsAtomicNormalizesIndentAndPreservesFieldsAndSourceOrder() {
        val target = data.createTodoList("別", at)
        target.addTodo("先", at)
        item("A")
        val child = item("子", 1).put("unknown", "ok")
        val grandchild = item("孫", 2, done = true)
        val selected = setOf(grandchild.todoId, child.todoId)
        assertThrows(IllegalArgumentException::class.java) { data.pasteTodos(listId, "gone", selected) }
        assertEquals(3, list.todos.size)
        data.pasteTodos(listId, target.todoId, selected)
        assertEquals(listOf("A:0"), order())
        assertEquals(listOf("先:0", "子:0", "孫:1"), order(target))
        assertEquals("ok", target.todos[1].getString("unknown"))
        assertTrue(target.todos.last().done)
        data.pasteTodos(target.todoId, target.todoId, setOf(target.todos.first().todoId))
        assertEquals(listOf("子:0", "孫:1", "先:0"), order(target))
    }

    @Test fun invalidPayloadDoesNotOfferDestructiveEditing() {
        val row = item("A")
        assertTrue(data.validTodoData())
        list.arr("items").put(row.copyJson())
        assertFalse(data.validTodoData())
        list.put("items", JSONArray().put("bad"))
        assertFalse(data.validTodoData())
    }
}
