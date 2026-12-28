package io.github.poteto317.dailyroutine.todo

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.Caption
import io.github.poteto317.dailyroutine.ui.Panel
import org.json.JSONObject

@Composable
internal fun DetailHeader(
    s: Session, list: JSONObject, writer: TodoWriter, progress: TodoProgress, selecting: Boolean,
    show: (DetailDialog) -> Unit, editHierarchy: () -> Unit, manageCategories: () -> Unit,
) {
    val id = list.todoId
    val enabled = !writer.saving && !selecting
    val first = list.optString("addItemPosition") == "first"
    val hide = list.optBoolean("hideCompleted")
    val colors = MaterialTheme.colorScheme
    Panel {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(
                modifier = Modifier.weight(1f).heightIn(min = 48.dp).clickable(
                    enabled = enabled, onClickLabel = "リストを切り替え",
                ) { show(DetailDialog.SWITCH) },
                verticalArrangement = Arrangement.Center,
            ) {
                Text(list.todoTitle, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
                    modifier = Modifier.semantics { heading() })
                if (progress.total > 0) Caption("${progress.completed}/${progress.total} 完了")
            }
            TodoIconButton("元に戻す", TodoIcon.UNDO, enabled && writer.canUndo) { writer.undo(s) }
            TodoIconButton("やり直す", TodoIcon.REDO, enabled && writer.canRedo) { writer.redo(s) }
            TodoMenu("リストの操作", listOf(
                TodoOption("リスト名を編集") { show(DetailDialog.RENAME) },
                TodoOption("階層を編集", progress.total > 0, action = editHierarchy),
                TodoOption("一括背景色変更") { show(DetailDialog.BULK) },
                TodoOption("カテゴリ管理", action = manageCategories),
                TodoOption("リストを切り替え") { show(DetailDialog.SWITCH) },
                TodoOption("リスト管理") { s.navigate("todo-list-management") },
            ), enabled)
        }
        if (progress.total > 0) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                LinearProgressIndicator(
                    progress = { progress.fraction }, modifier = Modifier.weight(1f).height(7.dp),
                    color = colors.secondary, trackColor = colors.secondaryContainer,
                )
                Text("${progress.percent}%", color = colors.secondary, style = MaterialTheme.typography.labelLarge)
            }
        }
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(
                enabled = enabled,
                modifier = Modifier.semantics {
                    stateDescription = if (first) "現在は先頭に追加" else "現在は末尾に追加"
                    onClick(if (first) "末尾に切り替え" else "先頭に切り替え", null)
                },
                onClick = {
                    writer.edit(s, id) { todoList(id).put("addItemPosition", if (first) "last" else "first") }
                },
            ) { Text(if (first) "↑ 先頭に追加" else "↓ 末尾に追加") }
            if (progress.completed > 0) {
                TextButton(enabled = enabled, onClick = {
                    writer.edit(s, id) { todoList(id).put("hideCompleted", !hide) }
                }) { Text(if (hide) "完了済みを表示" else "完了済みを非表示") }
            }
        }
    }
}

@Composable
internal fun TodoCard(
    row: TodoRow, categories: Map<String, JSONObject>, saving: Boolean, collapsed: Boolean,
    selecting: Boolean, selected: Boolean, handle: @Composable () -> Unit,
    collapse: () -> Unit, select: () -> Unit, toggle: () -> Unit, show: (DetailDialog) -> Unit,
) {
    val item = row.item
    val label = item.todoTitle
    val colors = MaterialTheme.colorScheme
    val category = item.todoCategory(categories)
    val checked = if (selecting) selected else item.done
    val status = if (selecting) {
        if (selected) "選択中" else "未選択"
    } else {
        if (checked) "完了" else "未完了"
    }
    Surface(
        modifier = Modifier.fillMaxWidth().padding(start = (14 * item.depth).dp),
        shape = MaterialTheme.shapes.medium,
        color = if (selected) colors.primaryContainer else todoFill(item.todoDisplayColor(categories)),
        border = BorderStroke(1.dp, if (selected) colors.primary else colors.outlineVariant),
    ) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically) {
            handle()
            if (row.parent) {
                val action = if (collapsed) "展開" else "折りたたむ"
                TodoIconButton("「$label」の子Todoを$action", if (collapsed) TodoIcon.CLOSED else TodoIcon.OPEN,
                    enabled = !selecting, onClick = collapse)
            }
            Row(
                modifier = Modifier.weight(1f).heightIn(min = 48.dp)
                    .combinedClickable(
                        enabled = !saving, role = Role.Checkbox, onLongClickLabel = "複数選択",
                        onLongClick = select, onClick = if (selecting) select else toggle,
                    ).semantics {
                        toggleableState = ToggleableState(checked)
                        stateDescription = "$status、階層${item.depth}"
                    }.padding(vertical = 10.dp, horizontal = 8.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Checkbox(checked = checked, onCheckedChange = null)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        label, color = if (item.done) colors.onSurfaceVariant else colors.onSurface,
                        textDecoration = if (item.done) TextDecoration.LineThrough else null,
                        style = MaterialTheme.typography.bodyLarge,
                        fontWeight = if (row.parent) FontWeight.SemiBold else FontWeight.Normal,
                    )
                    if (category != null) {
                        Text(category.optString("name"), color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
            if (!selecting) {
                TodoMenu("「$label」の操作", listOf(
                    TodoOption("編集") { show(DetailDialog.EDIT) },
                    TodoOption("下に追加", row.canInsert) { show(DetailDialog.INSERT) },
                    TodoOption("複数選択", action = select),
                    TodoOption("削除", danger = true) { show(DetailDialog.DELETE) },
                ), !saving)
            }
        }
    }
}
