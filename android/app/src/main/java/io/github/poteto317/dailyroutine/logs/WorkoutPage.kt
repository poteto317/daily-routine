package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate

@Composable
internal fun WorkoutPage(s: Session, history: List<LogEntry>, exercises: List<Exercise>) {
    var editor by rememberSaveable { mutableStateOf<EditTarget?>(null) }
    var filtering by rememberSaveable { mutableStateOf(false) }
    var label by rememberSaveable { mutableStateOf("") }
    var date by rememberSaveable { mutableStateOf<LocalDate?>(null) }
    var search by rememberSaveable { mutableStateOf("") }
    val groups = remember(history, filtering, label, date, search) {
        history.filter { entry ->
            !filtering || ((label.isEmpty() || entry.text("label") == label) &&
                (date == null || entry.date == date) && entry.text("exerciseName").contains(search.trim(), true))
        }.groupBy { it.date }.entries.toList()
    }

    LogList {
        item { WorkoutAdd(s, exercises) }
        item {
            SectionTitle("記録履歴", "${groups.size}日　·　${groups.sumOf { it.value.size }}件")
            if (history.isNotEmpty()) {
                TextButton(onClick = { filtering = !filtering }) {
                    Text(if (filtering) "絞り込みを解除" else "履歴を絞り込む")
                }
            }
            if (filtering) Panel {
                ChoiceRow(mapOf("" to "すべて") + workoutLabels, label) { label = it }
                Field("種目名を検索", search, { search = it })
                if (date == null) Secondary("日付を指定") { date = s.today }
                else {
                    DateBar(date ?: s.today) { date = it }
                    Secondary("すべての日付") { date = null }
                }
            }
        }
        if (groups.isEmpty()) item {
            Panel { Caption(if (filtering) "一致する記録はありません。" else "まだ運動の記録はありません。") }
        }
        items(groups) { (day, records) ->
            Panel(day.label()) {
                records.forEachIndexed { index, record ->
                    if (index > 0) HorizontalDivider()
                    Tag(workoutLabels[record.text("label")] ?: "運動")
                    val name = record.text("exerciseName")
                    Text(name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text(workoutSummary(record), style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.primary)
                    EntryActions(s, record, "${day.label()}の「$name」（${workoutSummary(record)}）") {
                        editor = EditTarget(record.ref)
                    }
                }
            }
        }
    }
    editor?.let { target ->
        val original = target.original(history)
        if (original == null) {
            AlertDialog(
                onDismissRequest = { editor = null },
                text = { Text("記録が更新されました。開き直してください。") },
                confirmButton = { Action("閉じる") { editor = null } },
            )
        } else {
            WorkoutEditor(s, original, exercises) { editor = null }
        }
    }
}

private fun newWorkout(date: LocalDate) = WorkoutInput(date, STRENGTH, "")

@Composable
private fun WorkoutAdd(s: Session, exercises: List<Exercise>) {
    val (draft, change) = rememberSaveable { mutableStateOf(newWorkout(s.today)) }
    val status = rememberSaveStatus()
    val photo = remember { PhotoStatus() }
    val focus = LocalFocusManager.current
    var confirm by remember { mutableStateOf(false) }
    fun manage() {
        photo.reset()
        s.navigate("exercises")
    }
    Panel {
        WorkoutFields(s, draft, change, null, exercises, photo)
        FormError(status.error)
        if (status.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        Actions {
            if (status.interrupted) Secondary("入力をリセット") {
                change(newWorkout(s.today))
                photo.reset()
                status.reset()
            }
            Action("記録を追加", !status.busy && !status.interrupted && !photo.busy) {
                focus.clearFocus()
                status.save(s, { saveWorkout(draft) }) {
                    change(newWorkout(draft.date))
                    photo.reset()
                    s.message("運動を記録しました。")
                }
            }
            Secondary("種目を管理", !status.busy) {
                if (draft != newWorkout(s.today) || photo.busy) confirm = true else manage()
            }
        }
        Caption("設定の「運動の種目」からも管理できます。")
    }
    if (confirm) Confirm(
        "種目の管理に移動しますか？", "入力中の運動は保存されません。判定中の場合は中止します。",
        { confirm = false },
    ) { confirm = false; manage() }
}

@Composable
private fun WorkoutEditor(s: Session, entry: LogEntry, exercises: List<Exercise>, close: () -> Unit) {
    val initial = remember(entry) {
        WorkoutInput(
            date = entry.date,
            label = entry.text("label"),
            exerciseId = null,
            weight = entry.number("weightKg"),
            reps = entry.number("reps"),
            sets = entry.number("sets"),
            calories = entry.number("caloriesBurned"),
        )
    }
    val (draft, change) = rememberSaveable { mutableStateOf(initial) }
    val photo = remember { PhotoStatus() }
    RecordEditor(
        s, "運動記録を編集", close,
        change = { saveWorkout(draft, entry.ref) },
        dirty = draft != initial || photo.busy,
        ready = !photo.busy,
    ) {
        WorkoutFields(s, draft, change, entry.text("exerciseName"), exercises, photo)
    }
}

@Composable
private fun WorkoutFields(
    s: Session,
    input: WorkoutInput,
    change: (WorkoutInput) -> Unit,
    recordedName: String?,
    exercises: List<Exercise>,
    photo: PhotoStatus,
) {
    val options = remember(exercises, input.label) { exercises.filter { it.label == input.label } }
    val selected = input.exerciseId
    LaunchedEffect(options, selected) {
        if (!selected.isNullOrEmpty() && options.none { it.id == selected }) {
            change(input.copy(exerciseId = ""))
        }
    }
    if (recordedName == null) {
        ChoiceRow(workoutLabels, input.label) {
            photo.reset()
            change(input.copy(label = it, exerciseId = ""))
        }
    } else Tag(workoutLabels[input.label] ?: "運動")
    DateBar(input.date) { change(input.copy(date = it)) }
    ExercisePicker(options, selected, recordedName, photo::reset) { change(input.copy(exerciseId = it)) }
    if (input.label == STRENGTH) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Field("重量（kg）", input.weight, { change(input.copy(weight = it)) },
                Modifier.weight(1f), numeric = true)
            Field("回数", input.reps, { change(input.copy(reps = it)) },
                Modifier.weight(1f), numeric = true)
        }
        Text("セット数", style = MaterialTheme.typography.titleSmall)
        val sets = (1..5).associate { it.toString() to it.toString() }.toMutableMap()
        if (recordedName != null) {
            if (input.sets.isNotBlank()) sets[input.sets] = input.sets
            sets[""] = "指定なし"
        }
        ChoiceRow(sets, input.sets) { change(input.copy(sets = it)) }
    } else {
        Field("消費カロリー（kcal）", input.calories, { change(input.copy(calories = it)) }, numeric = true)
    }
    HorizontalDivider()
    WorkoutPhoto(s, options, photo) { change(input.copy(exerciseId = it)) }
}
