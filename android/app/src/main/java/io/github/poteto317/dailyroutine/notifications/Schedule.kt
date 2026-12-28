package io.github.poteto317.dailyroutine.notifications

import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.routine.minuteOf
import io.github.poteto317.dailyroutine.routine.routineDay
import io.github.poteto317.dailyroutine.routine.schedule
import io.github.poteto317.dailyroutine.routine.timeOf
import io.github.poteto317.dailyroutine.timers.*
import java.time.LocalDate
import org.json.JSONObject

internal const val ROUTINE_ALERTS = "routineAlerts"
private const val LATE_LIMIT = 60 * 60_000L
private const val RETAIN = 48 * LATE_LIMIT

internal enum class Kind { ROUTINE, TIMER, SILENT_TIMER, TEST }

internal data class Notice(val key: String, val time: Long, val kind: Kind, val title: String, val body: String)

internal data class Rule(
    val id: String, val title: String, val day: Int, val start: Int, val delay: Int,
) {
    val startTime get() = timeOf(start)

    init {
        require(day in 0..7 && start in 0..1439 && delay > 0)
    }

    /** 日付・曜日は開始時点で決める。前夜の予定の通知が翌朝に届く場合にも対応する。 */
    fun next(after: Long): Notice {
        val anchor = after.inJapan().minusMinutes(delay.toLong())
        var date = anchor.toLocalDate()
        if (anchor.hour * 60 + anchor.minute >= start) date = date.plusDays(1)
        while (routineDay(date) != day) date = date.plusDays(1)
        val time = date.atStartOfDay().plusMinutes(start.toLong() + delay).millis()
        return Notice("r/$id/$date", time, Kind.ROUTINE, "ルーティンのリマインダー", "「$title」の時間です")
    }
}

internal data class TimerSignal(val id: String, val phase: Phase, val due: Long?) {
    fun notice(sound: Boolean): Notice? {
        val time = due ?: return null
        val body = if (phase == Phase.FOCUS) "お疲れさまでした。休憩しましょう。" else "次の集中タイムを始めましょう。"
        return Notice("p/$id/$time", time, if (sound) Kind.TIMER else Kind.SILENT_TIMER, "${phase.label}終了", body)
    }
}

internal data class AlarmPlan(val rules: List<Rule>, val timer: TimerSignal?, val sound: Boolean) {
    fun next(now: Long): Long? = listOfNotNull(
        rules.minOfOrNull { it.next(now).time }, timer?.due?.takeIf { it > now },
    ).minOrNull()
}

internal fun alarmPlan(data: JSONObject, local: JSONObject, date: LocalDate): AlarmPlan {
    val rules = if (!local.optBoolean(ROUTINE_ALERTS, true)) emptyList() else schedule(data, date).mapNotNull { row ->
        // 旧 Web の通知 API は時の先頭の 0 を省略した表記も受け付ける。
        val time = if (row.startTime.length == 4) "0" + row.startTime else row.startTime
        val start = minuteOf(time) ?: return@mapNotNull null
        val minutes = row.json.opt("notificationMinutes") as? Number ?: return@mapNotNull null
        if (minutes.toDouble() != minutes.toInt().toDouble() || minutes.toInt() <= 0) return@mapNotNull null
        Rule(row.id, row.title, row.day, start, minutes.toInt())
    }.distinctBy { it.id to it.day }
    val timer = readPomodoro(local)?.takeIf { local.optBoolean(TIMER_ALERTS, true) }?.let {
        TimerSignal(it.id, it.phase, it.due)
    }
    return AlarmPlan(rules, timer, local.optBoolean(TIMER_SOUND, true))
}

internal data class Batch(val state: Reservation, val due: List<Notice>)

/**
 * OS の配信遅延や複数予定の同時刻に備え、前回確認からの区間をまとめて処理する。
 * 受信処理と画面復帰のどちらが先でも同じ通知を再発行しない。
 */
internal fun reconcile(previous: Reservation?, plan: AlarmPlan, now: Long, enabled: Boolean): Batch {
    val seen = previous?.seen.orEmpty().filterValues { it >= now - RETAIN }.toMutableMap()
    val due = mutableListOf<Notice>()
    if (enabled && previous?.enabled == true && previous.checked < now) {
        val from = maxOf(previous.checked, now - LATE_LIMIT - 1)
        fun enqueue(event: Notice) {
            if (event.time in (from + 1)..now && event.key !in seen) {
                seen[event.key] = event.time
                due += event
            }
        }
        val old = previous.plan.rules.toHashSet()
        for (rule in plan.rules) if (rule in old) enqueue(rule.next(from))
        val before = previous.plan.timer
        val current = plan.timer
        if (before != null && current != null && before.id == current.id &&
            (before.due == current.due || before.phase != current.phase)
        ) {
            before.notice(plan.sound)?.let(::enqueue)
        }
    }
    val next = if (enabled) plan.next(now) else null
    return Batch(Reservation(plan, now, enabled, seen, next), due.sortedBy { it.time })
}

/** 受信時には編集中のプロフィールに触れず、予約に必要な項目だけを読み戻す。 */
internal data class Reservation(
    val plan: AlarmPlan,
    val checked: Long,
    val enabled: Boolean,
    val seen: Map<String, Long>,
    val next: Long?,
) {
    fun encode() = json(
        "rules" to plan.rules.map {
            json("id" to it.id, "title" to it.title, "day" to it.day, "start" to it.start, "delay" to it.delay)
        },
        "timer" to plan.timer?.let { json("id" to it.id, "phase" to it.phase.name, "due" to it.due) },
        "sound" to plan.sound, "checked" to checked, "enabled" to enabled, "seen" to seen, "next" to next,
    ).toString()

    companion object {
        fun decode(raw: String): Reservation = with(JSONObject(raw)) {
            val rules = objects("rules").map {
                Rule(it.getString("id"), it.getString("title"), it.getInt("day"), it.getInt("start"), it.getInt("delay"))
            }
            val timer = optJSONObject("timer")?.let {
                TimerSignal(it.getString("id"), Phase.valueOf(it.getString("phase")), it.optLong("due").takeIf { n -> n > 0 })
            }
            val seen = obj("seen")
            Reservation(
                AlarmPlan(rules, timer, getBoolean("sound")), getLong("checked"), getBoolean("enabled"),
                seen.keys().asSequence().associateWith { seen.getLong(it) }, optLong("next").takeIf { it > 0 },
            )
        }
    }
}
