package io.github.poteto317.dailyroutine.insights

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import org.json.JSONObject
import io.github.poteto317.dailyroutine.core.Session
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun CalendarScreen(s: Session) = Calendar(s.data, s.today)

@Composable
fun StatisticsScreen(s: Session) = Statistics(s.data, s.today)

internal val shortDate: DateTimeFormatter = DateTimeFormatter.ofPattern("M月d日（E）", Locale.JAPAN)
private val monthTitle = DateTimeFormatter.ofPattern("yyyy年M月", Locale.JAPAN)

@Composable
internal fun PeriodBar(
    date: LocalDate, week: Boolean, reset: String, today: LocalDate,
    onChange: (LocalDate) -> Unit,
) {
    val unit = if (week) "週" else "月"
    val title = if (week) {
        val start = date.monday()
        val end = start.plusDays(6)
        "${start.year}年 ${start.monthValue}/${start.dayOfMonth} 〜 ${end.monthValue}/${end.dayOfMonth}"
    } else monthTitle.format(date)
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        IconButton(
            onClick = { onChange(if (week) date.minusWeeks(1) else date.minusMonths(1)) },
            modifier = Modifier.semantics { contentDescription = "前の$unit" },
        ) { Text("‹", style = MaterialTheme.typography.headlineMedium) }
        Text(title, Modifier.weight(1f).semantics { heading() }, textAlign = TextAlign.Center,
            style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        IconButton(
            onClick = { onChange(if (week) date.plusWeeks(1) else date.plusMonths(1)) },
            modifier = Modifier.semantics { contentDescription = "次の$unit" },
        ) { Text("›", style = MaterialTheme.typography.headlineMedium) }
        TextButton(onClick = { onChange(today) }) { Text(reset) }
    }
}

@Composable
internal fun Calendar(data: JSONObject, today: LocalDate) {
    var date by rememberSaveable(today) { mutableStateOf(today) }
    var selection by rememberSaveable(today) { mutableStateOf<LocalDate?>(null) }
    val days = remember(data, date, today) { stats(data, date, today, Mode.MONTH).days }
    Page {
        PeriodBar(date, false, "今日", today) {
            date = it
            selection = if (it == today) today else null
        }
        CalendarGrid(days, today, selection) { selection = if (it == selection) null else it }
        days.firstOrNull { it.date == selection }?.let { DayDetail(it) }
            ?: Caption("日付をタップすると、その日のルーティンと達成率を確認できます。")
    }
}

@Composable
internal fun Statistics(data: JSONObject, today: LocalDate) {
    var mode by rememberSaveable { mutableStateOf(Mode.WEEK) }
    var week by rememberSaveable(today) { mutableStateOf(today) }
    var month by rememberSaveable(today) { mutableStateOf(today) }
    val weekly = mode == Mode.WEEK
    val date = if (weekly) week else month
    val stats = remember(data, date, mode, today) { stats(data, date, today, mode) }
    Page {
        Actions {
            for (item in Mode.entries) {
                FilterChip(selected = mode == item, onClick = { mode = item }, label = { Text(item.label) })
            }
        }
        PeriodBar(date, weekly, if (weekly) "今週" else "今月", today) {
            if (weekly) week = it else month = it
        }
        if (mode == Mode.CATEGORY) {
            CategoryChart(stats.categories)
        } else {
            Summary(stats, weekly)
            DailyGraph(stats, today, weekly)
            if (weekly) GoalList(remember(data, week, today) { goals(data, week, today) })
        }
    }
}
