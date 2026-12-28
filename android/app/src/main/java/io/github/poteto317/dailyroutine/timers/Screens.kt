package io.github.poteto317.dailyroutine.timers

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.notifications.NotificationSwitch
import io.github.poteto317.dailyroutine.notifications.canPost
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

/** アプリが見えている間だけ表示を進める。計測の基準は常に保存した時刻。 */
@Composable
internal fun clockNow(s: Session, anchor: Long?): Long {
    if (anchor == null) return s.actionNow().millis()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val latest by rememberUpdatedState(s)
    val now by produceState(s.actionNow().millis(), s.uid, anchor, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (isActive) {
                val current = latest.actionNow().millis()
                value = current
                delay(1000L - Math.floorMod(current - anchor, 1000L))
            }
        }
    }
    return now
}

@Composable
fun PomodoroScreen(s: Session) {
    val timer = readPomodoro(s.local)
    val total = s.data.obj("pomodoroHistory").obj(s.today.toString()).optLong("completedPomodoros")
    val focus = Phase.FOCUS.minutes(s.data)
    val rest = Phase.BREAK.minutes(s.data)
    val context = LocalContext.current
    Page {
        PomodoroDial(s, timer, total)
        Panel("集中と休憩") {
            Text("集中 $focus 分　・　休憩 $rest 分", style = MaterialTheme.typography.titleMedium)
            Caption(if (timer != null && (timer.paused || timer.running) &&
                timer.length != timer.phase.minutes(s.data) * 60_000L
            ) "変更した時間は次の区間から反映されます。"
                else "終了すると次のタイマーに切り替わります。準備ができたらスタートしてください。")
            Secondary("時間を変更") { s.navigate("settings") }
        }
        Panel("終了のお知らせ") {
            NotificationSwitch(s, TIMER_SOUND, "終了音")
            if (s.local.optBoolean(TIMER_SOUND, true) &&
                (!s.local.optBoolean(TIMER_ALERTS, true) || !context.canPost())
            ) {
                Caption("通知がオフの間は、この画面を開いているときだけ終了音が鳴ります。")
            }
            Secondary("通知設定") { s.navigate("notifications") }
        }
    }
}

@Composable
fun WorkScreen(s: Session) {
    val clock = readWork(s.local)
    val book = remember(s.data) { WorkBook(s.data) }
    var discarding by rememberSaveable(clock?.id) { mutableStateOf(false) }
    Page {
        WorkDial(s, clock)
        if (clock != null && !clock.running) {
            key(s.uid, clock.id) {
                WorkEditor(s, clock, book, cancel = { discarding = true })
            }
        }
        val today = book.on(s.today.toString())
        Panel("今日の合計作業時間") {
            FlowRow(
                Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    clockText(today.sumOf { it.workDuration() }), style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary,
                )
                Text("${today.size} セッション", modifier = Modifier.padding(top = 6.dp))
            }
        }
        WorkHistory(s, book)
    }
    if (discarding && clock != null && !clock.running) {
        Confirm("計測を破棄しますか？", "この作業の時間と入力内容は保存されません。", { discarding = false }) {
            discarding = false
            val now = s.actionNow()
            s.editLocal { controlWork(this, now, WorkAction.DISCARD, clock) }
        }
    }
}
