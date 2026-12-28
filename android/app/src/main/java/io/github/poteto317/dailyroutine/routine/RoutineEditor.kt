package io.github.poteto317.dailyroutine.routine

import android.app.TimePickerDialog
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*

private val draftSaver = listSaver<RoutineDraft, String>(
    save = { listOf(it.title, it.days.joinToString(""), it.category, it.startTime, it.duration, it.description,
        it.notification, it.goal) },
    restore = { RoutineDraft(it[0], it[1].map(Char::digitToInt).toSet(), it[2], it[3], it[4], it[5], it[6], it[7]) },
)

@Composable
internal fun RoutineEditor(
    s: Session, rows: List<RoutineRow>, day: Int, group: List<RoutineRow>, initialCategory: String, close: () -> Unit,
) {
    val current = group.firstOrNull()
    var whole by rememberSaveable { mutableStateOf(false) }
    val targets = if (whole) group else group.take(1)
    val otherRows = remember(rows, targets) {
        val excluded = targets.map { it.id }.toSet()
        rows.filterNot { it.id in excluded }
    }
    var draft by rememberSaveable(stateSaver = draftSaver) {
        mutableStateOf(current?.draft() ?: initialDraft(s.data.obj("settings"), rows, day).let {
            if (initialCategory in categories) it.copy(category = initialCategory) else it
        })
    }
    val validation = routineProblem(otherRows, draft, current?.group)
    val submit = rememberSubmission()
    val today = s.today
    EditorDialog(
        title = if (current == null) "新しいルーティン" else "ルーティンを編集",
        action = if (current == null) "追加" else "更新",
        enabled = validation == null, submission = submit, close = close,
        onSubmit = {
            val form = draft
            submit.submit(s, close) { saveRoutine(this, today, form, targets) }
        },
    ) {
        if (group.size > 1) {
            Panel("編集する範囲") {
                Actions {
                    Option("この曜日だけ", !whole) {
                        if (whole) draft = draft.copy(days = setOf(group.first().day))
                        whole = false
                    }
                    Option("グループ全体", whole) {
                        if (!whole) draft = draft.copy(days = group.map { it.day }.toSet())
                        whole = true
                    }
                }
                val days = dayLabels(group.map { it.day })
                Caption(if (whole) "$days の内容を統一します。選択から外した曜日の予定は削除されます。"
                    else "同じグループの $days で、週間目標のみ共有します。")
            }
        }
        Panel {
            Field("タイトル", draft.title, { draft = draft.copy(title = it) })
            Text("カテゴリ", fontWeight = FontWeight.SemiBold)
            Actions {
                for ((id, label) in categories) {
                    Option(label, selected = draft.category == id, dot = categoryColor(id)) {
                        draft = draft.copy(category = id)
                    }
                }
            }
        }
        Panel("曜日・祝日") {
            val otherDays = if (whole) emptySet() else group.drop(1).map { it.day }.toSet()
            DayChoices(draft.days, { draft = draft.copy(days = it) }, (0..7).toSet() - otherDays)
            when {
                draft.days.isEmpty() -> Text("曜日・祝日を1つ以上選択してください。", color = MaterialTheme.colorScheme.error)
                otherDays.isNotEmpty() -> Caption("登録済みの ${dayLabels(otherDays)} は「グループ全体」で編集できます。")
                else -> Caption("複数選択すると曜日ごとに予定を作成します。祝日は「祝日」の予定だけを表示します。")
            }
        }
        ScheduleFields(draft, otherRows) { draft = it }
        Panel("詳細設定") {
            Field("説明（任意）", draft.description, { draft = draft.copy(description = it) }, multiline = true)
            Field("週間目標（回）", draft.goal, { draft = draft.copy(goal = it) }, numeric = true)
            Caption("週に1〜7回。空欄なら目標なし。目標の回数を変更すると、達成の集計を新たに開始します。")
            Field("開始から通知まで（分）", draft.notification, { draft = draft.copy(notification = it) }, numeric = true)
            Caption("開始時刻から指定した分数が過ぎると通知します。0または空欄なら通知しません。")
        }
        if (validation != null && (draft.title.isNotEmpty() || current != null)) {
            Text(validation, color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun ScheduleFields(draft: RoutineDraft, otherRows: List<RoutineRow>, update: (RoutineDraft) -> Unit) {
    var picking by rememberSaveable { mutableStateOf(false) }
    val start = minuteOf(draft.startTime)
    val duration = draft.duration.toIntOrNull()?.takeIf { it in 1..1440 }
    val overlapping = conflicts(otherRows, draft)
    val available = duration?.let { nextSlot(otherRows, draft.days, start ?: 540, it) }
    Panel("時間") {
        OutlinedButton(
            onClick = { picking = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
            shape = MaterialTheme.shapes.small,
        ) {
            Text("開始時間")
            Spacer(Modifier.weight(1f))
            Text(draft.startTime.ifBlank { "時刻を選ぶ" }, style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold)
        }
        Field("所要時間（分）", draft.duration, { update(draft.copy(duration = it)) }, numeric = true)
        if (start != null && duration != null) {
            val end = start + duration
            Caption("終了予定  " + (if (end >= 1440) "翌日 " else "") + timeOf(end % 1440))
        }
        if (overlapping.isNotEmpty()) {
            val color = MaterialTheme.colorScheme.error
            Text("次の予定と時間が重なっています", color = color, fontWeight = FontWeight.SemiBold)
            overlapping.forEach { row ->
                Text("${dayName(row.day)}  ${row.startTime}  ${row.title}（${row.duration}分）", color = color)
            }
            val alternative = available ?: duration?.let { nextSlot(otherRows, draft.days, 0, it) }
            if (alternative == null) Caption("選んだ曜日に共通する空き時間がありません。")
            else Secondary("空いている $alternative に変更") { update(draft.copy(startTime = alternative)) }
        }
    }
    if (picking) {
        val context = LocalContext.current
        val latestUpdate by rememberUpdatedState(update)
        val latestDraft by rememberUpdatedState(draft)
        DisposableEffect(context) {
            val time = start ?: 540
            val picker = TimePickerDialog(context, { _, hour, minute ->
                latestUpdate(latestDraft.copy(startTime = timeOf(hour * 60 + minute)))
            }, time / 60, time % 60, true)
            picker.setOnDismissListener { picking = false }
            picker.show()
            onDispose {
                picker.setOnDismissListener(null)
                picker.dismiss()
            }
        }
    }
}
