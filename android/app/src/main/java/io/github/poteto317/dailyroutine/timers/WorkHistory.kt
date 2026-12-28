package io.github.poteto317.dailyroutine.timers

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToLong
import org.json.JSONObject

private val day = DateTimeFormatter.ofPattern("M/d", Locale.JAPAN)
private val time = DateTimeFormatter.ofPattern("HH:mm", Locale.JAPAN)
private val dayTime = DateTimeFormatter.ofPattern("M/d HH:mm", Locale.JAPAN)

private fun timeRange(item: JSONObject): String {
    val start = item.workDate("startTime") ?: return ""
    val end = item.workDate("endTime") ?: return start.format(time)
    val pattern = if (start.toLocalDate() == end.toLocalDate()) time else dayTime
    return "${start.format(pattern)} 〜 ${end.format(pattern)}"
}

private fun WorkStats.summary() =
    "$count 回　ベスト ${clockText(best)}　平均 ${clockText(average.roundToLong())}"

@Composable
internal fun TemplateInsights(stats: WorkStats, seconds: Long) {
    val colors = MaterialTheme.colorScheme
    Column(
        Modifier.fillMaxWidth().background(colors.surfaceContainerLow, MaterialTheme.shapes.small).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        Text("これまでの記録", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
        Caption(stats.summary())
        Text("今回　${clockText(seconds)}", fontWeight = FontWeight.SemiBold, color = colors.primary)
        stats.hint(seconds)?.let { Text(it, color = colors.secondary, style = MaterialTheme.typography.bodyMedium) }
        HorizontalDivider(color = colors.outlineVariant)
        for (record in stats.recent) {
            val date = record.workDate("createdAt")?.format(day).orEmpty()
            val duration = clockText(record.workDuration())
            Caption("$date　$duration　${record.workText("notes")}".trim())
        }
    }
}

@Composable
internal fun WorkHistory(s: Session, book: WorkBook) {
    var selected by rememberSaveable { mutableStateOf<String?>(null) }
    val date = selected?.let { LocalDate.parse(it) } ?: s.today
    val today = date == s.today
    val rows = book.on(date.toString())
    var limit by rememberSaveable(date) { mutableIntStateOf(15) }
    var deletion by remember { mutableStateOf<Pair<String, JSONObject>?>(null) }
    Panel(if (today) "今日の作業履歴" else "作業履歴") {
        DateBar(date) { selected = if (it == s.today) null else it.toString() }
        if (!today) {
            Caption("${rows.size} セッション　合計 ${clockText(rows.sumOf { it.workDuration() })}")
            Secondary("今日に戻る") { selected = null }
        }
        if (rows.isEmpty()) Caption("この日の作業記録はありません。")
        rows.take(limit).forEach { item ->
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            WorkRow(item, book.stats[item.workText("workTemplateId")]) {
                deletion = date.toString() to item
            }
        }
        if (rows.size > limit) Secondary("さらに表示") { limit += 15 }
    }
    deletion?.let { (key, record) ->
        Confirm(
            "作業記録を削除しますか？", "$key  ${timeRange(record)}\n${record.workText("workName")}",
            { deletion = null },
        ) {
            s.save({ deleteWork(this, key, record) }, { deletion = null }, { deletion = null; s.message(it) })
        }
    }
}

@Composable
private fun WorkRow(item: JSONObject, stats: WorkStats?, remove: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val name = item.workText("workName")
    val mood = moods.firstOrNull { it.value == item.workText("mood") }
    val badge = stats?.badge(item)
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(name, modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            TextButton(
                onClick = remove,
                modifier = Modifier.semantics { contentDescription = "「$name」の記録を削除" },
            ) { Text("削除", color = colors.error) }
        }
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(clockText(item.workDuration()), fontWeight = FontWeight.Bold, color = colors.primary)
            if (mood != null) Text("${mood.emoji}  ${mood.label}", style = MaterialTheme.typography.bodyMedium)
            if (badge != null) Text(badge, color = colors.secondary, fontWeight = FontWeight.Bold)
        }
        timeRange(item).takeIf { it.isNotBlank() }?.let { Caption(it) }
        if (stats != null && stats.count > 1) Caption(stats.summary())
        val notes = item.workText("notes")
        if (notes.isNotBlank()) Text(
            notes, style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.fillMaxWidth().background(colors.surfaceContainerLow, MaterialTheme.shapes.small)
                .padding(10.dp),
        )
    }
}
