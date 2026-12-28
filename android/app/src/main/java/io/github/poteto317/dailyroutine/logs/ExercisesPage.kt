package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*

@Composable
internal fun ExercisesPage(s: Session, all: List<Exercise>) {
    var label by rememberSaveable { mutableStateOf(STRENGTH) }
    var search by rememberSaveable { mutableStateOf("") }
    var editing by rememberSaveable { mutableStateOf(false) }
    var original by rememberSaveable { mutableStateOf<Exercise?>(null) }
    val matching = remember(all, label, search) {
        all.filter { it.label == label && it.name.contains(search.trim(), ignoreCase = true) }
    }
    LogList {
        item {
            Panel {
                ChoiceRow(workoutLabels, label) {
                    label = it
                    search = ""
                }
                Field("種目を検索", search, { search = it })
                Action("種目を追加") { original = null; editing = true }
                Caption("名前の変更や削除をしても、過去の運動記録には当時の名前が残ります。")
            }
        }
        item { SectionTitle("${workoutLabels[label]}　·　${matching.size}件") }
        if (matching.isEmpty()) item {
            Panel { Caption(if (search.isBlank()) "この種類の種目はありません。" else "一致する種目はありません。") }
        }
        items(matching) { exercise ->
            Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium) {
                Row(Modifier.padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Text(exercise.name, Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
                    TextButton(
                        onClick = { original = exercise; editing = true },
                        modifier = Modifier.semantics { stateDescription = exercise.name },
                    ) { Text("改名") }
                    DeleteAction(s, exercise.name, "「${exercise.name}」を削除します。過去の運動記録は残ります。") {
                        deleteExercise(exercise)
                    }
                }
            }
        }
    }
    if (editing) {
        val before = original
        val category = label
        val (name, setName) = rememberSaveable { mutableStateOf(before?.name.orEmpty()) }
        RecordEditor(
            s, if (before == null) "種目を追加" else "種目名を変更", { editing = false },
            change = { saveExercise(category, name, before) },
            onSaved = { editing = false; search = "" },
            dirty = name != before?.name.orEmpty(),
        ) {
            Tag(workoutLabels.getValue(category))
            Field("種目名", name, setName)
            Caption("${name.trim().length} / 100 文字")
        }
    }
}

@Composable
internal fun ExercisePicker(
    options: List<Exercise>,
    selected: String?,
    recordedName: String?,
    onOpen: () -> Unit,
    onPick: (String?) -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    val choice = options.firstOrNull { it.id == selected }
    val text = when {
        selected == null && recordedName != null -> "$recordedName（記録時）"
        choice != null -> choice.name
        else -> "種目を選ぶ"
    }
    OutlinedButton(
        onClick = { onOpen(); open = true },
        modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp),
        shape = MaterialTheme.shapes.medium,
    ) {
        Text(text, Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
        Text("⌄", style = MaterialTheme.typography.titleLarge)
    }
    if (!open) return
    fun close() { open = false }
    var query by rememberSaveable { mutableStateOf("") }
    val filtered = options.filter { it.name.contains(query.trim(), ignoreCase = true) }
    Dialog(onDismissRequest = ::close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            Modifier.imePadding().padding(16.dp).widthIn(max = 540.dp).fillMaxWidth(),
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("種目を選ぶ", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Field("種目を検索", query, { query = it })
                LazyColumn(Modifier.weight(1f, fill = false)) {
                    if (recordedName != null && query.isBlank()) item {
                        ExerciseOption("$recordedName（記録時）", selected == null) { open = false; onPick(null) }
                    }
                    items(filtered) { exercise ->
                        ExerciseOption(exercise.name, selected == exercise.id) { open = false; onPick(exercise.id) }
                    }
                    if (filtered.isEmpty()) item { Caption("一致する種目はありません。") }
                }
                TextButton(onClick = ::close, modifier = Modifier.align(Alignment.End)) { Text("閉じる") }
            }
        }
    }
}

@Composable
private fun ExerciseOption(name: String, selected: Boolean, select: () -> Unit) {
    TextButton(
        onClick = select,
        modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
        shape = MaterialTheme.shapes.small,
        colors = ButtonDefaults.textButtonColors(
            containerColor = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
            contentColor = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
        ),
    ) {
        Text(name, Modifier.weight(1f), textAlign = TextAlign.Start)
        if (selected) Text("選択中", style = MaterialTheme.typography.labelMedium)
    }
}
