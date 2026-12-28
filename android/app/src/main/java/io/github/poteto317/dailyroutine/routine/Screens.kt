package io.github.poteto317.dailyroutine.routine

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.Actions
import io.github.poteto317.dailyroutine.ui.Caption
import io.github.poteto317.dailyroutine.ui.Panel
import io.github.poteto317.dailyroutine.ui.ReorderList
import io.github.poteto317.dailyroutine.ui.Secondary

@Composable
fun HomeScreen(s: Session) {
    key(s.uid) { HomeContent(s) }
}

@Composable
private fun HomeContent(s: Session) {
    val today = s.today
    val todayDay = routineDay(today)
    val now = s.now.hour * 60 + s.now.minute
    val data = s.data
    val settings = data.obj("settings")
    val editing = s.local.optBoolean("isEditMode", true)
    val category = s.local.string("filterCategory").takeIf { it in categories } ?: "all"
    var pinned by rememberSaveable { mutableStateOf<Int?>(null) }
    val day = pinned ?: todayDay
    val rows = remember(data, today) { schedule(data, today) }
    val valid = remember(data) { validSchedule(data) }
    val progress = remember(data, today, rows) { dayProgress(data, today, rows) }
    val visible = remember(rows, day, category, progress.completed) {
        displayRows(rows, day, category, progress.completed).distinctBy { it.id }
    }
    var editingRows by rememberSaveable { mutableStateOf<ReviewedTarget?>(null) }
    var deletingRows by rememberSaveable { mutableStateOf<ReviewedTarget?>(null) }
    val add = { editingRows = ReviewedTarget.New }
    val changeMode: (Boolean) -> Unit = { value -> s.editLocal { put("isEditMode", value) } }
    val selectCategory: (String) -> Unit = { value -> s.editLocal { put("filterCategory", value) } }

    ReorderList(
        values = if (valid) visible else emptyList(), key = { it.id }, label = { it.title },
        onMove = { from, to ->
            s.save(
                change = { reorderRoutines(this, today, visible, from, to) },
                onSaved = { s.message("予定の順番と開始時間を更新しました。") },
                onFailed = s::message,
            )
        },
        header = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                ProgressCard(today, progress)
                val train = settings.obj("trainDelay")
                val lines = train.objects("monitoredLines")
                if (train.optBoolean("enabled") && lines.isNotEmpty()) {
                    TextButton(onClick = { s.navigate("train") }) {
                        Text("登録路線 ${lines.size}件  ・  遅延情報は未接続です")
                    }
                }
                if (!valid) {
                    Panel("読み込めない予定があります") {
                        Caption("曜日や識別子を確認できない予定があるため、変更を停止しています。設定からバックアップを確認してください。")
                        Secondary("設定を開く") { s.navigate("settings") }
                    }
                }
                DayStrip(today, day) { selected -> pinned = selected.takeIf { it != todayDay } }
                CategoryStrip(category, selectCategory)
                if (valid) ModeBar(day, today, editing, changeMode, add)
                if (!valid && visible.isNotEmpty()) {
                    Panel("確認できた予定") { TemplatePreview(visible.map { it.json }) }
                }
                if (valid && visible.isEmpty()) {
                    RoutineEmpty(
                        first = rows.isEmpty(), filtered = rows.any { it.day == day }, day = day,
                        editing = editing, add = add, clearFilter = { selectCategory("all") },
                        enableEdit = { changeMode(true) },
                    )
                }
            }
        },
    ) { row, handle ->
        fun groupSnapshot() = ReviewedTarget.routine(row, rows)
        RoutineCard(
            row = row, editing = editing, completed = row.id in progress.completed,
            overdue = row.day == todayDay && now > (minuteOf(row.startTime) ?: 1440),
            swipe = settings.optString("swipeAction", "delete"),
            onToggle = { s.edit { toggleRoutine(this, today, row.id) } },
            onEdit = { editingRows = groupSnapshot() }, onDelete = { deletingRows = groupSnapshot() },
            handle = handle,
        )
    }
    editingRows?.WithGroup(rows, { editingRows = null }) { group ->
        RoutineEditor(s, rows, day, group, category) { editingRows = null }
    }
    deletingRows?.WithGroup(rows, { deletingRows = null }) { group ->
        DeleteRoutineDialog(s, group) { deletingRows = null }
    }
}

@Composable
private fun DeleteRoutineDialog(s: Session, group: List<RoutineRow>, close: () -> Unit) {
    var whole by rememberSaveable { mutableStateOf(false) }
    val targets = if (whole) group else group.take(1)
    val submit = rememberSubmission()
    val today = s.today
    AlertDialog(
        onDismissRequest = { if (!submit.saving) close() },
        title = { Text("ルーティンを削除") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("「${group.first().title}」を削除しますか？")
                if (group.size > 1) {
                    Actions {
                        Option("この曜日だけ", !whole) { whole = false }
                        Option("グループ全体", whole) { whole = true }
                    }
                }
                Text(targets.joinToString("\n") { "${dayName(it.day)}  ${it.startTime}  ${it.title}" })
                Caption("過去の履歴は残ります。")
                submit.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(
                onClick = { submit.submit(s, close) { deleteRoutines(this, today, targets) } },
                enabled = submit.canSubmit, colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.error, contentColor = MaterialTheme.colorScheme.onError,
                ),
            ) { Text("${targets.size}件を削除") }
        },
        dismissButton = { TextButton(onClick = close, enabled = !submit.saving) { Text("キャンセル") } },
    )
}

@Composable
fun PresetScreen(s: Session) {
    key(s.uid) { PresetContent(s) }
}
