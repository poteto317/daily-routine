package io.github.poteto317.dailyroutine.timers

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.delay
import org.json.JSONObject

private val workSaver = listSaver<WorkForm, String>(
    save = { listOf(it.name, it.mood, it.notes) },
    restore = { WorkForm(it[0], it[1], it[2]) },
)

@Composable
internal fun WorkEditor(s: Session, clock: WorkClock, book: WorkBook, cancel: () -> Unit) {
    var form by rememberSaveable(stateSaver = workSaver) { mutableStateOf(readDraft(s.local, clock.id)) }
    var showOptions by rememberSaveable { mutableStateOf(true) }
    val draft by rememberUpdatedState(form)
    val session by rememberUpdatedState(s)
    fun keepDraft() {
        val value = draft
        val current = session
        if (readWork(current.local)?.id == clock.id && readDraft(current.local, clock.id) != value) {
            current.editLocal { value.saveDraft(this, clock.id) }
        }
    }
    LaunchedEffect(form) { delay(500); keepDraft() }
    DisposableEffect(clock.id) { onDispose { keepDraft() } }

    Panel("作業内容を記録") {
        Field("作業名", form.name, { form = form.copy(name = it); showOptions = true })
        val matching = book.find(form.name)
        val options = book.suggestions(form.name)
        when {
            form.name.isNotEmpty() && form.name.isBlank() ->
                Text("作業名を入力してください。", color = MaterialTheme.colorScheme.error)
            matching != null -> {
                val stats = book.stats[matching.workText("id")]
                if (stats != null) TemplateInsights(stats, clock.elapsed / 1000)
            }
            form.name.isNotBlank() && options.isEmpty() -> Caption("新しい作業として登録します。")
        }
        if (showOptions && options.isNotEmpty() && matching == null) {
            TemplateOptions(options, book, form.name.isBlank()) {
                form = form.copy(name = it)
                showOptions = false
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        Text("作業中の気分", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
        MoodPicker(form.mood) { form = form.copy(mood = it) }
        Field("メモ・理由（任意）", form.notes, { form = form.copy(notes = it) }, multiline = true)
        Actions {
            Action("記録を保存", enabled = form.name.isNotBlank()) {
                val saved = form
                val now = s.actionNow()
                s.editBoth { data, local -> saveWork(data, local, clock, saved, now) }
            }
            Secondary("計測を破棄", onClick = cancel)
        }
    }
}

@Composable
private fun TemplateOptions(options: List<JSONObject>, book: WorkBook, recent: Boolean, select: (String) -> Unit) {
    val colors = MaterialTheme.colorScheme
    Caption(if (recent) "最近使った作業" else "作業名の候補")
    Column(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(colors.surfaceContainerLow)) {
        options.forEachIndexed { index, template ->
            val name = template.workText("name")
            val stats = book.stats[template.workText("id")]
            if (index != 0) HorizontalDivider(color = colors.outlineVariant)
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(role = Role.Button) { select(name) }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(name, color = colors.primary, fontWeight = FontWeight.SemiBold)
                    if (stats != null) Caption("${stats.count} 回　ベスト ${clockText(stats.best)}")
                }
                Text("›", style = MaterialTheme.typography.titleLarge, color = colors.primary)
            }
        }
    }
}

@Composable
private fun MoodPicker(chosen: String, onChoose: (String) -> Unit) {
    val colors = MaterialTheme.colorScheme
    FlowRow(
        Modifier.fillMaxWidth().selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        moods.forEach { mood ->
            val selected = mood.value == chosen
            Column(
                Modifier.widthIn(min = 54.dp).clip(MaterialTheme.shapes.small)
                    .background(if (selected) colors.primaryContainer else colors.surfaceContainerLow)
                    .selectable(selected, role = Role.RadioButton) { onChoose(mood.value) }
                    .padding(horizontal = 3.dp, vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(mood.emoji, Modifier.clearAndSetSemantics {}, fontSize = 22.sp)
                Text(mood.label, style = MaterialTheme.typography.labelMedium,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                    color = if (selected) colors.onPrimaryContainer else colors.onSurfaceVariant)
            }
        }
    }
}
