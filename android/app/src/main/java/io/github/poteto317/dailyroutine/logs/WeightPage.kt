package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.util.Locale

internal fun weightLabel(kg: Double) = String.format(Locale.JAPAN, "%.1f kg", kg)

@Composable
internal fun WeightPage(s: Session, entries: List<LogEntry>) {
    val points = remember(entries) { weightPoints(entries) }
    val today = entries.indexOfFirst { it.date == s.today }
    val record = entries.getOrNull(today)
    var editor by rememberSaveable { mutableStateOf<EditTarget?>(null) }
    var limit by rememberSaveable { mutableIntStateOf(30) }
    LogList {
        item {
            Lead(
                if (record == null) "今日の体重" else weightLabel(points[today].kg),
                s.today.label(),
            ) {
                if (record == null) {
                    Text("まだ今日の記録はありません。")
                    Action("体重を記録") { editor = EditTarget() }
                } else {
                    points[today].change?.let { Text("前回比　${changeText(it)}") }
                    if (record.text("notes").isNotBlank()) Text(record.text("notes"))
                    UpdatedAt(record)
                    Actions {
                        Action("編集") { editor = EditTarget(record.ref, day = null) }
                        DeleteAction(s, "今日の体重", "${record.date.label()}の体重記録を削除します。") {
                            deleteLog(record.ref)
                        }
                    }
                }
            }
        }
        if (points.isNotEmpty()) item { WeightTrend(points) }
        item { SectionTitle("記録履歴", "新しい順　·　${entries.size}件") }
        if (entries.isEmpty()) item { Panel { Caption("体重を記録すると、推移と前回比を確認できます。") } }
        itemsIndexed(entries.take(limit)) { index, entry ->
            Panel {
                Actions {
                    Caption(entry.date.label())
                    if (entry.date == s.today) Tag("今日")
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(weightLabel(points[index].kg), style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold)
                    points[index].change?.let { change ->
                        Text(
                            "前回比 ${changeText(change)}",
                            color = when {
                                change > 0 -> MaterialTheme.colorScheme.tertiary
                                change < 0 -> MaterialTheme.colorScheme.secondary
                                else -> MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            style = MaterialTheme.typography.titleSmall,
                        )
                    }
                }
                if (entry.text("notes").isNotBlank()) Text(entry.text("notes"))
                EntryActions(s, entry, "${entry.date.label()}の体重記録") { editor = EditTarget(entry.ref) }
            }
        }
        if (entries.size > limit) item { Secondary("さらに表示") { limit += 30 } }
    }
    editor?.let { target ->
        val original = target.original(entries)
        val oldKg = original?.number("weight").orEmpty()
        val oldNotes = original?.text("notes").orEmpty()
        val (kg, setKg) = rememberSaveable { mutableStateOf(oldKg) }
        val (notes, setNotes) = rememberSaveable { mutableStateOf(oldNotes) }
        RecordEditor(
            s, "体重記録", { editor = null },
            change = { today ->
                val date = target.day ?: today
                saveWeight(date, kg, notes, target.ref?.takeIf { it.date == date })
            },
            dirty = kg != oldKg || notes != oldNotes,
        ) {
            Text((target.day ?: s.today).label(), style = MaterialTheme.typography.titleMedium)
            Field("体重（kg）", kg, setKg, numeric = true)
            Field("メモ（任意）", notes, setNotes, multiline = true)
        }
    }
}
