package io.github.poteto317.dailyroutine.todo

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.Caption
import org.json.JSONObject

@Composable
internal fun DetailEditor(
    s: Session, list: JSONObject, type: DetailDialog, target: String?, selected: Set<String>, collapsed: Set<String>,
    writer: TodoWriter, close: () -> Unit,
) {
    val original = remember(type, target) { list }
    val item = remember(original, target) { original.todos.find { it.todoId == target } }
    if (target != null && item == null) {
        LaunchedEffect(target) { s.message(changedTodo); close() }
        return
    }
    val id = list.todoId
    if (type == DetailDialog.SWITCH || type == DetailDialog.PASTE) {
        DestinationEditor(s, original, selected, type == DetailDialog.PASTE, writer, close)
        return
    }
    val title = when (type) {
        DetailDialog.RENAME -> "リスト名を編集"
        DetailDialog.EDIT -> "Todoを編集"
        DetailDialog.INSERT -> "下に追加"
        DetailDialog.DELETE -> "Todoを削除"
        DetailDialog.BULK -> "一括背景色変更"
    }
    val deleting = type == DetailDialog.DELETE
    val adding = type == DetailDialog.INSERT
    val bulk = type == DetailDialog.BULK
    val action = when {
        deleting -> "削除する"
        adding -> "追加"
        else -> "保存"
    }
    var input by rememberSaveable {
        mutableStateOf(if (adding) "" else item?.todoTitle ?: original.todoTitle)
    }
    var color by rememberSaveable {
        val colors = original.todos.map { it.opt("bgColor") as? String }.distinct()
        mutableStateOf(when {
            !bulk -> item?.opt("bgColor") as? String
            colors.size > 1 -> "mixed"
            colors.isEmpty() -> original.opt("defaultItemBgColor") as? String
            else -> colors.single()
        })
    }
    val categories = remember(s.data) { s.data.categories }
    var category by rememberSaveable { mutableStateOf(item?.opt("categoryId") as? String) }
    val field = if (type == DetailDialog.RENAME) "リスト名" else "Todo名"
    val ready = deleting || (if (bulk) color != "mixed" else input.isNotBlank())
    fun submit() {
        val name = input.trim()
        val tone = color
        val group = category
        if (!ready) {
            if (!adding && !bulk) close()
            return
        }
        writer.edit(s, id, onSaved = close) { at ->
            val current = todoList(id)
            require(sameJson(current, original)) { changedTodo }
            when (type) {
                DetailDialog.DELETE -> current.removeTodo(requireNotNull(target))
                DetailDialog.RENAME -> current.setTodoTitle(name)
                DetailDialog.INSERT -> current.addTodo(name, at, target, collapsed)
                DetailDialog.BULK -> current.setAllTodoColors(tone)
                DetailDialog.EDIT -> {
                    val row = current.todo(requireNotNull(target))
                    require(group == null || group == row.opt("categoryId") || group in this.categories) { changedTodo }
                    row.setTodoTitle(name)
                    row.setOptional("bgColor", tone)
                    row.setOptional("categoryId", group)
                }
            }
        }
    }
    TodoDialog(title, action, writer, close, ::submit, ready = ready, danger = deleting) {
        when {
            deleting -> {
                Text("「${item?.todoTitle}」を削除しますか？")
                Caption("選んだTodoだけを削除します。子Todoは残ります。")
            }
            bulk -> {
                Caption("完了済みを含むすべてのTodoと、今後追加するTodoの色を変更します。カテゴリの色が優先されます。")
                ColorChoices(color, !writer.saving) { color = it }
            }
            else -> {
                if (adding) Caption("「${item?.todoTitle}」の下に、同じカテゴリで追加します。")
                TodoInput(field, input, writer.saving, { input = it }, submit = ::submit)
                if (type == DetailDialog.EDIT) {
                    ColorChoices(color, !writer.saving) { color = it }
                    Text("カテゴリ", style = MaterialTheme.typography.labelLarge)
                    if (categories[category]?.opt("color") is String) Caption("カテゴリの色が優先されます。")
                    Column(Modifier.selectableGroup()) {
                        Choice("未分類", category !in categories, !writer.saving) { category = null }
                        categories.values.forEach { entry ->
                            Choice(entry.optString("name"), category == entry.todoId, !writer.saving,
                                entry.opt("color") as? String) { category = entry.todoId }
                        }
                    }
                    if (categories.isEmpty()) Caption("「リストの操作」のカテゴリ管理から作成できます。")
                }
            }
        }
    }
}

@Composable
private fun DestinationEditor(
    s: Session, source: JSONObject, selected: Set<String>, paste: Boolean, writer: TodoWriter, close: () -> Unit,
) {
    val destinations = remember(s.data) { s.data.orderedTodoLists() }
    var destination by rememberSaveable { mutableStateOf(source.todoId) }
    val current = destinations.find { it.todoId == destination }
    fun submit() {
        val to = destination
        if (paste) {
            writer.edit(s, source.todoId, to, onSaved = {
                close()
                s.message("「${current?.todoTitle}」に${selected.size}件を移動しました。")
            }) {
                require(sameJson(todoList(source.todoId), source)) { changedTodo }
                pasteTodos(source.todoId, to, selected)
            }
        } else {
            close()
            if (to != source.todoId) s.navigate("todo-list-$to")
        }
    }
    TodoDialog(
        if (paste) "貼り付け先を選択" else "リストを切り替え", if (paste) "ペースト" else "開く",
        writer, close, ::submit, ready = current != null && (!paste || selected.isNotEmpty()),
    ) {
        if (paste) Caption("選んだ${selected.size}件をリストの末尾に移動します。キャンセルすると元の場所に残ります。")
        Column(Modifier.selectableGroup()) {
            destinations.forEach { list ->
                Choice(list.todoTitle, list.todoId == destination, !writer.saving) { destination = list.todoId }
            }
        }
    }
}

@Composable
private fun Choice(label: String, selected: Boolean, enabled: Boolean, color: String? = null, choose: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp)
            .selectable(selected, enabled = enabled, role = Role.RadioButton, onClick = choose)
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        RadioButton(selected, onClick = null, enabled = enabled)
        if (color != null) ColorMark(color)
        Text(label, modifier = Modifier.weight(1f))
    }
}
