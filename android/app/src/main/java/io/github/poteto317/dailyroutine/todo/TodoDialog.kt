package io.github.poteto317.dailyroutine.todo

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

@Composable
internal fun TodoInput(
    label: String, text: String, saving: Boolean, onChange: (String) -> Unit,
    modifier: Modifier = Modifier, autoFocus: Boolean = true, submit: () -> Unit,
) {
    val focus = remember { FocusRequester() }
    OutlinedTextField(
        value = text, readOnly = saving, onValueChange = onChange, label = { Text(label) },
        singleLine = true, shape = MaterialTheme.shapes.small,
        modifier = modifier.fillMaxWidth().focusRequester(focus),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { if (!saving) submit() }),
    )
    if (autoFocus) LaunchedEffect(Unit) { focus.requestFocus() }
}

@Composable
internal fun TodoDialog(
    title: String, action: String, writer: TodoWriter, close: () -> Unit, submit: () -> Unit,
    ready: Boolean = true, danger: Boolean = false, content: @Composable ColumnScope.() -> Unit,
) {
    fun dismiss() { if (!writer.saving) close() }
    Dialog(onDismissRequest = ::dismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.imePadding().padding(12.dp).widthIn(max = 520.dp).fillMaxWidth()
                .onPreviewKeyEvent {
                    if (it.key == Key.Escape && it.type == KeyEventType.KeyDown) {
                        dismiss()
                        true
                    } else false
                },
            shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surface,
        ) {
            Column(
                Modifier.verticalScroll(rememberScrollState()).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
                    modifier = Modifier.semantics { heading() })
                content()
                if (writer.saving) LinearProgressIndicator(Modifier.fillMaxWidth())
                if (writer.error.isNotEmpty()) {
                    Text(writer.error, color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                }
                FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, androidx.compose.ui.Alignment.End)) {
                    TextButton(onClick = ::dismiss, enabled = !writer.saving) { Text("キャンセル") }
                    Button(
                        onClick = submit, enabled = ready && !writer.saving,
                        colors = if (danger) ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.error,
                            contentColor = MaterialTheme.colorScheme.onError,
                        ) else ButtonDefaults.buttonColors(),
                    ) { Text(action) }
                }
            }
        }
    }
}
