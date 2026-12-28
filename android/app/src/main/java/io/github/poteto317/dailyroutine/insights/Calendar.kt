package io.github.poteto317.dailyroutine.insights

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.ui.graphics.Color
import io.github.poteto317.dailyroutine.routine.categories
import io.github.poteto317.dailyroutine.routine.dayNames

@Composable
internal fun CalendarGrid(days: List<Day>, today: LocalDate, selected: LocalDate?, onSelect: (LocalDate) -> Unit) {
    val padding = days.first().date.dayOfWeek.value % 7
    val colors = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.padding(vertical = 4.dp)) {
            dayNames.take(7).forEachIndexed { i, name ->
                Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    Text(name, color = if (i == 0 || i == 6) colors.error else colors.onSurfaceVariant,
                        style = MaterialTheme.typography.labelLarge)
                }
            }
        }
        repeat((days.size + padding + 6) / 7) { row ->
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                repeat(7) { col ->
                    val item = days.getOrNull(row * 7 + col - padding)
                    if (item == null) Spacer(Modifier.weight(1f)) else DayCell(
                        item, item.date == today, item.date == selected, Modifier.weight(1f).fillMaxHeight(),
                    ) { onSelect(item.date) }
                }
            }
        }
        FlowRow(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Legend(colors.secondary, "全て完了")
            Legend(colors.tertiary, "一部完了")
            Legend(colors.outline, "未完了")
            Legend(colors.primary, "集中回数")
        }
    }
}

@Composable
private fun Legend(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        Box(Modifier.size(8.dp).background(color, CircleShape))
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun DayCell(day: Day, today: Boolean, chosen: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    val info = buildString {
        append(shortDate.format(day.date))
        if (today) append(" 今日")
        if (day.holiday) append(" 祝日")
        if (day.total > 0) append(" ${day.total}件中${day.done}件完了")
        if (day.focus > 0) append(" 集中${day.focus}回")
    }
    Surface(
        modifier = modifier.heightIn(min = 68.dp),
        shape = MaterialTheme.shapes.small,
        color = when {
            chosen -> colors.primaryContainer
            day.future -> Color.Transparent
            else -> colors.surface
        },
        border = if (today || chosen) BorderStroke(if (chosen) 2.dp else 1.dp, colors.primary) else null,
    ) {
        Column(
            Modifier.fillMaxSize().clickable(enabled = !day.future, role = Role.Button, onClick = onClick)
                .clearAndSetSemantics {
                    contentDescription = info
                    selected = chosen
                    if (day.future) disabled()
                }
                .padding(vertical = 5.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(day.date.dayOfMonth.toString(), style = MaterialTheme.typography.labelLarge,
                fontWeight = if (today) FontWeight.ExtraBold else FontWeight.Medium,
                color = when {
                    day.future -> colors.outline
                    day.holiday || day.weekend -> colors.error
                    today -> colors.primary
                    else -> colors.onSurface
                })
            if (day.total > 0) {
                val color = when (day.done) {
                    0 -> colors.onSurfaceVariant
                    day.total -> colors.secondary
                    else -> colors.tertiary
                }
                Text("${day.done}/${day.total}", style = MaterialTheme.typography.labelSmall, color = color)
            }
            if (day.focus > 0) {
                Text("● ${day.focus}", style = MaterialTheme.typography.labelSmall, color = colors.primary)
            }
        }
    }
}

@Composable
internal fun DayDetail(day: Day) {
    Panel(shortDate.format(day.date)) {
        if (day.focus > 0) Caption("ポモドーロ ${day.focus}回")
        when {
            !day.recorded -> Caption("この日の記録はありません")
            day.total == 0 -> Caption("この日のルーティンはありません")
            else -> {
                Text("達成率 ${percent(day.rate)}  ·  ${day.done} / ${day.total} 完了", color = MaterialTheme.colorScheme.primary)
                val completed = day.completed.toSet()
                day.entries.forEach { entry ->
                    val done = entry.optString("id") in completed
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(if (done) "✓" else "○", Modifier.semantics {
                            contentDescription = if (done) "完了" else "未完了"
                        }, color = if (done) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.outline)
                        Column(Modifier.weight(1f)) {
                            Text(entry.optString("title"), fontWeight = FontWeight.Medium)
                            Caption(listOfNotNull(entry.optString("startTime").ifBlank { null },
                                categories[entry.optString("category")]).joinToString("  ·  "))
                        }
                    }
                }
            }
        }
    }
}
