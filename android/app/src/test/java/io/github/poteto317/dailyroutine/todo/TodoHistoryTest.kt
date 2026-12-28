package io.github.poteto317.dailyroutine.todo

import io.github.poteto317.dailyroutine.core.copyJson
import org.junit.Assert.*
import org.junit.Test

class TodoHistoryTest {
    private val session = TodoSession()
    private val id = session.newList("予定")
    private val writer = TodoWriter()

    private fun add(text: String) {
        writer.edit(session, id) { now -> todoList(id).addTodo(text, now) }
    }

    @Test fun onlySuccessfulWritesRecordHistoryAndEditsDiscardRedo() {
        session.fail = true
        add("失敗")
        assertFalse(writer.canUndo)
        session.fail = false
        add("A")
        assertTrue(writer.canUndo)
        assertEquals("2026-12-27T16:01:00.000Z", session.data.todoList(id).getString("updatedAt"))
        session.fail = true
        writer.undo(session)
        assertTrue(writer.canUndo)
        assertFalse(writer.canRedo)
        session.fail = false
        writer.undo(session)
        assertTrue(writer.canRedo)
        assertTrue(session.data.todoList(id).todos.isEmpty())
        add("B")
        assertFalse(writer.canRedo)
        assertEquals("B", session.data.todoList(id).todos.single().todoTitle)
    }

    @Test fun undoPreservesUnrelatedListsAndRejectsAChangedTarget() {
        val other = session.newList("別")
        add("A")
        session.data = session.data.copyJson().apply { todoList(other).setTodoTitle("別の変更") }
        writer.undo(session)
        assertEquals("別の変更", session.data.todoList(other).todoTitle)
        writer.redo(session)
        session.data = session.data.copyJson().apply { todoList(id).setTodoTitle("同期分") }
        writer.undo(session)
        assertEquals("同期分", session.data.todoList(id).todoTitle)
        assertEquals(1, session.data.todoList(id).todos.size)
        assertTrue(writer.error.isNotEmpty())
    }

    @Test fun atMostFiftyChangesCanBeUndone() {
        repeat(52) { add(it.toString()) }
        repeat(51) { writer.undo(session) }
        assertEquals(2, session.data.todoList(id).todos.size)
        assertFalse(writer.canUndo)
    }

    @Test fun repeatedTapsDoNotReplacePendingWriteOrClearInputEarly() {
        session.hold = true
        var closed = false
        writer.edit(session, id, onSaved = { closed = true }) { now -> todoList(id).addTodo("最初", now) }
        assertTrue(writer.saving)
        assertFalse(closed)
        assertFalse(writer.canUndo)
        add("二重")
        requireNotNull(session.finish).invoke()
        assertFalse(writer.saving)
        assertTrue(closed)
        assertTrue(writer.canUndo)
        assertEquals("最初", session.data.todoList(id).todos.single().todoTitle)
    }
}
