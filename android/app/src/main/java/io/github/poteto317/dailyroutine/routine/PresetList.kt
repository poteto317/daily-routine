package io.github.poteto317.dailyroutine.routine

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.Action
import io.github.poteto317.dailyroutine.ui.Actions
import io.github.poteto317.dailyroutine.ui.Caption
import io.github.poteto317.dailyroutine.ui.Panel
import io.github.poteto317.dailyroutine.ui.ReorderList
import io.github.poteto317.dailyroutine.ui.Secondary
import org.json.JSONObject

@Composable
internal fun PresetContent(s: Session) {
    val data = s.data
    val today = s.today
    val rows = remember(data, today) { schedule(data, today) }
    val presets = remember(data) { data.objects("presets").distinctBy { it.string("id") } }
    var editing by rememberSaveable { mutableStateOf<ReviewedTarget?>(null) }
    var applying by rememberSaveable { mutableStateOf<ReviewedTarget?>(null) }
    var deleting by rememberSaveable { mutableStateOf<ReviewedTarget?>(null) }
    var copying by remember { mutableStateOf(false) }

    ReorderList(
        values = presets, key = { it.string("id") }, label = { it.string("name") },
        onMove = { from, to ->
            val ids = presets.map { it.string("id") }
            s.edit { reorderPresets(this, ids, from, to) }
        },
        header = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.primaryContainer) {
                    Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("1日の予定をまとめて保存", style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
                        Text("登録した曜日のルーティンを、ほかの曜日や祝日にまとめて適用できます。")
                        if (rows.isEmpty()) {
                            Action("ルーティンを登録する") { s.navigate("home") }
                        } else {
                            Action("プリセットを作成") { editing = ReviewedTarget.New }
                        }
                    }
                }
                Text("保存済みプリセット  ${presets.size}件", style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
                if (presets.isEmpty()) Panel { Caption("プリセットがありません。") }
            }
        },
    ) { preset, handle ->
        PresetCard(
            preset, handle, copying,
            edit = { editing = ReviewedTarget.preset(preset) },
            apply = { applying = ReviewedTarget.preset(preset) },
            delete = { deleting = ReviewedTarget.preset(preset) },
            duplicate = {
                copying = true
                s.save(
                    change = { duplicatePreset(this, preset) },
                    onSaved = { copying = false; s.message("プリセットをコピーしました。") },
                    onFailed = { copying = false; s.message(it) },
                )
            },
        )
    }

    if (editing == ReviewedTarget.New) {
        PresetEditor(s, rows, null) { editing = null }
    } else editing?.WithPreset(presets, { editing = null }) { snapshot ->
        PresetEditor(s, rows, snapshot) { editing = null }
    }
    applying?.WithPreset(presets, { applying = null }) { snapshot ->
        PresetApply(s, rows, snapshot) { applying = null }
    }
    deleting?.WithPreset(presets, { deleting = null }) { snapshot ->
        val submission = rememberSubmission()
        AlertDialog(
            onDismissRequest = { if (!submission.saving) deleting = null },
            title = { Text("プリセットを削除") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    Text("「${snapshot.string("name")}」を削除しますか？\n適用済みのルーティンは残ります。")
                    submission.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
            },
            dismissButton = {
                TextButton(onClick = { deleting = null }, enabled = !submission.saving) { Text("キャンセル") }
            },
            confirmButton = {
                TextButton(enabled = submission.canSubmit, onClick = {
                    submission.submit(s, { deleting = null }) { deletePreset(this, snapshot) }
                }) { Text("削除", color = MaterialTheme.colorScheme.error) }
            },
        )
    }
}

@Composable
private fun PresetCard(
    preset: JSONObject, handle: @Composable () -> Unit, copying: Boolean,
    edit: () -> Unit, apply: () -> Unit, delete: () -> Unit, duplicate: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val entries = remember(preset) { templates(preset) }
    var expanded by rememberSaveable { mutableStateOf(false) }
    Surface(
        modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large,
        color = colors.surface, border = BorderStroke(1.dp, colors.outlineVariant),
    ) {
        Column(Modifier.padding(vertical = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(end = 14.dp)) {
                handle()
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(preset.string("name"), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    val description = preset.string("description")
                    if (description.isNotBlank()) Caption(description)
                }
            }
            Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                val duration = entries.sumOf { it.getInt("duration") }
                TextButton(onClick = { expanded = !expanded }, enabled = entries.isNotEmpty()) {
                    Text("${entries.size}件  ・  合計${duration}分  " + if (expanded) "閉じる  −" else "詳細  ＋")
                }
                if (expanded) TemplatePreview(entries)
                if (entries.isEmpty()) Caption("有効なルーティンがありません。編集で元の曜日を選んでください。")
                HorizontalDivider()
                Actions {
                    Action("曜日に適用", enabled = entries.isNotEmpty(), onClick = apply)
                    Secondary("編集", onClick = edit)
                    TextButton(onClick = duplicate, enabled = !copying) { Text("コピー") }
                    TextButton(onClick = delete) { Text("削除", color = colors.error) }
                }
            }
        }
    }
}

@Composable
internal fun TemplatePreview(entries: List<JSONObject>) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        entries.forEachIndexed { index, row ->
            if (index > 0) HorizontalDivider()
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(row.string("startTime"), fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleMedium)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(row.string("title"), fontWeight = FontWeight.SemiBold)
                    val category = row.string("category")
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(8.dp).background(categoryColor(category), CircleShape))
                        Spacer(Modifier.width(5.dp))
                        val delay = row.optInt("notificationMinutes")
                        Caption("${categories[category] ?: "その他"}  ・  ${row.optInt("duration")}分" +
                            if (delay > 0) "  ・  ${delay}分後に通知" else "")
                    }
                    val description = row.string("description")
                    if (description.isNotBlank()) Caption(description)
                }
            }
        }
    }
}
