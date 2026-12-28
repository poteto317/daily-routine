package io.github.poteto317.dailyroutine.todo

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.*
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

internal enum class DetailDialog { RENAME, EDIT, INSERT, DELETE, BULK, PASTE, SWITCH }

private fun List<String>.toggled(id: String) = if (id in this) this - id else this + id

@Composable
internal fun TodoDetail(s: Session, list: JSONObject, writer: TodoWriter, manageCategories: () -> Unit) {
    val id = list.todoId
    var hierarchy by rememberSaveable { mutableStateOf(false) }
    var collapsed by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var selected by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var dialog by rememberSaveable { mutableStateOf<DetailDialog?>(null) }
    var target by rememberSaveable { mutableStateOf<String?>(null) }
    var input by rememberSaveable { mutableStateOf("") }
    var focused by remember { mutableStateOf(false) }

    if (writer.interrupted != PendingTodo.NONE) {
        InterruptedTodo(writer) {
            if (writer.interrupted == PendingTodo.INPUT) input = ""
            dialog = null
        }
        return
    }

    val categories = remember(s.data) { s.data.categories }
    val blocks = remember(list, categories, collapsed) { list.todoBlocks(categories, collapsed.toSet()) }
    val ranges = remember(blocks) { blocks.sectionRanges() }
    val selection = remember(blocks, selected) {
        val visible = blocks.flatMap { it.rows }.mapTo(mutableSetOf()) { it.item.todoId }
        selected.intersect(visible)
    }
    val selecting = selection.isNotEmpty()
    val progress = remember(list) { list.todoProgress() }
    val filtered = list.optBoolean("hideCompleted") && progress.completed > 0

    fun show(type: DetailDialog, item: String? = null) {
        writer.clearError()
        target = item
        dialog = type
    }
    fun clearSelection() { selected = emptyList() }
    fun closeDialog() {
        if (dialog == DetailDialog.PASTE) clearSelection()
        dialog = null
    }
    fun move(from: Int, to: Int) {
        val source = blocks[from]
        val destination = blocks[to]
        if (source.section != destination.section) {
            s.message("完了状態とカテゴリが同じTodoの間で並べ替えてください。")
            return
        }
        writer.edit(s, id) {
            todoList(id).moveTodoBlock(source.root.todoId, destination.root.todoId, this.categories)
        }
    }
    BackHandler(selecting) { clearSelection() }
    if (hierarchy) {
        HierarchyEditor(s, list, writer) { hierarchy = false }
        return
    }
    val focus = LocalFocusManager.current
    fun add() {
        val text = input.trim()
        if (text.isEmpty()) return
        writer.edit(s, id, inlineInput = true, onSaved = {
            input = ""
            if (focused) focus.clearFocus()
        }) { at -> todoList(id).addTodo(text, at) }
    }
    Column(
        modifier = Modifier.fillMaxSize().onPreviewKeyEvent { event ->
            when {
                focused || selecting || event.type != KeyEventType.KeyDown || event.isAltPressed ||
                    !(event.isCtrlPressed || event.isMetaPressed) -> false
                event.key == Key.Z && !event.isShiftPressed -> { writer.undo(s); true }
                event.key == Key.Y || event.key == Key.Z -> { writer.redo(s); true }
                else -> false
            }
        },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.weight(1f)) {
            ReorderList(
                values = blocks, key = { it.root.todoId }, label = { it.root.todoTitle }, onMove = ::move,
                moveRange = { ranges.getValue(it.section) },
                header = {
                    DetailHeader(
                        s, list, writer, progress, selecting, { show(it) },
                        editHierarchy = { hierarchy = true }, manageCategories = manageCategories,
                    )
                    if (blocks.isEmpty()) {
                        Box(Modifier.fillMaxWidth().padding(vertical = 32.dp), contentAlignment = Alignment.Center) {
                            Caption(if (progress.total == 0) "まだTodoがありません" else "完了済みのみです")
                        }
                    }
                },
            ) { block, handle ->
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    block.rows.forEachIndexed { index, row ->
                        key(row.item.todoId) {
                            val itemId = row.item.todoId
                            val movable = !filtered && !selecting && index == 0
                            TodoCard(
                                row, categories, writer.saving, itemId in collapsed, selecting, itemId in selection,
                                handle = { if (movable) handle() },
                                collapse = { collapsed = collapsed.toggled(itemId) },
                                select = { selected = selection.toList().toggled(itemId) },
                                toggle = { writer.edit(s, id) { todoList(id).todo(itemId).toggleTodo() } },
                                show = { show(it, itemId) },
                            )
                        }
                    }
                }
            }
        }
        Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 4.dp) {
            Row(
                Modifier.widthIn(max = 680.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (selecting) {
                    Text("${selection.size}件選択中", Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                    TextButton(onClick = ::clearSelection) { Text("選択解除") }
                    Action("切り取り", !writer.saving) { show(DetailDialog.PASTE) }
                } else {
                    TodoInput(
                        "Todoを追加", input, writer.saving, { input = it },
                        modifier = Modifier.weight(1f).onFocusChanged { focused = it.isFocused },
                        autoFocus = false, submit = ::add,
                    )
                    Action("追加", input.isNotBlank() && !writer.saving, ::add)
                }
            }
        }
    }
    dialog?.let { type ->
        DetailEditor(s, list, type, target, selection, collapsed.toSet(), writer, ::closeDialog)
    }
}
