package io.github.poteto317.dailyroutine.finance

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.reviewTag
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

/** 回転中に同期が入っても古い下書きで上書きしない。Bundle に記録全体は載せない。 */
@Composable
internal fun rememberOriginal(load: () -> JSONObject?): JSONObject? {
    val row = remember { load() } ?: return null
    val current = remember(row) { reviewTag(row) }
    val expected = rememberSaveable { current }
    return row.takeIf { current == expected }
}

/** 連打を防ぎ、ファイル保存に失敗した場合には入力したフォームを残す。 */
internal class FinanceCommit(private val oneShot: Boolean = false, val interrupted: Boolean = false) {
    var busy by mutableStateOf(false)
        private set
    var completed by mutableStateOf(false)
        private set
    var error by mutableStateOf("")
        private set

    fun save(s: Session, change: JSONObject.() -> Unit, onSaved: () -> Unit) {
        if (busy || interrupted || completed || !s.isCurrent()) return
        busy = true
        error = ""
        s.save(
            change = {
                try {
                    change()
                } catch (e: IllegalStateException) {
                    val text = e.message
                    if (text in listOf(CHANGED, REVIEW_CHANGED, INVALID_SHOPPING, INVALID_BUDGET)) {
                        throw IllegalArgumentException(text, e)
                    }
                    throw e
                }
            },
            onSaved = {
                busy = false
                completed = oneShot
                if (s.isCurrent()) onSaved()
            },
            onFailed = {
                busy = false
                if (s.isCurrent()) {
                    error = it
                    s.message(it)
                }
            },
        )
    }
}

// 保存が始まってから画面が作り直されたときは、結果を未確認のまま再登録しない。
private val commitSaver = Saver<FinanceCommit, Boolean>(
    save = { it.busy || it.completed || it.interrupted },
    restore = { FinanceCommit(oneShot = true, interrupted = it) },
)

@Composable
internal fun rememberFormCommit() = rememberSaveable(saver = commitSaver) { FinanceCommit(oneShot = true) }

@Composable
internal fun FinanceError(message: String) {
    if (message.isNotBlank()) Text(
        message, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}

@Composable
internal fun SectionLabel(title: String) {
    Text(
        title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold,
        modifier = Modifier.semantics { heading() },
    )
}

@Composable
internal fun BackHeading(label: String, back: String, onBack: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(
            label, modifier = Modifier.weight(1f).semantics { heading() },
            style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
        )
        TextButton(onClick = onBack) { Text(back) }
    }
}

@Composable
internal fun Highlight(warning: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val colors = MaterialTheme.colorScheme
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = if (warning) colors.errorContainer else colors.secondaryContainer,
        contentColor = if (warning) colors.onErrorContainer else colors.onSecondaryContainer,
        shape = MaterialTheme.shapes.large,
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}

@Composable
internal fun MoneyLine(label: String, amount: Number?, emphasis: Boolean = false) {
    Row(
        modifier = Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(label, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(
            moneyText(amount),
            modifier = Modifier.weight(1.2f), textAlign = TextAlign.End,
            fontWeight = if (emphasis) FontWeight.Bold else FontWeight.Medium,
            style = if (emphasis) MaterialTheme.typography.titleLarge else MaterialTheme.typography.bodyLarge,
        )
    }
}

@Composable
internal fun MoneyField(
    value: String, onChange: (String) -> Unit, label: String = "金額（円）",
    integer: Boolean = false, finish: (() -> Unit)? = null,
) {
    val focus = LocalFocusManager.current
    OutlinedTextField(
        value = value, onValueChange = onChange, label = { Text(label) },
        modifier = Modifier.fillMaxWidth(), singleLine = true, shape = MaterialTheme.shapes.small,
        keyboardOptions = KeyboardOptions(
            keyboardType = if (integer) KeyboardType.Number else KeyboardType.Decimal,
            imeAction = ImeAction.Done,
        ),
        keyboardActions = KeyboardActions(onDone = { focus.clearFocus(); finish?.invoke() }),
    )
}

@Composable
internal fun SaveButtons(
    commit: FinanceCommit,
    label: String,
    enabled: Boolean,
    onCancel: () -> Unit,
    onSave: () -> Unit,
) {
    val focus = LocalFocusManager.current
    FinanceError(commit.error)
    if (commit.interrupted) FinanceError("保存中に画面が切り替わりました。一覧に戻って登録状況を確認してください。")
    Actions {
        Action(if (commit.busy) "保存中…" else label, enabled && !commit.busy && !commit.interrupted && !commit.completed) {
            focus.clearFocus()
            onSave()
        }
        Secondary("キャンセル", !commit.busy) { focus.clearFocus(); onCancel() }
    }
}

@Composable
internal fun RemoveButton(label: String, enabled: Boolean = true, onClick: () -> Unit) {
    TextButton(
        onClick = onClick, enabled = enabled,
        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
    ) { Text(label) }
}

@Composable
internal fun RemoveDialog(
    title: String, warning: String, onDismiss: () -> Unit, onConfirm: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) }, text = { Text(warning, Modifier.verticalScroll(rememberScrollState())) },
        confirmButton = {
            Button(
                onClick = onConfirm,
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.error,
                    contentColor = MaterialTheme.colorScheme.onError,
                ),
            ) { Text("削除する") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("キャンセル") } },
    )
}

@Composable
internal fun CategoryPicker(categories: Map<String, String>, selected: String?, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val label = if (selected == null) "選び直してください" else categories[selected] ?: "未分類"
    OutlinedButton(
        onClick = { open = true }, shape = MaterialTheme.shapes.small,
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Caption("カテゴリ（任意）")
            Text(label, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
        }
        Text("変更")
    }
    if (open) AlertDialog(
        onDismissRequest = { open = false }, title = { Text("カテゴリを選択") },
        text = {
            LazyColumn(Modifier.fillMaxWidth().heightIn(max = 380.dp).selectableGroup()) {
                items(listOf("") + categories.keys, key = { it }) { id ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 52.dp).selectable(
                            selected = id == selected, role = Role.RadioButton,
                            onClick = { onPick(id); open = false },
                        ), verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(selected = id == selected, onClick = null)
                        Spacer(Modifier.width(12.dp))
                        Text(categories[id] ?: "未分類")
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { open = false }) { Text("閉じる") } },
    )
}
