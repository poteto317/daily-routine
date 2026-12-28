package io.github.poteto317.dailyroutine.routine

import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.text.font.FontWeight
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

@Composable
internal fun PresetEditor(s: Session, rows: List<RoutineRow>, preset: JSONObject?, close: () -> Unit) {
    var name by rememberSaveable { mutableStateOf(preset?.string("name").orEmpty()) }
    var description by rememberSaveable { mutableStateOf(preset?.string("description").orEmpty()) }
    var sourceDay by rememberSaveable { mutableStateOf<Int?>(null) }
    val options = remember(rows) { (0..7).associateWith { sourceRows(rows, it) } }
    val available = options.filterValues { it.isNotEmpty() }.keys
    val submit = rememberSubmission()
    val today = s.today
    val source = sourceDay?.let { options[it] }
    val preview = source?.map { it.json } ?: preset?.let(::templates).orEmpty()
    EditorDialog(
        title = if (preset == null) "新しいプリセット" else "プリセットを編集",
        action = if (preset == null) "プリセットを作成" else "保存",
        enabled = name.isNotBlank() && preview.isNotEmpty(), submission = submit, close = close,
        onSubmit = {
            val selectedDay = sourceDay
            val title = name
            val note = description
            submit.submit(s, {
                close()
                s.message(if (preset == null) "プリセットを作成しました。" else "プリセットを更新しました。")
            }) { savePreset(this, today, title, note, selectedDay, preset, source) }
        },
    ) {
        Panel {
            Field("プリセット名", name, { name = it })
            Field("プリセットの説明（任意）", description, { description = it }, multiline = true)
        }
        Panel("元にする曜日・祝日") {
            if (available.isEmpty()) Caption("ルーティンが登録されている曜日がありません。")
            else {
                DayChoices(
                    sourceDay?.let { setOf(it) }.orEmpty(), onChange = { sourceDay = it.single() },
                    available = available, multiple = false,
                )
                Caption("ルーティンを登録済みの曜日を1つ選べます。完了状態と週間目標は含みません。")
            }
            if (preset != null) {
                if (sourceDay == null) Caption("現在保存されているルーティンを使います。")
                else Secondary("保存済みの内容に戻す") { sourceDay = null }
            }
        }
        if (preview.isNotEmpty()) {
            Panel("保存するルーティン  ${preview.size}件") { TemplatePreview(preview) }
        } else if (sourceDay != null) {
            Text("選択した曜日にルーティンがありません。", color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
internal fun PresetApply(s: Session, rows: List<RoutineRow>, preset: JSONObject, close: () -> Unit) {
    val entries = remember(preset) { templates(preset) }
    var daysText by rememberSaveable { mutableStateOf("") }
    val days = daysText.map(Char::digitToInt).toSet()
    val targets = rows.filter { it.day in days }
    var confirming by rememberSaveable { mutableStateOf<String?>(null) }
    val submit = rememberSubmission()
    val today = s.today

    fun apply(confirmed: List<RoutineRow>) {
        submit.submit(s, {
            close()
            s.message("「${preset.string("name")}」を${dayLabels(days)}に適用しました。")
        }) { applyPreset(this, today, preset, days, confirmed) }
    }

    EditorDialog(
        title = "プリセットを適用", action = if (targets.isEmpty()) "選択した曜日に適用" else "置き換える内容を確認",
        enabled = days.isNotEmpty() && entries.isNotEmpty(), submission = submit, close = close,
        onSubmit = {
            if (targets.isEmpty()) apply(emptyList())
            else confirming = targets.tag()
        },
    ) {
        Panel("適用する曜日・祝日") {
            Text(preset.string("name"), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            DayChoices(days, onChange = { daysText = it.sorted().joinToString("") })
            if (days.isEmpty()) Caption("曜日・祝日を1つ以上選択してください。")
            else Caption("${dayLabels(days)}  合計${entries.size * days.size}件を追加します。")
            if (targets.isNotEmpty()) {
                Text(
                    "${dayLabels(targets.map { it.day }.distinct())}にある${targets.size}件の予定と完了状態は置き換わります。",
                    color = MaterialTheme.colorScheme.error,
                )
            }
        }
        Panel("1日あたりの予定  ${entries.size}件") {
            val removed = preset.arr("routineTemplates").length() - entries.size
            if (removed > 0) Caption("重複または形式が不正な${removed}件は適用しません。")
            TemplatePreview(entries)
        }
        if (targets.isNotEmpty()) {
            Panel("削除される予定  ${targets.size}件") {
                for (row in targets.sortedWith(compareBy<RoutineRow> { it.day }.thenBy { it.startTime })) {
                    Text("${dayName(row.day)}  ${row.startTime}  ${row.title}")
                }
            }
        }
    }
    confirming?.let { tag ->
        if (remember(targets) { targets.tag() } != tag) {
            ChangedDialog { confirming = null }
            return@let
        }
        val removed = dayLabels(targets.map { it.day }.distinct())
        Confirm(
            title = "予定を置き換えますか？",
            text = "$removed のルーティン${targets.size}件を削除し、${dayLabels(days)}に「${preset.string("name")}」を適用します。過去の履歴は残ります。",
            onDismiss = { confirming = null },
            onConfirm = { confirming = null; apply(targets) },
        )
    }
}
