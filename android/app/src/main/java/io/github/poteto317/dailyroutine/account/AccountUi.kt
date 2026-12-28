package io.github.poteto317.dailyroutine.account

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

internal class AccountAction(private val scope: CoroutineScope, private val current: () -> Boolean) {
    var busy by mutableStateOf(false)
        private set

    fun run(failed: (Exception) -> Unit, action: suspend () -> Unit) {
        if (busy || !current()) return
        busy = true
        scope.launch {
            try {
                action()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (current()) failed(e)
            } finally {
                busy = false
            }
        }
    }
}

@Composable
internal fun rememberAccountAction(s: Session): AccountAction {
    val scope = rememberCoroutineScope()
    return remember(s.uid) { AccountAction(scope, s::isCurrent) }
}

@Composable
internal fun AccountStatus(message: String, error: Boolean = false) {
    if (message.isEmpty()) return
    val colors = MaterialTheme.colorScheme
    Surface(
        shape = MaterialTheme.shapes.small,
        color = if (error) colors.errorContainer else colors.secondaryContainer,
        contentColor = if (error) colors.onErrorContainer else colors.onSecondaryContainer,
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
    ) { Text(message, Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium) }
}

@Composable
internal fun PermissionSwitch(label: String, checked: Boolean, enabled: Boolean, change: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp)
            .toggleable(value = checked, enabled = enabled, role = Role.Switch, onValueChange = change),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(label, Modifier.weight(1f))
        Switch(checked, onCheckedChange = null, enabled = enabled)
    }
}

@Composable
internal fun ConfirmChange(
    title: String,
    detail: String,
    confirmLabel: String,
    cancel: () -> Unit,
    commit: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = cancel,
        title = { Text(title) },
        text = { Text(detail, Modifier.verticalScroll(rememberScrollState())) },
        confirmButton = {
            Button(
                onClick = commit, colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
            ) { Text(confirmLabel) }
        },
        dismissButton = { TextButton(onClick = cancel) { Text("キャンセル") } },
    )
}
