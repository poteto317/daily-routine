package io.github.poteto317.dailyroutine.weather

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.Action
import kotlinx.coroutines.isActive

@Composable
internal fun WeatherNotice(message: String, error: Boolean = false) {
    if (message.isEmpty()) return
    Text(
        message, Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = if (error) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
internal fun SettingSwitch(label: String, checked: Boolean, enabled: Boolean = true, change: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).toggleable(
            value = checked, enabled = enabled, role = Role.Switch, onValueChange = change,
        ),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(label, Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
        Switch(checked, onCheckedChange = null, enabled = enabled)
    }
}

@Composable
internal fun SaveDialog(
    title: String,
    action: String,
    dismiss: () -> Unit,
    save: (onSaved: () -> Unit, onFailed: (String) -> Unit) -> Unit,
    enabled: Boolean = true,
    onSaved: () -> Unit = dismiss,
    content: @Composable ColumnScope.(Boolean) -> Unit,
) {
    var saving by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = { if (!saving) dismiss() },
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                WeatherNotice(problem, true)
                Column(
                    Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) { content(!saving) }
            }
        },
        confirmButton = {
            Action(if (saving) "保存中…" else action, !saving && enabled) {
                if (!saving) {
                    saving = true
                    problem = ""
                    save(
                        { if (scope.isActive) onSaved() },
                        { message -> saving = false; problem = message },
                    )
                }
            }
        },
        dismissButton = { TextButton(enabled = !saving, onClick = dismiss) { Text("キャンセル") } },
    )
}
