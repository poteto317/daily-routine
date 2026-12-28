package io.github.poteto317.dailyroutine.todo

import androidx.activity.compose.BackHandler
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*

@Composable
fun TodoScreen(s: Session, listId: String?) {
    key(s.uid, listId) {
        var categories by rememberSaveable { mutableStateOf(false) }
        val valid = remember(s.data) { s.data.validTodoData() }
        val list = remember(s.data, listId) { s.data.objects("todoLists").find { it.todoId == listId } }
        val writer = rememberTodoWriter()
        val pages = rememberSaveableStateHolder()
        BackHandler(categories) { categories = false }
        when {
            !valid -> Page {
                Panel("Todoを読み込めません") {
                    Caption("形式または識別子を確認できないため、編集を停止しています。設定からバックアップを確認してください。")
                    Secondary("設定を開く") { s.navigate("settings") }
                }
            }
            categories -> pages.SaveableStateProvider("categories") {
                TodoManagement(s, true) { categories = false }
            }
            listId == null -> pages.SaveableStateProvider("management") {
                TodoManagement(s, false) { categories = true }
            }
            list == null -> Page {
                Panel("リストが見つかりません") {
                    Caption("ほかのリストを選ぶか、新しいリストを作成してください。")
                    Action("リスト管理を開く") { s.navigate("todo-list-management") }
                }
            }
            else -> pages.SaveableStateProvider("detail") {
                TodoDetail(s, list, writer) { categories = true }
            }
        }
    }
}

@Composable
internal fun InterruptedTodo(writer: TodoWriter, dismiss: () -> Unit) {
    fun acknowledge() {
        dismiss()
        writer.acknowledge()
    }
    AlertDialog(
        onDismissRequest = ::acknowledge,
        title = { Text("保存結果を確認してください") },
        text = { Text("保存中に画面が切り替わりました。もう一度登録する前に、一覧で保存結果を確認してください。") },
        confirmButton = { Action("一覧に戻る", onClick = ::acknowledge) },
    )
}
