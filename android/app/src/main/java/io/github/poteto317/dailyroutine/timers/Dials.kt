package io.github.poteto317.dailyroutine.timers

import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.notifications.canPost
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.delay

@Composable
internal fun PomodoroDial(s: Session, timer: Pomodoro?, total: Long) {
    val colors = MaterialTheme.colorScheme
    val phase = timer?.phase ?: Phase.FOCUS
    val accent = if (phase == Phase.FOCUS) colors.primary else colors.secondary
    val preset = phase.minutes(s.data) * 60_000L
    val active = timer?.takeIf { it.running || it.paused }
    val now = clockNow(s, timer?.due)
    val length = active?.length ?: preset
    val left = active?.left(now) ?: preset
    val seconds = (left + 999) / 1000
    val expired = left == 0L
    val status = when {
        expired -> "終了"
        timer?.running == true -> "計測中"
        timer?.paused == true -> "一時停止中"
        else -> "開始待ち"
    }
    val context = LocalContext.current

    fun apply(action: TimerAction) {
        val at = s.actionNow()
        s.editBoth { data, local -> controlPomodoro(data, local, at, action, timer) }
    }

    fun finish() {
        val at = s.actionNow()
        s.editBoth { data, local -> tickTimers(data, local, at) }
    }

    var retry by remember(timer?.due) { mutableStateOf(false) }
    var discard by remember(timer?.due) { mutableStateOf(false) }
    LaunchedEffect(timer?.due, expired) {
        if (!expired || !s.isCurrent()) return@LaunchedEffect
        finish()
        delay(1500)
        retry = true
    }
    var previous by remember(s.uid) { mutableStateOf<Pomodoro?>(null) }
    LaunchedEffect(timer) {
        val before = previous
        previous = timer
        if (s.isCurrent() && completedInView(before, timer, s.actionNow().millis()) &&
            s.local.optBoolean(TIMER_SOUND, true) &&
            (!s.local.optBoolean(TIMER_ALERTS, true) || !context.canPost())
        ) playCompletionTone()
    }
    if (discard && timer != null) {
        Confirm("今回の完了を記録せず停止しますか？", "過去の完了数は変更しません。", { discard = false }) {
            discard = false
            s.editLocal { discardFailedCompletion(this, timer) }
        }
    }

    Surface(
        modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large, color = colors.surface,
        border = BorderStroke(1.dp, colors.outlineVariant),
    ) {
        Column(
            Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                "今日の完了　$total 回", color = accent,
                modifier = Modifier.background(accent.copy(alpha = 0.09f), CircleShape)
                    .padding(horizontal = 16.dp, vertical = 7.dp),
                fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge,
            )
            BoxWithConstraints(
                Modifier.widthIn(max = 252.dp).fillMaxWidth().aspectRatio(1f), contentAlignment = Alignment.Center,
            ) {
                TimeRing(1f - left.toFloat() / length, accent)
                val scale = LocalDensity.current.fontScale.coerceAtLeast(1f)
                val clockSize = (maxWidth.value * 0.21f / scale).sp
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(phase.label, color = accent, fontWeight = FontWeight.Bold, fontSize = (18 / scale).sp,
                        lineHeight = (26 / scale).sp, modifier = Modifier.semantics { heading() })
                    Text(
                        minuteText(seconds), color = colors.onSurface, fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace, fontSize = clockSize, maxLines = 1,
                        modifier = Modifier.semantics { contentDescription = "残り${seconds / 60}分${seconds % 60}秒" },
                    )
                    Text(status, color = colors.onSurfaceVariant, fontSize = (14 / scale).sp, lineHeight = (22 / scale).sp)
                }
            }
            FlowRow(
                Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                when {
                    expired && retry -> {
                        Action("完了を再試行") { finish() }
                        Secondary("記録せず停止") { discard = true }
                    }
                    expired -> Action("保存中…", enabled = false) {}
                    timer?.running == true -> Action("一時停止") { apply(TimerAction.PAUSE) }
                    else -> Action(if (timer?.paused == true) "再開" else "スタート") { apply(TimerAction.START) }
                }
                if (!expired) Secondary("リセット", timer != null) { apply(TimerAction.RESET) }
                if (timer?.phase == Phase.FOCUS && !expired) Secondary("休憩へ") { apply(TimerAction.SKIP) }
            }
        }
    }
}

@Composable
private fun TimeRing(fraction: Float, accent: Color) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    Canvas(Modifier.fillMaxSize().semantics { progressBarRangeInfo = ProgressBarRangeInfo(fraction, 0f..1f) }) {
        val unit = size.minDimension
        val stroke = Stroke(width = unit * 0.044f, cap = StrokeCap.Round)
        val radius = unit * 0.468f
        drawCircle(track, radius, style = stroke)
        if (fraction > 0f) drawArc(
            accent, -90f, fraction * 360f, false, Offset(center.x - radius, center.y - radius),
            Size(radius * 2, radius * 2), style = stroke,
        )
        repeat(60) { index ->
            val major = index % 5 == 0
            rotate(index * 6f) {
                drawLine(
                    accent.copy(alpha = if (major) 0.72f else 0.24f),
                    Offset(center.x, unit * 0.091f), Offset(center.x, unit * if (major) 0.121f else 0.101f),
                    strokeWidth = if (major) 2.dp.toPx() else 1.dp.toPx(), cap = StrokeCap.Round,
                )
            }
        }
        rotate(fraction * 360f) {
            drawCircle(accent, unit * 0.026f, Offset(center.x, center.y - radius))
        }
    }
}

private fun playCompletionTone() {
    val tone = runCatching { ToneGenerator(AudioManager.STREAM_NOTIFICATION, 70) }.getOrNull() ?: return
    try {
        tone.startTone(ToneGenerator.TONE_PROP_ACK, 260)
    } catch (_: RuntimeException) {
        // 通話中など音声を利用できない状態でもタイマーを操作できるようにする。
    } finally {
        Handler(Looper.getMainLooper()).postDelayed({ tone.release() }, 400)
    }
}

@Composable
internal fun WorkDial(s: Session, clock: WorkClock?) {
    val colors = MaterialTheme.colorScheme
    val active = clock?.running == true
    val now = clockNow(s, if (active) clock.resumed - clock.elapsed else null)
    val display = clockText(clock?.seconds(now) ?: 0)
    val state = when {
        active -> "作業中"
        clock == null -> "ストップウォッチ"
        else -> "停止中"
    }
    Surface(
        modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large,
        color = if (active) colors.secondaryContainer else colors.primaryContainer,
        contentColor = if (active) colors.onSecondaryContainer else colors.onPrimaryContainer,
    ) {
        Column(
            Modifier.padding(horizontal = 16.dp, vertical = 20.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (active) Box(Modifier.size(9.dp).background(LocalContentColor.current, CircleShape))
                Text(state, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.semantics { heading() })
            }
            BoxWithConstraints(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                val scale = LocalDensity.current.fontScale.coerceAtLeast(1f)
                val size = minOf(56f, maxWidth.value * 1.5f / display.length)
                Text(display, fontFamily = FontFamily.Monospace, fontSize = (size / scale).sp, maxLines = 1,
                    fontWeight = FontWeight.Bold)
            }
            val label = if (active) "ストップ" else if (clock == null) "スタート" else "再開"
            Button(
                onClick = {
                    val at = s.actionNow()
                    s.editLocal { controlWork(this, at, if (active) WorkAction.STOP else WorkAction.START, clock) }
                },
                modifier = Modifier.widthIn(min = 164.dp).heightIn(min = 48.dp),
                colors = if (active) ButtonDefaults.buttonColors(
                    containerColor = colors.secondary, contentColor = colors.onSecondary,
                ) else ButtonDefaults.buttonColors(),
            ) { Text(label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        }
    }
}
