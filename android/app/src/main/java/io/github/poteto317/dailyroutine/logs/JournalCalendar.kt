package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.Secondary
import java.time.LocalDate
import java.time.YearMonth

@Composable
internal fun JournalCalendar(
    month: YearMonth,
    current: YearMonth,
    marked: Set<LocalDate>,
    selected: LocalDate?,
    onMonth: (YearMonth) -> Unit,
    onSelect: (LocalDate) -> Unit,
) {
    Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
        Column(Modifier.padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Secondary("前の月", month > YearMonth.of(1, 1)) { onMonth(month.minusMonths(1)) }
                Text(
                    "${month.year}年${month.monthValue}月",
                    Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                    textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Secondary("次の月", month < current) { onMonth(month.plusMonths(1)) }
            }
            val first = month.atDay(1).weekStart()
            val weeks = ((month.atDay(1).dayOfWeek.value - 1) + month.lengthOfMonth() + 6) / 7
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                // 7列 × 48dp を確保。幅が足りる端末では親の縦スクロールだけを使う。
                val grid = if (maxWidth < 336.dp) {
                    Modifier.horizontalScroll(rememberScrollState()).width(336.dp)
                } else Modifier.fillMaxWidth()
                Column(grid) {
                    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                        for (day in "月火水木金土日") {
                            Text(day.toString(), Modifier.weight(1f), textAlign = TextAlign.Center,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    repeat(weeks) { week ->
                        Row(Modifier.fillMaxWidth()) {
                            repeat(7) { index ->
                                val date = first.plusDays(week * 7L + index)
                                val cell = Modifier.weight(1f).heightIn(min = 48.dp)
                                if (YearMonth.from(date) != month) Spacer(cell)
                                else JournalDay(date, date in marked, date == selected, cell, onSelect)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun JournalDay(
    date: LocalDate,
    hasEntries: Boolean,
    selected: Boolean,
    modifier: Modifier,
    onSelect: (LocalDate) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val color = when {
        selected -> colors.onPrimary
        hasEntries -> colors.primary
        else -> colors.onSurfaceVariant
    }
    val surface = if (selected) colors.primary else Color.Transparent
    val choice = if (!hasEntries) Modifier.clearAndSetSemantics {} else {
        Modifier.selectable(selected, role = Role.Button) { onSelect(date) }
            .semantics { contentDescription = "${date.label()}の記録を表示" }
    }
    Column(
        modifier.clip(MaterialTheme.shapes.small).background(surface).then(choice),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(date.dayOfMonth.toString(), color = color, style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (hasEntries) FontWeight.Bold else FontWeight.Normal)
        Box(Modifier.size(5.dp).background(if (hasEntries) color else Color.Transparent, CircleShape))
    }
}
