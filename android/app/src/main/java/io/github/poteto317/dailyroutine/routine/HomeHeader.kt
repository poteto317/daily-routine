package io.github.poteto317.dailyroutine.routine

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.poteto317.dailyroutine.core.isHoliday
import io.github.poteto317.dailyroutine.ui.Action
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

private val dateFormat = DateTimeFormatter.ofPattern("yyyy年M月d日（E）", Locale.JAPAN)

@Composable
internal fun ProgressCard(today: LocalDate, progress: DayProgress) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < .4f
    val background = if (dark) listOf(Color(0xFF1D3377), Color(0xFF184F72))
        else listOf(Color(0xFF3047AE), Color(0xFF315DCA), Color(0xFF136F92))
    val detail = Color(0xFFE5EEFF)
    Box(
        Modifier.fillMaxWidth().clip(MaterialTheme.shapes.large)
            .background(Brush.linearGradient(background)),
    ) {
        Canvas(Modifier.matchParentSize()) {
            val origin = Offset(size.width - 67.dp.toPx(), size.height / 2f)
            drawCircle(Color.White.copy(.055f), 91.dp.toPx(), origin)
            drawCircle(Color.White.copy(.055f), 67.dp.toPx(), origin)
        }
        Row(
            Modifier.fillMaxWidth().padding(start = 21.dp, end = 17.dp, top = 18.dp, bottom = 18.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                val date = today.format(dateFormat) + if (isHoliday(today)) "  祝日" else ""
                Text(date, color = detail, style = MaterialTheme.typography.labelLarge)
                Text("今日の進捗", color = Color.White, style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
                Text("${progress.completedMinutes} / ${progress.totalMinutes} 分  ・  ${progress.completedCount} / ${progress.count} 件",
                    color = detail, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
            }
            ProgressRing(progress.fraction)
        }
    }
}

@Composable
private fun ProgressRing(fraction: Float) {
    val shown by animateFloatAsState(fraction, label = "今日の進捗")
    val percent = (fraction * 100).roundToInt()
    val scale = LocalDensity.current.fontScale
    Box(Modifier.size(98.dp).clearAndSetSemantics {
        contentDescription = "今日の達成率 $percent パーセント"
        progressBarRangeInfo = ProgressBarRangeInfo(fraction, 0f..1f)
    }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize().padding(5.dp)) {
            val stroke = Stroke(8.dp.toPx(), cap = StrokeCap.Round)
            drawCircle(Color.White.copy(.23f), style = stroke)
            if (shown > 0f) drawArc(Color(0xFF82F4DE), -90f, shown * 360f, false, style = stroke)
        }
        Text("$percent%", color = Color.White, fontSize = (24 / scale.coerceAtLeast(1f)).sp,
            fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

@Composable
private fun rememberSelectedStrip(index: Int, date: LocalDate? = null): LazyListState {
    val state = rememberLazyListState()
    LaunchedEffect(index, date) {
        val info = state.layoutInfo
        val item = info.visibleItemsInfo.firstOrNull { it.index == index }
        if (index >= 0 && (index == 0 || item == null || item.offset < 0 || item.offset + item.size > info.viewportEndOffset)) {
            state.scrollToItem(index)
        }
    }
    return state
}

@Composable
internal fun DayStrip(today: LocalDate, selected: Int, onSelect: (Int) -> Unit) {
    val colors = MaterialTheme.colorScheme
    val days = orderedDays(today)
    val state = rememberSelectedStrip(days.indexOf(selected), today)
    Surface(
        color = colors.surface, shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, colors.outlineVariant),
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth().padding(3.dp)) {
            val itemWidth = maxOf(48.dp, maxWidth / 8)
            LazyRow(Modifier.selectableGroup(), state = state) {
                items(days, key = { it }) { day ->
                    val current = day == routineDay(today)
                    val chosen = day == selected
                    val color = when {
                        chosen -> colors.onPrimary
                        day == 0 || day == 7 -> colors.error
                        day == 6 -> colors.primary
                        else -> colors.onSurface
                    }
                    Box(
                        Modifier.width(itemWidth).heightIn(min = 48.dp).clip(MaterialTheme.shapes.small)
                            .background(if (chosen) colors.primary else Color.Transparent)
                            .selectable(chosen, role = Role.Tab) { onSelect(day) }
                            .semantics { contentDescription = (if (current) "今日、" else "") + dayName(day) },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(dayNames[day], color = color, fontWeight = FontWeight.SemiBold,
                            style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(vertical = 10.dp))
                        if (current) Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 5.dp)
                            .size(4.dp).background(if (chosen) colors.onPrimary else colors.primary, CircleShape))
                    }
                }
            }
        }
    }
}

@Composable
internal fun CategoryStrip(selected: String, onSelect: (String) -> Unit) {
    val choices = listOf("all") + categories.keys
    val state = rememberSelectedStrip(choices.indexOf(selected))
    LazyRow(Modifier.fillMaxWidth().selectableGroup(), state = state, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        items(choices, key = { it }) { value ->
            Option(categories[value] ?: "すべて", value == selected,
                dot = if (value == "all") null else categoryColor(value)) { onSelect(value) }
        }
    }
}

@Composable
internal fun ModeBar(
    day: Int, today: LocalDate, editing: Boolean, onEditMode: (Boolean) -> Unit, add: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    FlowRow(
        Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Box(Modifier.heightIn(min = 48.dp).padding(end = 8.dp), contentAlignment = Alignment.CenterStart) {
            Text((if (day == routineDay(today)) "今日" else dayName(day)) + "の予定",
                Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.clip(CircleShape).background(colors.surfaceContainerHighest).selectableGroup()) {
                for (mode in listOf(false, true)) {
                    val selected = mode == editing
                    Box(
                        Modifier.clip(CircleShape).selectable(selected, role = Role.RadioButton) { onEditMode(mode) }
                            .defaultMinSize(minWidth = 58.dp, minHeight = 48.dp).padding(4.dp)
                            .background(if (selected) colors.surface else Color.Transparent, CircleShape)
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(if (mode) "編集" else "閲覧", style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold, color = if (selected) colors.primary else colors.onSurfaceVariant)
                    }
                }
            }
            if (editing) {
                FilledIconButton(onClick = add, modifier = Modifier.size(48.dp).semantics {
                    contentDescription = "ルーティンを追加"
                }) {
                    val ink = LocalContentColor.current
                    Canvas(Modifier.size(21.dp)) {
                        drawLine(ink, Offset(0f, center.y), Offset(size.width, center.y), 2.4.dp.toPx(), StrokeCap.Round)
                        drawLine(ink, Offset(center.x, 0f), Offset(center.x, size.height), 2.4.dp.toPx(), StrokeCap.Round)
                    }
                }
            }
        }
    }
}

@Composable
internal fun RoutineEmpty(
    first: Boolean, filtered: Boolean, day: Int, editing: Boolean,
    add: () -> Unit, clearFilter: () -> Unit, enableEdit: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Surface(color = colors.surface, shape = MaterialTheme.shapes.large, border = BorderStroke(1.dp, colors.outlineVariant)) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Canvas(Modifier.size(76.dp)) {
                val d = size.width / 76f
                drawCircle(colors.primaryContainer)
                drawRoundRect(colors.surface, Offset(16*d, 18*d), Size(44*d, 42*d), CornerRadius(9*d))
                drawRoundRect(colors.primary, Offset(16*d, 18*d), Size(44*d, 42*d), CornerRadius(9*d),
                    style = Stroke(2.5f*d))
                drawLine(colors.primary, Offset(16*d, 30*d), Offset(60*d, 30*d), 2.5f*d)
                for (x in listOf(27*d, 49*d)) {
                    drawLine(colors.primary, Offset(x, 14*d), Offset(x, 22*d), 3.5f*d, StrokeCap.Round)
                }
                drawLine(colors.secondary, Offset(29*d, 44*d), Offset(36*d, 50*d), 4*d, StrokeCap.Round)
                drawLine(colors.secondary, Offset(36*d, 50*d), Offset(47*d, 39*d), 4*d, StrokeCap.Round)
            }
            val title = when {
                first -> "まだルーティンが登録されていません"
                filtered -> "このカテゴリのルーティンはありません"
                else -> "${dayName(day)}にはルーティンがありません"
            }
            Text(title, textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold)
            when {
                filtered -> Action("すべてのカテゴリを表示", onClick = clearFilter)
                !editing -> Action("編集モードに切り替え", onClick = enableEdit)
                first -> Action("最初のルーティンを追加", onClick = add)
                else -> Action("ルーティンを追加", onClick = add)
            }
        }
    }
}
