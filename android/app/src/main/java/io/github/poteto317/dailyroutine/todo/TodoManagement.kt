package io.github.poteto317.dailyroutine.todo

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

@Composable
internal fun TodoManagement(s: Session, categories: Boolean, switchPage: () -> Unit) {
    key(categories) {
        val rows = remember(s.data) {
            if (categories) s.data.objects("todoCategories") else s.data.orderedTodoLists()
        }
        val writer = rememberTodoWriter()
        var editor by rememberSaveable { mutableStateOf<String?>(null) }
        var deleting by rememberSaveable { mutableStateOf(false) }
        fun show(target: String, remove: Boolean = false) {
            writer.clearError()
            deleting = remove
            editor = target
        }
        fun name(row: JSONObject) = if (categories) row.optString("name") else row.todoTitle
        ReorderList(
            values = rows, key = { it.todoId }, label = ::name,
            onMove = { from, to ->
                val source = rows[from].todoId
                val target = rows[to].todoId
                writer.save(s) {
                    if (categories) moveTodoCategory(source, target) else moveTodoList(source, target)
                }
            },
            header = {
                val kind = if (categories) "カテゴリ" else "リスト"
                Panel(if (categories) "カテゴリ管理" else "") {
                    Actions {
                        Action("${kind}を追加", !writer.saving) { show("") }
                        Secondary(if (categories) "戻る" else "カテゴリ管理", !writer.saving, switchPage)
                    }
                    when {
                        categories -> Caption("すべてのリストで使えます。カテゴリの順番と色がTodoに反映されます。")
                        !s.data.obj("settings").obj("visibleFeatures").optBoolean("todoLists", true) ->
                            Caption("設定でTodoリスト全体が非表示です。リスト名をタップすると開けます。")
                        rows.isNotEmpty() -> Caption("リスト名をタップして開きます。表示と並び順はメニューにも反映されます。")
                    }
                    if (rows.isEmpty()) Text(if (categories) "カテゴリはまだありません" else "Todoリストはまだありません")
                    if (rows.size > 1) Caption("左のハンドルをドラッグ、またはタップして並べ替え")
                }
            },
        ) { row, handle ->
            val label = name(row)
            Surface(
                shape = MaterialTheme.shapes.large,
                color = if (categories) todoFill(row.opt("color") as? String) else MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            ) {
                Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    handle()
                    if (categories) ColorMark(row.opt("color") as? String, Modifier.padding(end = 10.dp))
                    Column(
                        modifier = Modifier.weight(1f).heightIn(min = 48.dp).clickable(
                            enabled = !writer.saving,
                            onClickLabel = if (categories) "カテゴリを編集" else "リストを開く",
                        ) {
                            if (categories) show(row.todoId) else s.navigate("todo-list-${row.todoId}")
                        }.padding(vertical = 8.dp, horizontal = 4.dp),
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Text(label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                        if (!categories) {
                            val progress = row.todoProgress()
                            val visibility = if (row.optBoolean("isHidden")) "非表示" else "表示"
                            Caption("$visibility　${progress.completed}/${progress.total} 完了")
                        }
                    }
                    if (!categories) {
                        Switch(
                            checked = !row.optBoolean("isHidden"), enabled = !writer.saving,
                            onCheckedChange = { visible ->
                                writer.save(s) { todoList(row.todoId).put("isHidden", !visible) }
                            },
                            modifier = Modifier.heightIn(min = 48.dp).semantics {
                                contentDescription = "「$label」をメニューに表示"
                            },
                        )
                    }
                    TodoMenu("「$label」の操作", listOf(
                        TodoOption("編集") { show(row.todoId) },
                        TodoOption("削除", danger = true) { show(row.todoId, true) },
                    ), !writer.saving)
                }
            }
        }
        if (writer.interrupted != PendingTodo.NONE) {
            InterruptedTodo(writer) { editor = null }
        } else editor?.let { id ->
            val original = remember(id) { rows.find { it.todoId == id } }
            if (id.isNotEmpty() && original == null) {
                LaunchedEffect(id) { s.message(changedTodo); editor = null }
            } else {
                ManageDialog(s, writer, categories, original, deleting) { editor = null }
            }
        }
    }
}

@Composable
private fun ManageDialog(
    s: Session, writer: TodoWriter, category: Boolean, original: JSONObject?, deleting: Boolean, close: () -> Unit,
) {
    val kind = if (category) "カテゴリ" else "リスト"
    val field = if (category) "name" else "title"
    val label = original?.optString(field).orEmpty()
    var input by rememberSaveable { mutableStateOf(label) }
    var color by rememberSaveable { mutableStateOf(original?.opt("color") as? String) }
    val title = when {
        deleting -> "${kind}を削除"
        original == null -> "新しい${kind}を作成"
        else -> "${kind}を編集"
    }
    val action = when {
        deleting -> "削除する"
        original == null -> "作成"
        else -> "保存"
    }
    fun submit() {
        val name = input.trim()
        val tone = color
        if (!deleting && name.isEmpty()) {
            if (original != null) close()
            return
        }
        writer.save(s, close) { at ->
            if (original == null) {
                if (category) createTodoCategory(name, tone, at) else createTodoList(name, at)
            } else {
                val id = original.todoId
                val row = if (category) requireNotNull(categories[id]) { changedTodo } else todoList(id)
                require(sameJson(row, original)) { changedTodo }
                when {
                    deleting && category -> removeTodoCategory(id)
                    deleting -> removeTodoList(id)
                    category -> row.editTodoCategory(name, tone)
                    name != label -> {
                        row.setTodoTitle(name)
                        row.put("updatedAt", at)
                    }
                }
            }
        }
    }
    TodoDialog(title, action, writer, close, ::submit, ready = deleting || input.isNotBlank(), danger = deleting) {
        if (deleting) {
            Text("「$label」を削除しますか？")
            Caption(if (category) "このカテゴリのTodoは未分類になります。元に戻せません。"
                else "リスト内のTodoもすべて（${original?.todos?.size}件）削除します。元に戻せません。")
        } else {
            TodoInput("${kind}名", input, writer.saving, { input = it }, submit = ::submit)
            if (category) ColorChoices(color, !writer.saving) { color = it }
        }
    }
}
