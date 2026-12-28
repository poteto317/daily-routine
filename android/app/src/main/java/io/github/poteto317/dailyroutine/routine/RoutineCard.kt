package io.github.poteto317.dailyroutine.routine

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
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
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.Caption
import kotlin.math.roundToInt

@Composable
internal fun RoutineCard(
    row: RoutineRow, editing: Boolean, completed: Boolean, overdue: Boolean, swipe: String,
    onToggle: () -> Unit, onEdit: () -> Unit, onDelete: () -> Unit, handle: @Composable () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val accent = when {
        completed -> colors.secondary
        overdue -> colors.tertiary
        else -> colors.primary
    }
    val tint = when {
        completed -> colors.secondaryContainer
        overdue -> colors.tertiaryContainer
        else -> colors.surface
    }
    val status = when {
        completed -> "完了"
        overdue -> "開始時刻を過ぎています"
        else -> "未完了"
    }
    val fill = tint.copy(alpha = .48f).compositeOver(colors.surface)
    val border = if (completed || overdue) accent.copy(alpha = .35f) else colors.outlineVariant
    SwipeContainer(
        enabled = editing && swipe in setOf("edit", "delete"), delete = swipe == "delete",
        onSwipe = if (swipe == "delete") onDelete else onEdit,
    ) {
        Surface(
            color = fill, shape = MaterialTheme.shapes.large, border = BorderStroke(1.dp, border),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                handle()
                val action = if (editing) Modifier else Modifier.toggleable(
                    value = completed, role = Role.Checkbox,
                    onValueChange = { onToggle() },
                ).semantics { stateDescription = status }
                Row(Modifier.weight(1f).then(action).padding(horizontal = 4.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                            Text(row.startTime, color = accent, style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold)
                            Text("${row.duration}分", color = colors.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 2.dp))
                            if (completed || overdue) {
                                Text(if (completed) "完了" else "時間超過", color = accent,
                                    style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 3.dp))
                            }
                        }
                        Text(row.title, style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold, color = if (completed) accent else colors.onSurface)
                        if (row.description.isNotBlank()) Caption(row.description)
                        FlowRow(
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(8.dp).background(categoryColor(row.category), CircleShape))
                                Spacer(Modifier.width(5.dp))
                                Caption(categories.getValue(row.category))
                            }
                            row.goal?.let { Caption("週${it}回") }
                            if (row.notification > 0) Caption("${row.notification}分後に通知")
                        }
                    }
                    if (!editing) {
                        CompletionMark(completed)
                        Spacer(Modifier.width(8.dp))
                    }
                }
                if (editing) {
                    Column(Modifier.padding(end = 6.dp)) {
                        CardAction("「${row.title}」を編集", false, onEdit)
                        CardAction("「${row.title}」を削除", true, onDelete)
                    }
                }
            }
        }
    }
}

@Composable
private fun CompletionMark(checked: Boolean) {
    val colors = MaterialTheme.colorScheme
    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(30.dp)) {
            if (checked) {
                drawCircle(colors.secondary)
                val points = listOf(Offset(.25f, .5f), Offset(.43f, .68f), Offset(.77f, .33f))
                drawPoints(points.map { it * size.width }, PointMode.Polygon, colors.onSecondary,
                    strokeWidth = 2.8.dp.toPx(), cap = StrokeCap.Round)
            } else {
                drawCircle(colors.outline, radius = size.width / 2f - 1.dp.toPx(), style = Stroke(2.dp.toPx()))
            }
        }
    }
}

@Composable
private fun CardAction(label: String, delete: Boolean, action: () -> Unit) {
    val ink = if (delete) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
    IconButton(onClick = action, modifier = Modifier.size(48.dp).semantics { contentDescription = label }) {
        Canvas(Modifier.size(24.dp)) {
            val d = size.width / 24f
            val line = Stroke(1.8f * d, cap = StrokeCap.Round, join = StrokeJoin.Round)
            if (delete) {
                drawRoundRect(ink, Offset(5.5f * d, 6 * d), Size(13 * d, 15 * d), CornerRadius(2 * d), style = line)
                for (x in listOf(10 * d, 14 * d)) {
                    drawLine(ink, Offset(x, 10 * d), Offset(x, 17 * d), line.width, line.cap)
                }
                drawLine(ink, Offset(3 * d, 6 * d), Offset(21 * d, 6 * d), line.width, line.cap)
                drawLine(ink, Offset(9 * d, 3 * d), Offset(15 * d, 3 * d), line.width, line.cap)
            } else {
                val path = Path().apply {
                    moveTo(3 * d, 21 * d)
                    lineTo(4 * d, 16 * d)
                    lineTo(17 * d, 3 * d)
                    lineTo(21 * d, 7 * d)
                    lineTo(8 * d, 20 * d)
                    close()
                    moveTo(14 * d, 6 * d)
                    lineTo(18 * d, 10 * d)
                }
                drawPath(path, ink, style = line)
            }
        }
    }
}

@Composable
private fun SwipeContainer(
    enabled: Boolean, delete: Boolean, onSwipe: () -> Unit, content: @Composable () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val latest by rememberUpdatedState(onSwipe)
    val threshold = with(LocalDensity.current) { 76.dp.toPx() }
    var dragging by remember(enabled, delete) { mutableStateOf(false) }
    var offset by remember(enabled, delete) { mutableFloatStateOf(0f) }
    val shift by animateFloatAsState(offset, if (dragging) snap() else spring(), label = "スワイプ")
    val gesture = if (!enabled) Modifier else Modifier.pointerInput(delete, threshold) {
        fun reset() {
            offset = 0f
            dragging = false
        }
        detectHorizontalDragGestures(
            onDragStart = { dragging = true }, onDragCancel = { reset() },
            onDragEnd = {
                if (offset <= -threshold) latest()
                reset()
            },
        ) { change, amount ->
            change.consume()
            offset = (offset + amount).coerceIn(-threshold * 1.65f, 0f)
        }
    }
    Box(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.large).then(gesture)) {
        if (shift < 0f) {
            Box(
                Modifier.matchParentSize().background(if (delete) colors.error else colors.primary).padding(end = 22.dp),
                contentAlignment = Alignment.CenterEnd,
            ) {
                Text(if (delete) "削除" else "編集", color = if (delete) colors.onError else colors.onPrimary,
                    fontWeight = FontWeight.Bold)
            }
        }
        Box(Modifier.offset { IntOffset(shift.roundToInt(), 0) }) { content() }
    }
}
