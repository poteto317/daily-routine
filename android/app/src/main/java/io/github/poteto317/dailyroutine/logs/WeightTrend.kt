package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import kotlin.math.abs

@Composable
internal fun WeightTrend(history: List<WeightPoint>) {
    var count by rememberSaveable { mutableIntStateOf(30) }
    var selectedDate by rememberSaveable { mutableStateOf<LocalDate?>(null) }
    val series = remember(history, count) { history.take(count).reversed() }
    val selected = series.firstOrNull { it.date == selectedDate } ?: series.last()
    val low = series.minOf { it.kg }
    val high = series.maxOf { it.kg }
    val average = series.sumOf { it.kg / series.size }
    Panel("体重の推移") {
        if (history.size > 7) {
            ChoiceRow(mapOf("7" to "7件", "30" to "30件", "90" to "90件"), count.toString()) {
                count = it.toInt()
                selectedDate = null
            }
        }
        Text(
            "${selected.date.label()}　${weightLabel(selected.kg)}",
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold,
        )
        if (series.size == 1) {
            Caption("次の記録からグラフと前回比を表示します。")
        } else {
            WeightChart(series, low, high, selected) { selectedDate = it }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Caption(series.first().date.label(true))
                Caption(series.last().date.label(true))
            }
            Caption("グラフをタップすると記録を確認できます。")
            HorizontalDivider()
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                for ((label, value) in listOf("最小" to low, "平均" to average, "最大" to high)) {
                    Column(Modifier.padding(end = 6.dp)) {
                        Caption(label)
                        Text(weightLabel(value), fontWeight = FontWeight.SemiBold,
                            style = MaterialTheme.typography.titleMedium)
                    }
                }
            }
            Caption("期間中の変化　${changeText(series.last().kg - series.first().kg)}")
        }
    }
}

@Composable
private fun WeightChart(
    series: List<WeightPoint>,
    low: Double,
    high: Double,
    selected: WeightPoint,
    choose: (LocalDate) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val first = series.first().date.toEpochDay()
    val span = (series.last().date.toEpochDay() - first).coerceAtLeast(1)
    fun x(point: WeightPoint): Float = (point.date.toEpochDay() - first).toFloat() / span
    fun y(point: WeightPoint): Float = if (low == high) 0.5f else ((high - point.kg) / (high - low)).toFloat()
    Canvas(
        Modifier.fillMaxWidth().height(148.dp)
            .semantics {
                contentDescription = "体重の推移、${series.size}件。初回 ${weightLabel(series.first().kg)}、" +
                    "最新 ${weightLabel(series.last().kg)}。記録ごとの数値は下の履歴で確認できます。"
            }
            .pointerInput(series) {
                detectTapGestures { tap ->
                    val inset = 10.dp.toPx()
                    val target = (tap.x - inset) / (size.width - 2 * inset).coerceAtLeast(1f)
                    choose(series.minBy { abs(x(it) - target) }.date)
                }
            },
    ) {
        val inset = 10.dp.toPx()
        val width = (size.width - 2 * inset).coerceAtLeast(1f)
        val height = size.height - 2 * inset
        val points = series.map { Offset(inset + x(it) * width, inset + y(it) * height) }
        for (i in 0..4) {
            val h = inset + i * height / 4f
            drawLine(colors.outlineVariant, Offset(inset, h), Offset(size.width - inset, h), 1.dp.toPx())
        }
        val line = Path().apply {
            moveTo(points.first().x, points.first().y)
            points.drop(1).forEach { lineTo(it.x, it.y) }
        }
        val area = Path().apply {
            addPath(line)
            lineTo(points.last().x, size.height)
            lineTo(points.first().x, size.height)
            close()
        }
        drawPath(area, Brush.verticalGradient(listOf(colors.primary.copy(alpha = .24f), Color.Transparent)))
        drawPath(line, colors.primary, style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        if (series.size <= 30) points.forEach { drawCircle(colors.primary, 3.dp.toPx(), it) }
        val current = points[series.indexOf(selected)]
        drawCircle(colors.surface, 8.dp.toPx(), current)
        drawCircle(colors.secondary, 5.dp.toPx(), current)
    }
}
