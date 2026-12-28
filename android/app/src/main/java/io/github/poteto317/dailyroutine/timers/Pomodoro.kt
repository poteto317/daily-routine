package io.github.poteto317.dailyroutine.timers

import io.github.poteto317.dailyroutine.core.*
import java.time.Instant
import java.time.LocalDateTime
import org.json.JSONObject

private const val POMODORO = "pomodoroTimer"
internal const val TIMER_ALERTS = "pomodoroAlerts"
internal const val TIMER_SOUND = "pomodoroSound"

internal fun LocalDateTime.millis(): Long = atZone(japan).toInstant().toEpochMilli()
internal fun Long.inJapan(): LocalDateTime = LocalDateTime.ofInstant(Instant.ofEpochMilli(this), japan)

internal enum class TimerAction { START, PAUSE, RESET, SKIP }
internal enum class Phase(val label: String, val setting: String, val default: Int, val max: Int) {
    FOCUS("集中", "pomodoroFocusMinutes", 25, 90),
    BREAK("休憩", "pomodoroBreakMinutes", 5, 30);

    fun minutes(data: JSONObject): Int =
        data.obj("settings").optInt(setting).takeIf { it in 1..max } ?: default
}

internal data class Pomodoro(
    val id: String,
    val phase: Phase,
    val length: Long,
    val remaining: Long = length,
    val due: Long? = null,
) {
    val running get() = due != null
    val paused get() = !running && remaining < length

    fun left(now: Long): Long = due?.let { (it - now).coerceIn(0, remaining) } ?: remaining

    fun save(local: JSONObject) {
        local.put(POMODORO, json(
            "id" to id, "phase" to phase.name, "length" to length, "remaining" to remaining, "due" to due,
        ))
    }
}

internal fun readPomodoro(local: JSONObject): Pomodoro? {
    val raw = local.optJSONObject(POMODORO) ?: return null
    val phase = Phase.entries.firstOrNull { it.name == raw.optString("phase") } ?: return null
    val length = raw.optLong("length")
    val remaining = raw.optLong("remaining")
    val id = raw.optString("id")
    if (id.isBlank() || length !in 1..(phase.max * 60_000L) || remaining !in 1..length) return null
    return Pomodoro(id, phase, length, remaining, raw.optLong("due").takeIf { it > 0 })
}

private fun ready(data: JSONObject, phase: Phase, key: String = id()) =
    Pomodoro(key, phase, phase.minutes(data) * 60_000L)

/** 期限と同じ保存操作で記録を確定し、次の区間を開始待ちにする。再度呼ばれても加算しない。 */
fun tickTimers(data: JSONObject, local: JSONObject, now: LocalDateTime) {
    val current = readPomodoro(local) ?: return
    val deadline = current.due ?: return
    if (deadline > now.millis()) return

    if (current.phase == Phase.FOCUS) {
        val date = deadline.inJapan().toLocalDate().toString()
        val history = data.obj("pomodoroHistory")
        val entry = history.obj(date)
        require(!history.has(date) || history.optJSONObject(date) != null) { "この日の集中記録を読み込めません。" }
        val raw = entry.opt("completedPomodoros") ?: 0
        require(raw is Number && raw.toDouble() == raw.toLong().toDouble() && raw.toLong() in 0 until Long.MAX_VALUE) {
            "この日の完了数を確認してください。"
        }
        val count = raw.toLong()
        entry.put("date", date).put("completedPomodoros", count + 1)
        history.put(date, entry)
        data.put("pomodoroHistory", history)
    }
    val next = if (current.phase == Phase.FOCUS) Phase.BREAK else Phase.FOCUS
    ready(data, next, current.id).save(local)
}

/** 画面表示中に期限が来て、端末への保存が成功した場合だけ終了音を鳴らす。 */
internal fun completedInView(previous: Pomodoro?, current: Pomodoro?, now: Long): Boolean {
    val due = previous?.due ?: return false
    return current != null && current.id == previous.id && current.phase != previous.phase &&
        !current.running && now - due in 0L..2000L
}

internal fun discardFailedCompletion(local: JSONObject, expected: Pomodoro) {
    if (readPomodoro(local) == expected) local.remove(POMODORO)
}

internal fun controlPomodoro(
    data: JSONObject,
    local: JSONObject,
    now: LocalDateTime,
    action: TimerAction,
    expected: Pomodoro? = readPomodoro(local),
) {
    // タップから保存までに別の操作や復帰処理が先行した場合に、次の区間を誤操作しない。
    tickTimers(data, local, now)
    val timer = readPomodoro(local)
    if (timer != expected) return
    when (action) {
        TimerAction.START -> {
            if (timer?.running == true) return
            val next = timer?.takeIf { it.paused } ?: ready(data, timer?.phase ?: Phase.FOCUS)
            next.copy(due = now.millis() + next.remaining).save(local)
        }
        TimerAction.PAUSE -> if (timer?.running == true) {
            timer.copy(remaining = timer.left(now.millis()), due = null).save(local)
        }
        TimerAction.RESET -> local.remove(POMODORO)
        TimerAction.SKIP -> if (timer?.phase == Phase.FOCUS) ready(data, Phase.BREAK).save(local)
    }
}
