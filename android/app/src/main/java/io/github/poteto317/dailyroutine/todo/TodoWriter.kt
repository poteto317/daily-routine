package io.github.poteto317.dailyroutine.todo

import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import io.github.poteto317.dailyroutine.core.*
import org.json.JSONObject

private typealias ListSnapshots = Map<String, JSONObject>

private fun JSONObject.snapshot(ids: Set<String>): ListSnapshots =
    objects("todoLists").filter { it.todoId in ids }.associateBy { it.todoId }

private fun JSONObject.checkLists(expected: ListSnapshots) {
    require(expected.all { (id, list) -> sameJson(todoList(id), list) }) { changedTodo }
}

/** 公開済みの読み取り専用スナップショットのうち、変更したリストだけを参照する。 */
private data class TodoStep(val before: ListSnapshots, val after: ListSnapshots) {
    fun restore(data: JSONObject, undo: Boolean) {
        data.checkLists(if (undo) after else before)
        val replacement = if (undo) before else after
        val lists = data.getJSONArray("todoLists")
        for (i in 0 until lists.length()) {
            replacement[lists.getJSONObject(i).todoId]?.let { lists.put(i, it.copyJson()) }
        }
    }
}

// 保存中に画面が作り直されたときだけ、完了通知を受け取れない入力の再送を止める。
internal enum class PendingTodo { NONE, INPUT, OTHER }

private val writerSaver = Saver<TodoWriter, String>(
    save = { it.pending.name },
    restore = { TodoWriter(PendingTodo.valueOf(it)) },
)

@Composable
internal fun rememberTodoWriter() = rememberSaveable(saver = writerSaver) { TodoWriter() }

internal class TodoWriter(interrupted: PendingTodo = PendingTodo.NONE) {
    var interrupted by mutableStateOf(interrupted)
        private set
    var pending = interrupted
        private set

    fun acknowledge() {
        interrupted = PendingTodo.NONE
        pending = PendingTodo.NONE
    }

    var saving by mutableStateOf(false)
        private set
    var error by mutableStateOf("")
        private set
    private val past = mutableStateListOf<TodoStep>()
    private val future = mutableStateListOf<TodoStep>()
    val canUndo get() = past.isNotEmpty() && !saving
    val canRedo get() = future.isNotEmpty() && !saving

    fun clearError() { error = "" }

    fun save(
        s: Session, onSaved: () -> Unit = {}, inlineInput: Boolean = false, change: JSONObject.(String) -> Unit,
    ) {
        if (saving || interrupted != PendingTodo.NONE || !s.isCurrent()) return
        pending = if (inlineInput) PendingTodo.INPUT else PendingTodo.OTHER
        val at = todoTime(s.actionNow())
        saving = true
        clearError()
        s.save(
            change = {
                require(validTodoData()) { "Todoの形式を確認できないため、保存を中止しました。" }
                change(at)
            },
            onSaved = {
                pending = PendingTodo.NONE
                saving = false
                onSaved()
            },
            onFailed = { text ->
                pending = PendingTodo.NONE
                saving = false
                error = text
                s.message(text)
            },
        )
    }

    fun edit(
        s: Session,
        listId: String,
        destination: String = listId,
        onSaved: () -> Unit = {},
        inlineInput: Boolean = false,
        change: JSONObject.(String) -> Unit,
    ) {
        val ids = setOf(listId, destination)
        val before = s.data.snapshot(ids)
        var step: TodoStep? = null
        save(s, inlineInput = inlineInput, onSaved = {
            step?.let {
                if (past.size == 50) past.removeAt(0)
                past.add(it)
                future.clear()
            }
            onSaved()
        }) { at ->
            require(before.size == ids.size) { changedTodo }
            checkLists(before)
            change(at)
            val after = snapshot(ids)
            require(after.size == ids.size) { changedTodo }
            if (ids.any { !sameJson(before.getValue(it), after.getValue(it)) }) {
                after.values.forEach { it.put("updatedAt", at) }
                step = TodoStep(before, after)
            }
        }
    }

    fun undo(s: Session) = restore(s, true)
    fun redo(s: Session) = restore(s, false)

    private fun restore(s: Session, undo: Boolean) {
        val source = if (undo) past else future
        val target = if (undo) future else past
        val step = source.lastOrNull() ?: return
        save(s, onSaved = {
            source.removeAt(source.lastIndex)
            target.add(step)
        }) { step.restore(this, undo) }
    }
}
