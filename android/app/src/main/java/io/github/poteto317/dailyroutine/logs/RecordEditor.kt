package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.io.Serializable
import java.time.LocalDate
import org.json.JSONObject

/** null の日付は保存時の今日。過去の履歴と入力済みの日記は日付を固定する。 */
internal data class EditTarget(
    val ref: LogRef? = null,
    val day: LocalDate? = ref?.date,
) : Serializable {
    @Composable
    fun original(entries: List<LogEntry>): LogEntry? =
        remember(this) { if (ref == null) null else entries.firstOrNull { it.ref == ref } }
}

/** 保存の完了通知は古い画面に届く。復元した下書きから同じ記録を追加しない。 */
private val saveStatusSaver = Saver<SaveStatus, Boolean>(
    save = { it.busy || it.interrupted },
    restore = { SaveStatus(interrupted = it) },
)

@Composable
internal fun rememberSaveStatus() = rememberSaveable(saver = saveStatusSaver) { SaveStatus() }

internal class SaveStatus(interrupted: Boolean = false) {
    var interrupted by mutableStateOf(interrupted)
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf(
        if (interrupted) "保存中に画面が再作成されました。登録済みかどうか履歴を確認してから、新しく入力してください。" else "",
    )
        private set

    fun reset() {
        if (busy) return
        interrupted = false
        error = ""
    }

    fun save(s: Session, change: JSONObject.(LocalDate) -> Unit, after: () -> Unit) {
        if (busy || interrupted || !s.isCurrent()) return
        busy = true
        error = ""
        val day = s.actionNow().toLocalDate()
        s.save({ change(day) }, {
            busy = false
            after()
        }, {
            busy = false
            error = it
        })
    }
}

@Composable
internal fun RecordEditor(
    s: Session,
    title: String,
    onClose: () -> Unit,
    change: JSONObject.(LocalDate) -> Unit,
    onSaved: () -> Unit = onClose,
    dirty: Boolean = false,
    ready: Boolean = true,
    content: @Composable ColumnScope.() -> Unit,
) {
    val status = rememberSaveStatus()
    var discard by remember { mutableStateOf(false) }
    fun dismiss() {
        if (status.busy) return
        if (dirty) discard = true else onClose()
    }
    Dialog(
        onDismissRequest = ::dismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        val focus = LocalFocusManager.current
        Surface(
            Modifier.imePadding().padding(12.dp).widthIn(max = 580.dp).fillMaxWidth(),
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold)
                Column(
                    Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    content = content,
                )
                if (status.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                FormError(status.error)
                FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = ::dismiss, enabled = !status.busy) { Text("キャンセル") }
                    Spacer(Modifier.width(8.dp))
                    Action("保存", ready && !status.busy && !status.interrupted) {
                        focus.clearFocus()
                        status.save(s, change, onSaved)
                    }
                }
            }
        }
    }
    if (discard) Confirm("入力を破棄しますか？", "変更した内容は保存されません。", { discard = false }, onClose)
}
