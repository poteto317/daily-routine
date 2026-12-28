package io.github.poteto317.dailyroutine.weather

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

private val dateLabel = DateTimeFormatter.ofPattern("M/d（E）", Locale.JAPAN)
private val hourLabel = DateTimeFormatter.ofPattern("H:mm", Locale.JAPAN)
private fun Int?.unit(suffix: String): String = if (this == null) "—" else "$this$suffix"

@Composable
internal fun ForecastSections(data: Forecast, now: LocalDateTime) {
    val today = now.toLocalDate()
    var selection by rememberSaveable { mutableStateOf<LocalDate?>(null) }
    val selected = data.selected(selection, today)
    val hours = data.hoursFor(selected, now)
    val first = data.days.first()
    DaySummary(first, today)
    Panel("週間天気予報") {
        Caption("日付を選ぶと、その日の時間別予報が表示されます。")
        LazyRow(Modifier.fillMaxWidth().selectableGroup(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(data.days, key = { it.date.toString() }) { day ->
                DayCard(day, day.date == selected, day.date == today) { selection = day.date }
            }
        }
    }
    Panel("${selected.format(dateLabel)}の時間別予報") {
        if (hours.isEmpty()) Caption("この日の時間別予報はありません。")
        else {
            Caption(if (selected == today) "現在時刻から先の24時間" else "0時から23時まで")
            key(selected) {
                LazyRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(hours, key = { it.time.toString() }) { hour -> HourCard(hour, selected) }
                }
            }
        }
    }
}

@Composable
private fun DaySummary(day: Day, today: LocalDate) {
    val colors = MaterialTheme.colorScheme
    Surface(
        Modifier.fillMaxWidth(), color = colors.primaryContainer, contentColor = colors.onPrimaryContainer,
        shape = MaterialTheme.shapes.large,
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                if (day.date == today) "今日の天気" else day.date.format(dateLabel),
                Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                WeatherGlyph(day.sky, Modifier.size(64.dp))
                Column(Modifier.weight(1f)) {
                    Text(day.sky.label, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text(day.sky.description, style = MaterialTheme.typography.bodyMedium)
                }
            }
            HorizontalDivider(color = colors.onPrimaryContainer.copy(alpha = 0.18f))
            FlowRow(
                Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Metric("最高", day.high.unit("°C"))
                Metric("最低", day.low.unit("°C"))
                Metric("降水確率", day.rain.unit("%"))
            }
        }
    }
}

@Composable
private fun Metric(label: String, value: String) {
    Column(Modifier.padding(end = 8.dp).semantics(mergeDescendants = true) {}) {
        Text(label, style = MaterialTheme.typography.bodySmall)
        Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun DayCard(day: Day, selected: Boolean, today: Boolean, choose: () -> Unit) {
    val colors = MaterialTheme.colorScheme
    Surface(
        color = if (selected) colors.primaryContainer else colors.surface,
        contentColor = if (selected) colors.onPrimaryContainer else colors.onSurface,
        border = if (selected) BorderStroke(2.dp, colors.primary) else BorderStroke(1.dp, colors.outlineVariant),
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(
            Modifier.widthIn(min = 112.dp).selectable(selected, role = Role.RadioButton, onClick = choose)
                .padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(if (today) "今日" else day.date.format(dateLabel), fontWeight = FontWeight.Bold)
            WeatherGlyph(day.sky, Modifier.size(34.dp))
            Text(day.sky.label, style = MaterialTheme.typography.bodyMedium)
            Text(
                "${day.high.unit("°")} / ${day.low.unit("°")}",
                Modifier.clearAndSetSemantics { contentDescription = "最高${day.high.unit("度")}、最低${day.low.unit("度")}" },
                fontWeight = FontWeight.Bold,
            )
            Text("降水 ${day.rain.unit("%")}", style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun HourCard(hour: Hour, selected: LocalDate) {
    val time = (if (hour.time.toLocalDate() != selected) "翌 " else "") + hour.time.format(hourLabel)
    Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, shape = MaterialTheme.shapes.medium) {
        Column(
            Modifier.widthIn(min = 104.dp).padding(12.dp).semantics(mergeDescendants = true) {},
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Text(time, fontWeight = FontWeight.SemiBold)
            WeatherGlyph(hour.sky, Modifier.size(28.dp))
            Text(hour.sky.label, style = MaterialTheme.typography.bodySmall)
            Text(hour.temperature.unit("°C"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text("降水 ${hour.rain.unit("%")}", style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.primary)
            Text("湿度 ${hour.humidity.unit("%")}", style = MaterialTheme.typography.bodySmall)
            Text("風速 ${hour.wind.unit(" km/h")}", style = MaterialTheme.typography.bodySmall)
        }
    }
}
