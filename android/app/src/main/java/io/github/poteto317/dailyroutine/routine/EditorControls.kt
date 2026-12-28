package io.github.poteto317.dailyroutine.routine

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.Actions
import org.json.JSONObject

private val submissionSaver = Saver<Submission, Boolean>(
    save = { it.saving || it.interrupted },
    restore = { Submission(interrupted = it) },
)

@Composable
internal fun rememberSubmission() = rememberSaveable(saver = submissionSaver) { Submission() }

internal class Submission(val interrupted: Boolean = false) {
    var saving by mutableStateOf(false)
        private set
    val canSubmit get() = !saving && !interrupted
    var error by mutableStateOf(
        if (interrupted) "保存中に画面が切り替わりました。閉じて一覧で保存結果を確認してください。" else null,
    )
        private set

    fun submit(s: Session, close: () -> Unit, change: JSONObject.() -> Unit) {
        if (!canSubmit || !s.isCurrent()) return
        saving = true
        error = null
        s.save(change, onSaved = {
            saving = false
            close()
        }, onFailed = {
            saving = false
            error = it
        })
    }
}

@Composable
internal fun EditorDialog(
    title: String, action: String, enabled: Boolean, submission: Submission, close: () -> Unit,
    onSubmit: () -> Unit, content: @Composable ColumnScope.() -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Dialog(
        onDismissRequest = { if (!submission.saving) close() },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        Surface(color = colors.background, modifier = Modifier.fillMaxSize()) {
            Box(Modifier.safeDrawingPadding().imePadding(), contentAlignment = Alignment.TopCenter) {
                Column(Modifier.widthIn(max = 640.dp).fillMaxSize()) {
                    Row(
                        Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 4.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(title, Modifier.weight(1f).semantics { heading() },
                            style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        TextButton(onClick = close, enabled = !submission.saving) { Text("キャンセル") }
                    }
                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp), content = content,
                    )
                    Surface(color = colors.surface, shadowElevation = 3.dp) {
                        Column(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
                            submission.error?.let {
                                Text(it, Modifier.padding(bottom = 6.dp).semantics { liveRegion = LiveRegionMode.Polite },
                                    color = colors.error, style = MaterialTheme.typography.bodyMedium)
                            }
                            Button(
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                onClick = onSubmit, enabled = enabled && submission.canSubmit,
                            ) {
                                Text(if (submission.saving) "保存中…" else action, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun Option(
    text: String, selected: Boolean, modifier: Modifier = Modifier, enabled: Boolean = true,
    semantic: String = text, dot: Color? = null, role: Role = Role.RadioButton, onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = MaterialTheme.shapes.small
    val fg = when {
        !enabled -> colors.onSurface.copy(alpha = .38f)
        selected -> colors.onPrimary
        else -> colors.onSurfaceVariant
    }
    Box(
        modifier.clip(shape)
            .selectable(selected = selected, enabled = enabled, role = role, onClick = onClick)
            .semantics { if (semantic != text) contentDescription = semantic }
            .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp),
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            shape = shape, color = if (selected) colors.primary else colors.surface,
            border = if (selected) null else BorderStroke(1.dp, colors.outlineVariant),
        ) {
            Row(
                Modifier.defaultMinSize(minWidth = 46.dp, minHeight = 39.dp).padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center,
            ) {
                if (dot != null && !selected) {
                    Box(Modifier.size(8.dp).background(dot, CircleShape))
                    Spacer(Modifier.width(6.dp))
                }
                Text(text, color = fg, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
internal fun categoryColor(category: String): Color {
    val colors = MaterialTheme.colorScheme
    return when (category) {
        "hobby" -> Color(0xFF9563D6)
        "health" -> colors.secondary
        "study" -> Color(0xFFCB8410)
        "work" -> colors.primary
        "life" -> Color(0xFFD26083)
        else -> colors.outline
    }
}

@Composable
internal fun DayChoices(
    selected: Set<Int>, onChange: (Set<Int>) -> Unit, available: Set<Int> = (0..7).toSet(),
    multiple: Boolean = true,
) {
    Column {
        for (block in listOf(1..4, listOf(5, 6, 0, 7))) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                for (day in block) {
                    Option(
                        text = if (day == 7) "祝日" else dayNames[day], modifier = Modifier.weight(1f),
                        semantic = dayName(day), selected = day in selected, enabled = day in available,
                        role = if (multiple) Role.Checkbox else Role.RadioButton,
                    ) {
                        onChange(if (!multiple) setOf(day) else if (day in selected) selected - day else selected + day)
                    }
                }
            }
        }
        if (multiple) {
            Actions {
                TextButton(onClick = { onChange((1..5).toSet().intersect(available)) }) { Text("平日") }
                TextButton(onClick = { onChange(setOf(0, 6, 7).intersect(available)) }) { Text("土日祝") }
                TextButton(onClick = { onChange(if (selected == available) emptySet() else available) }) {
                    Text(if (selected == available) "すべて解除" else "すべて選択")
                }
            }
        }
    }
}
