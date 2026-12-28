package io.github.poteto317.dailyroutine.insights

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import io.github.poteto317.dailyroutine.routine.categoryColor
import io.github.poteto317.dailyroutine.routine.dayNames

@Composable
internal fun Summary(stats: Stats, weekly: Boolean) {
    Panel(if (weekly) "週平均達成率" else "月平均達成率") {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(percent(stats.average), color = MaterialTheme.colorScheme.primary,
                style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Bold)
            Text("${stats.completed} / ${stats.total} 完了", Modifier.align(Alignment.CenterVertically),
                style = MaterialTheme.typography.titleSmall)
        }
        LinearProgressIndicator({ (stats.average / 100).toFloat().coerceIn(0f, 1f) }, Modifier.fillMaxWidth())
        if (!weekly) {
            listOf("最高達成日" to stats.best, "最低達成日" to stats.worst).forEach { (label, day) ->
                Caption("$label　" + (day?.let { "${shortDate.format(it.date)}  ${percent(it.rate)}" } ?: "データなし"))
            }
        }
    }
}

@Composable
internal fun GoalList(goals: List<GoalProgress>) {
    Panel("週間目標") {
        if (goals.isEmpty()) Caption("この週に設定された週間目標はありません")
        goals.forEachIndexed { index, goal ->
            if (index > 0) HorizontalDivider()
            Text(goal.title, fontWeight = FontWeight.SemiBold)
            val reached = goal.done >= goal.target
            val accent = if (reached) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.primary
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("${goal.done} / ${goal.target}回")
                Text(if (reached) "✓ 達成" else "あと${goal.target - goal.done}回", color = accent)
            }
            LinearProgressIndicator(
                { (goal.done.toFloat() / goal.target).coerceAtMost(1f) },
                Modifier.fillMaxWidth().semantics { contentDescription = "${goal.title}の進捗" }, color = accent,
            )
            Caption("連続達成　現在 ${goal.current}週　最長 ${goal.longest}週")
        }
    }
}

@Composable
internal fun CategoryChart(categories: List<Category>) {
    Panel("カテゴリ別達成状況") {
        if (categories.isEmpty()) {
            Caption("カテゴリ別のデータがありません")
            return@Panel
        }
        val colors = categories.map { categoryColor(it.key) }
        val total = categories.sumOf { it.rate }
        val track = MaterialTheme.colorScheme.surfaceVariant
        Box(Modifier.fillMaxWidth().padding(vertical = 6.dp), contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(148.dp)) {
                val stroke = 19.dp.toPx()
                drawCircle(track, (size.width - stroke) / 2, style = Stroke(stroke))
                if (total > 0) {
                    var start = -90f
                    categories.forEachIndexed { i, item ->
                        val sweep = (item.rate / total * 360).toFloat()
                        drawArc(colors[i], start, sweep, false, Offset(stroke / 2, stroke / 2),
                            Size(size.width - stroke, size.height - stroke), style = Stroke(stroke))
                        start += sweep
                    }
                }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(categories.size.toString(), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                Text("カテゴリ", style = MaterialTheme.typography.labelSmall)
            }
        }
        categories.forEachIndexed { i, item ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(10.dp).background(colors[i], CircleShape))
                Column(Modifier.weight(1f)) {
                    Text(item.label, fontWeight = FontWeight.SemiBold)
                    Caption("${item.done} / ${item.total} 完了")
                }
                Text(percent(item.rate), fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
internal fun DailyGraph(stats: Stats, today: LocalDate, weekly: Boolean) {
    val days = stats.days
    var selected by rememberSaveable(days.first().date, weekly) {
        mutableIntStateOf(days.indexOfFirst { it.date == today }.coerceAtLeast(0))
    }
    Panel("日別の達成率") {
        val colors = MaterialTheme.colorScheme
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("100%", style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceVariant)
            Canvas(
                Modifier.fillMaxWidth().height(130.dp).semantics {
                    contentDescription = "日別の達成率。下のボタンで日付を選択できます"
                }.pointerInput(days.size) {
                    detectTapGestures { point ->
                        selected = (point.x / size.width * days.size).toInt().coerceIn(days.indices)
                    }
                },
            ) {
                val step = size.width / days.size
                val positions = days.mapIndexed { i, day ->
                    Offset((i + .5f) * step, size.height * (1f - (day.rate / 100).toFloat().coerceIn(0f, 1f)))
                }
                for (line in 0..4) {
                    val y = line * size.height / 4
                    drawLine(colors.outlineVariant, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
                }
                if (weekly) {
                    val width = step * .62f
                    positions.forEachIndexed { i, p ->
                        drawRoundRect(
                            if (i == selected) colors.primary else colors.secondary,
                            Offset(p.x - width / 2, p.y), Size(width, size.height - p.y),
                            CornerRadius(minOf(width / 4, (size.height - p.y) / 2)),
                        )
                    }
                } else {
                    val curve = Path().apply {
                        moveTo(positions.first().x, positions.first().y)
                        positions.drop(1).forEach { lineTo(it.x, it.y) }
                    }
                    drawPath(curve, colors.primary, style = Stroke(2.dp.toPx(), join = StrokeJoin.Round))
                    curve.lineTo(positions.last().x, size.height)
                    curve.lineTo(positions.first().x, size.height)
                    curve.close()
                    drawPath(curve, Brush.verticalGradient(listOf(colors.primary.copy(alpha = .28f), Color.Transparent)))
                }
                val focus = positions[selected]
                drawLine(colors.primary, Offset(focus.x, 0f), Offset(focus.x, size.height), 1.dp.toPx())
                drawCircle(colors.primary, 5.dp.toPx(), focus)
                drawCircle(colors.surface, 2.dp.toPx(), focus)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                val ticks = if (weekly) days else days.filter { it.date.dayOfMonth % 5 == 1 || it == days.last() }
                for (day in ticks) {
                    Text(if (weekly) dayNames[day.date.dayOfWeek.value % 7] else day.date.dayOfMonth.toString(),
                        modifier = if (weekly) Modifier.weight(1f) else Modifier, textAlign = TextAlign.Center,
                        style = MaterialTheme.typography.labelMedium,
                        color = if (day.weekend || day.holiday) colors.error else colors.onSurfaceVariant)
                }
            }
        }
        val day = days[selected]
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            IconButton(enabled = selected > 0, onClick = { selected-- },
                modifier = Modifier.semantics { contentDescription = "前の日" }) { Text("‹") }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(shortDate.format(day.date), fontWeight = FontWeight.Bold)
                Caption(if (day.total == 0) "予定なし" else "${percent(day.rate)}　${day.done} / ${day.total} 完了")
            }
            IconButton(enabled = selected < days.lastIndex, onClick = { selected++ },
                modifier = Modifier.semantics { contentDescription = "次の日" }) { Text("›") }
        }
    }
}
