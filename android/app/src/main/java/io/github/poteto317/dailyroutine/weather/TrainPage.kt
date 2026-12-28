package io.github.poteto317.dailyroutine.weather

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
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

@Composable
internal fun TrainPage(s: Session) {
    val settings = s.data.obj("settings").obj("trainDelay")
    val enabled = settings.optBoolean("enabled")
    val lines = remember(s.data) { runCatching { s.data.monitoredLines() }.getOrNull() }
    var saving by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf("") }
    var adding by rememberSaveable { mutableStateOf(false) }
    var removing by rememberSaveable { mutableStateOf<RailLine?>(null) }
    Page {
        Panel("電車遅延通知") {
            SettingSwitch("遅延通知を有効にする", enabled, !saving && lines != null) { checked ->
                if (!saving) {
                    saving = true
                    problem = ""
                    s.save(
                        { enableTrainDelay(checked) }, { saving = false },
                        { saving = false; problem = it },
                    )
                }
            }
            Surface(color = MaterialTheme.colorScheme.surfaceContainer, shape = MaterialTheme.shapes.small) {
                Text(
                    "運行情報は未接続です。路線の設定は保存・同期できますが、遅延情報の表示と通知は利用できません。",
                    Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (lines == null) WeatherNotice("路線の設定を読み取れません。同期履歴を確認してください。", true)
            else if (!enabled && lines.isNotEmpty()) Caption("登録した${lines.size}路線はオフにしても残ります。")
            WeatherNotice(problem, true)
        }
        if (enabled && lines != null) Panel("登録路線  ・  ${lines.size}件") {
            if (lines.isEmpty()) Caption("通勤や通学で利用する路線を選んでください。")
            lines.forEach { line ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(line.name, fontWeight = FontWeight.SemiBold)
                        Caption(line.company)
                    }
                    TextButton(
                        modifier = Modifier.semantics { contentDescription = "${line.name}を削除" },
                        enabled = !saving, onClick = { removing = line },
                    ) { Text("削除", color = MaterialTheme.colorScheme.error) }
                }
                HorizontalDivider()
            }
            val hasChoices = railLines.any { line -> lines.none { it.id == line.id } }
            Action(if (hasChoices) "路線を追加" else "すべて登録済み", hasChoices && !saving) { adding = true }
        }
    }

    if (enabled && lines != null && adding) LinePicker(s, lines) { adding = false }
    removing?.let { line ->
        SaveDialog(
            title = "登録路線を削除しますか？", action = "削除する", dismiss = { removing = null },
            save = { ok, fail -> s.save({ removeLine(line) }, ok, fail) },
        ) { Text("${line.company}の「${line.name}」を登録路線から削除します。") }
    }
}

@Composable
private fun LinePicker(s: Session, registered: List<RailLine>, close: () -> Unit) {
    var selection by rememberSaveable { mutableStateOf("") }
    val used = registered.map { it.id }.toSet()
    SaveDialog(
        title = "路線を選択", action = "追加", dismiss = close,
        enabled = selection.isNotEmpty() && selection !in used,
        save = { ok, fail ->
            val id = selection
            s.save({ monitorLine(id) }, ok, fail)
        },
    ) { editable ->
        Column(Modifier.selectableGroup()) {
            railLines.groupBy { it.company }.forEach { (company, lines) ->
                Text(
                    company, Modifier.padding(vertical = 8.dp).semantics { heading() },
                    style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary,
                )
                lines.forEach { line ->
                    val available = editable && line.id !in used
                    val selected = line.id == selection
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            .selectable(selected, enabled = available, role = Role.RadioButton) { selection = line.id },
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        RadioButton(selected, onClick = null, enabled = available)
                        Text(line.name, Modifier.weight(1f))
                        if (line.id in used) Caption("登録済み")
                    }
                }
                HorizontalDivider()
            }
        }
    }
}
