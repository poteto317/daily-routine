package io.github.poteto317.dailyroutine.matrix

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.github.poteto317.dailyroutine.core.Session

@Composable
private fun Status.colors(): Pair<Color, Color> {
    val theme = MaterialTheme.colorScheme
    return when (this) {
        Status.OK -> theme.secondaryContainer to theme.onSecondaryContainer
        Status.NG -> theme.errorContainer to theme.onErrorContainer
        Status.NA -> theme.surfaceContainerHighest to theme.onSurfaceVariant
        Status.UNCHECKED -> theme.surfaceContainer to theme.onSurface
    }
}

@Composable
internal fun MatrixSummary(stats: MatrixStats, unit: String) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(
            "進捗 ${stats.progress}%",
            modifier = Modifier.weight(1f),
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
        )
        Text("全 ${stats.total}$unit", style = MaterialTheme.typography.labelLarge)
    }
    LinearProgressIndicator(progress = { stats.progress / 100f }, modifier = Modifier.fillMaxWidth())
    Row(
        Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Counter(Status.OK, stats.ok)
        Counter(Status.NG, stats.ng)
        Counter(Status.UNCHECKED, stats.unchecked)
    }
}

@Composable
private fun Counter(status: Status, count: Int) {
    val (background, foreground) = status.colors()
    Surface(shape = MaterialTheme.shapes.small, color = background, contentColor = foreground) {
        Text(
            "${status.label}  $count",
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            style = MaterialTheme.typography.labelLarge,
        )
    }
}

@Composable
internal fun MatrixEntry(s: Session, row: MatrixRow, onOpen: (() -> Unit)? = null) {
    var editing by rememberSaveable(row.id) { mutableStateOf(false) }
    val theme = MaterialTheme.colorScheme
    val text = MaterialTheme.typography
    Column(Modifier.fillMaxWidth()) {
        val open = if (onOpen == null) Modifier else Modifier.clickable(
            role = Role.Button, onClickLabel = "詳細を開く", onClick = onOpen,
        )
        Column(
            Modifier.fillMaxWidth().then(open).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(row.id, Modifier.weight(1f), theme.onSurfaceVariant, style = text.labelMedium)
                if (onOpen != null) {
                    Text("詳細 ${row.details.size} 件  ›", color = theme.primary, style = text.labelLarge)
                }
            }
            Text(row.label, style = text.titleSmall)
            row.expected?.let {
                Text("期待結果", color = theme.primary, style = text.labelMedium)
                Text(it, style = text.bodyMedium)
            }
        }
        Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())
                .padding(start = 14.dp, end = 8.dp, bottom = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            for (device in Device.entries) {
                DeviceCell(row, device) {
                    if (onOpen != null) onOpen() else s.editLocal { row.toggle(this, device) }
                }
            }
            TextButton(onClick = { editing = true }) { Text("メモ") }
        }
        if (row.note.isNotEmpty()) {
            Text(
                row.note,
                Modifier.fillMaxWidth().clickable(onClickLabel = "メモを編集") { editing = true }
                    .padding(start = 14.dp, end = 14.dp, bottom = 12.dp),
                color = theme.onSurfaceVariant,
                style = text.bodyMedium,
            )
        }
    }
    if (editing) NoteEditor(s, row) { editing = false }
}

@Composable
private fun NoteEditor(s: Session, row: MatrixRow, close: () -> Unit) {
    var note by rememberSaveable(row.id) { mutableStateOf(row.note) }
    var saving by remember(row.id) { mutableStateOf(false) }
    var error by remember(row.id) { mutableStateOf("") }
    Dialog(
        onDismissRequest = { if (!saving) close() },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier.imePadding().padding(16.dp).widthIn(max = 460.dp).fillMaxWidth(),
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
        ) {
            Column(
                Modifier.fillMaxWidth().padding(20.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("${row.id} のメモ", style = MaterialTheme.typography.titleLarge)
                OutlinedTextField(
                    value = note, onValueChange = { note = it }, label = { Text("メモ") },
                    modifier = Modifier.fillMaxWidth(), minLines = 2, maxLines = 5, enabled = !saving,
                )
                if (saving) LinearProgressIndicator(Modifier.fillMaxWidth())
                if (error.isNotEmpty()) Text(error, color = MaterialTheme.colorScheme.error)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    TextButton(enabled = !saving, onClick = close) { Text("キャンセル") }
                    TextButton(enabled = !saving, onClick = {
                        if (saving || !s.isCurrent()) return@TextButton
                        val value = note
                        saving = true
                        error = ""
                        s.saveLocal({ row.setNote(this, value) }, close) {
                            saving = false
                            error = it
                        }
                    }) { Text("保存") }
                }
            }
        }
    }
}

@Composable
private fun DeviceCell(row: MatrixRow, device: Device, onClick: () -> Unit) {
    val status = row[device]
    val (background, foreground) = status.colors()
    val hasDetails = row.details.isNotEmpty()
    val action = if (hasDetails) "詳細を開く" else "判定を${status.next().label}に変更"
    Surface(color = background, contentColor = foreground, shape = MaterialTheme.shapes.medium) {
        Column(
            Modifier.widthIn(min = 104.dp).heightIn(min = 48.dp)
                .clickable(onClickLabel = "${row.id} ${device.name} $action", role = Role.Button, onClick = onClick)
                .padding(horizontal = 10.dp, vertical = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text("${device.name}  ${status.label}", style = MaterialTheme.typography.labelLarge)
            if (hasDetails) {
                Text(
                    "OK ${row.okCount(device)} / ${row.details.size}",
                    style = MaterialTheme.typography.labelSmall,
                )
            }
        }
    }
}
