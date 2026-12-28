package io.github.poteto317.dailyroutine.logs

import android.app.TimePickerDialog
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale

private val hhmm = DateTimeFormatter.ofPattern("HH:mm", Locale.JAPAN)

@Composable
internal fun MealPage(s: Session, meals: List<LogEntry>) {
    val today = s.today
    val todayMeals = remember(meals, today) { meals.filter { it.date == today }.sortedBy { it.text("time") } }
    var editor by rememberSaveable { mutableStateOf<EditTarget?>(null) }
    var limit by rememberSaveable { mutableIntStateOf(20) }
    var recent by rememberSaveable { mutableStateOf(false) }
    LogList {
        item {
            Lead("今日の食事", today.label()) {
                if (todayMeals.isEmpty()) Text("まだ今日の食事記録はありません。")
                else Text("${todayMeals.size}件　·　最終 ${todayMeals.last().text("time")}")
                Action("食事を追加") { editor = EditTarget() }
            }
        }
        if (meals.isEmpty()) item { Panel { Caption("食事を記録すると、ここに履歴が並びます。") } }
        else item {
            ChoiceRow(
                mapOf("today" to "今日の一覧", "history" to "最近の記録"),
                if (recent) "history" else "today",
            ) { recent = it == "history" }
            if (recent) Caption("新しい順　·　全${meals.size}件")
        }
        items(if (recent) meals.take(limit) else todayMeals) { meal ->
            MealCard(s, meal, todaySection = !recent) { editor = EditTarget(meal.ref) }
        }
        if (recent && meals.size > limit) item { Secondary("さらに表示") { limit += 20 } }
    }
    editor?.let { target ->
        MealEditor(s, target, target.original(meals)) { editor = null }
    }
}

@Composable
private fun MealCard(s: Session, meal: LogEntry, todaySection: Boolean, edit: () -> Unit) {
    val type = mealTypes[meal.text("mealType")] ?: "食事"
    val time = meal.text("time")
    Panel {
        if (!todaySection) {
            Actions {
                Caption(meal.date.label())
                if (meal.date == s.today) Tag("今日")
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tag(type)
            Text(time, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            if (meal.number("calories").isNotEmpty()) Caption("${meal.number("calories")} kcal")
        }
        Text(meal.text("description"))
        if (meal.text("notes").isNotBlank()) Caption("メモ　${meal.text("notes")}")
        EntryActions(s, meal, "${meal.date.label()} $time の$type", edit)
    }
}

@Composable
private fun MealEditor(s: Session, target: EditTarget, meal: LogEntry?, close: () -> Unit) {
    val oldDescription = meal?.text("description").orEmpty()
    val oldNotes = meal?.text("notes").orEmpty()
    val initialType = meal?.text("mealType") ?: "breakfast"
    val initialTime = rememberSaveable { meal?.text("time") ?: s.actionNow().format(hhmm) }
    val (type, setType) = rememberSaveable { mutableStateOf(initialType) }
    val (time, setTime) = rememberSaveable { mutableStateOf(initialTime) }
    val (description, setDescription) = rememberSaveable { mutableStateOf(oldDescription) }
    val (notes, setNotes) = rememberSaveable { mutableStateOf(oldNotes) }
    RecordEditor(
        s, if (target.ref == null) "食事を追加" else "食事を編集", close,
        change = { today -> saveMeal(target.day ?: today, type, time, description, notes, target.ref) },
        dirty = description != oldDescription || notes != oldNotes || type != initialType || time != initialTime,
    ) {
        Text((target.day ?: s.today).label(), style = MaterialTheme.typography.titleMedium)
        ChoiceRow(mealTypes, type, setType)
        MealTime(time, setTime)
        Field("食事内容", description, setDescription, multiline = true)
        Field("メモ（任意）", notes, setNotes, multiline = true)
    }
}

@Composable
private fun MealTime(time: String, change: (String) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
        Text("時刻　$time", fontWeight = FontWeight.Bold)
    }
    if (open) {
        val context = LocalContext.current
        DisposableEffect(context) {
            val initial = runCatching { LocalTime.parse(time) }.getOrDefault(LocalTime.NOON)
            val picker = TimePickerDialog(
                context, { _, hour, minute -> change(LocalTime.of(hour, minute).format(hhmm)) },
                initial.hour, initial.minute, true,
            )
            picker.setOnDismissListener { open = false }
            picker.show()
            onDispose {
                picker.setOnDismissListener(null)
                picker.dismiss()
            }
        }
    }
}
