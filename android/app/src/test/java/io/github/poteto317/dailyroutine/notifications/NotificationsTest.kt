package io.github.poteto317.dailyroutine.notifications

import io.github.poteto317.dailyroutine.BuildConfig
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.timers.*
import java.time.LocalDateTime
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class NotificationsTest {
    private val data = emptyPayload()
    private val local = JSONObject()
    private val morning = LocalDateTime.parse("2026-12-28T08:00:00") // 月曜日
    private fun add(id: String, delay: Int?, vararg days: Int, start: String = "08:00"): JSONObject {
        val row = json(
            "id" to id, "title" to "予定$id", "startTime" to start, "daysOfWeek" to days.toList(),
            "description" to "送信しないメモ",
        )
        if (delay != null) row.put("notificationMinutes", delay)
        data.arr("routines").put(row)
        return row
    }

    private fun plan(date: LocalDateTime = morning) = alarmPlan(data, local, date.toLocalDate())

    @Test fun notificationAfterStartSkipsDisabledInvalidAndOtherWeekdays() {
        add("a", 10, 1)
        add("b", 0, 1)
        add("c", null, 1)
        add("d", -1, 1)
        add("e", 5, 2)
        add("f", 1, 1, start = "26:00")
        val p = plan()
        assertEquals(2, p.rules.size)
        val booked = reconcile(null, p, morning.millis(), true)
        assertTrue(booked.due.isEmpty())
        assertEquals(morning.plusMinutes(10).millis(), booked.state.next)
        val alarm = reconcile(booked.state, p, morning.plusMinutes(10).millis(), true)
        assertTrue(alarm.due.single().body.contains("予定a"))
        assertEquals(morning.plusDays(1).plusMinutes(5).millis(), alarm.state.next)
    }

    @Test fun legacyHourAndMultipleDaysUseTheSameJapaneseCalendar() {
        add("a", 10, 1, 7, start = "8:00")
        val p = plan()
        assertEquals(2, p.rules.size)
        assertEquals(morning.plusMinutes(10).millis(), p.next(morning.millis()))
        assertEquals(setOf("08:00"), p.rules.map { it.startTime }.toSet())
    }

    @Test fun checksTheStartDayForOvernightAndPrioritizesHolidayOverNormalWeekday() {
        val now = LocalDateTime.parse("2027-01-01T00:01:00") // 祝日かつ金曜日
        add("night", 20, 4, start = "23:50")
        add("holiday", 10, 7)
        add("fri", 10, 5)
        add("both", 10, 5, 7)
        val p = plan(now)
        val first = reconcile(null, p, now.millis(), true).state
        assertEquals(now.plusMinutes(9).millis(), first.next)
        val overnight = reconcile(first, p, now.plusMinutes(10).millis(), true)
        assertTrue(overnight.due.single().body.contains("予定night"))
        val batch = reconcile(overnight.state, p, now.withHour(8).withMinute(10).millis(), true)
        assertEquals(2, batch.due.size)
        assertTrue(batch.due.any { it.body.contains("予定holiday") })
        assertTrue(batch.due.any { it.body.contains("予定both") })
        assertEquals(now.plusDays(7).plusMinutes(9).millis(), batch.state.next)
    }

    @Test fun duplicateAlarmAndClockRollbackDoNotDeliverTwice() {
        add("a", 10, 1)
        val p = plan()
        val first = reconcile(null, p, morning.millis(), true).state
        val fire = morning.plusMinutes(10).millis()
        val batch = reconcile(first, p, fire, true)
        assertEquals(1, batch.due.size)
        val restored = Reservation.decode(batch.state.encode())
        assertEquals(batch.state, restored)
        assertTrue(reconcile(restored, p, fire, true).due.isEmpty())
        val earlier = reconcile(restored, p, morning.millis(), true)
        assertTrue(reconcile(earlier.state, p, fire, true).due.isEmpty())
        assertTrue(reconcile(first, p, fire, false).due.isEmpty())
        assertNull(reconcile(first, p, fire, false).state.next)
        assertTrue(reconcile(first, p, fire + 7_200_000, true).due.isEmpty())
    }

    @Test fun removedRoutinesAndDisabledNotificationsClearTheReservation() {
        add("a", 10, 1)
        val initial = reconcile(null, plan(), morning.millis(), true).state
        local.put(ROUTINE_ALERTS, false)
        val cleared = reconcile(initial, plan(), morning.plusMinutes(10).millis(), true)
        assertNull(cleared.state.next)
        assertTrue(cleared.due.isEmpty())
        local.remove(ROUTINE_ALERTS)
        data.arr("routines").remove(0)
        val removed = reconcile(initial, plan(), morning.plusMinutes(10).millis(), true)
        assertNull(removed.state.next)
        assertTrue(removed.due.isEmpty())
    }

    @Test fun foregroundTickAndBackgroundAlarmConvergeOnOneSoundAndOneNotification() {
        add("a", 40, 1)
        controlPomodoro(data, local, morning, TimerAction.START)
        val initial = reconcile(null, plan(), morning.millis(), true).state
        assertEquals(morning.plusMinutes(25).millis(), initial.next)
        val at = morning.plusMinutes(25)
        val receiverFirst = reconcile(initial, plan(), at.millis(), true)
        assertEquals(1, receiverFirst.due.size)
        tickTimers(data, local, at)
        val uiFirst = reconcile(initial, plan(), at.millis(), true)
        assertEquals(receiverFirst.due, uiFirst.due)
        assertTrue(reconcile(receiverFirst.state, plan(), at.millis(), true).due.isEmpty())
        assertEquals(morning.plusMinutes(40).millis(), uiFirst.state.next)
        controlPomodoro(data, local, at, TimerAction.START)
        local.put(TIMER_SOUND, false)
        val next = reconcile(uiFirst.state, plan(), at.millis(), true)
        val done = reconcile(next.state, plan(), at.plusMinutes(5).millis(), true)
        assertEquals(Kind.SILENT_TIMER, done.due.single().kind)
        assertTrue(done.due.single().title.contains("休憩"))
    }

    @Test fun aPausedOrDiscardedPomodoroCancelsTheAlarm() {
        controlPomodoro(data, local, morning, TimerAction.START)
        val first = reconcile(null, plan(), morning.millis(), true).state
        controlPomodoro(data, local, morning.plusMinutes(1), TimerAction.PAUSE)
        assertNull(reconcile(first, plan(), morning.plusMinutes(1).millis(), true).state.next)
        controlPomodoro(data, local, morning.plusMinutes(1), TimerAction.RESET)
        assertTrue(reconcile(first, plan(), morning.plusMinutes(25).millis(), true).due.isEmpty())
    }

    @Test fun fcmDisabledByDefaultAndUncertainSwitchesNeverCreateDuplicateDeviceRoutes() {
        assertFalse(BuildConfig.FCM_ROUTINES_ENABLED)
        assertTrue(Route.LOCAL.device)
        val requested = Route.LOCAL.request(true)
        assertFalse(requested.device)
        val failed = requested.confirm(false)
        assertFalse(failed.device)
        val subscribed = failed.request(true).confirm(true)
        assertEquals(Route.FCM, subscribed)
        assertFalse(subscribed.device)
        val cancel = subscribed.request(false)
        assertFalse(cancel.confirm(false).device)
        assertTrue(cancel.confirm(true).device)
    }

    @Test fun postRequiresAnAcknowledgementAndHandlesOwnerMismatchOnce() = runTest {
        assertEquals(Ack.OK, decodeReply(200, """{"success":true,"routinesCount":2}""", 2))
        assertEquals(Ack.UNCLEAR, decodeReply(200, """{"success":true,"routinesCount":1}""", 2))
        assertEquals(Ack.UNCLEAR, decodeReply(200, "invalid", 0))
        assertEquals(Ack.UNCLEAR, decodeReply(302, """{"success":true}""", 0))
        assertEquals(Ack.MISMATCH, decodeReply(403, """{"code":"subscription-owner-mismatch"}""", 0))
        var posts = 0
        var current = true
        val ok = syncToken("old", { current }, { "new" }) { token ->
            posts++
            if (token == "old") Ack.MISMATCH else Ack.OK
        }
        assertTrue(ok)
        assertEquals(2, posts)
        assertFalse(syncToken("old", { current }, { "new" }) {
            posts++
            current = false
            Ack.OK
        })
        assertFalse(syncToken("old", { current }, { "new" }) { posts++; Ack.OK })
        assertEquals(3, posts)
        assertFalse(syncToken("old", { true }, { "old" }) { posts++; Ack.MISMATCH })
        assertEquals(4, posts)
    }

    @Test fun postContainsOnlyServerFieldsAndNoDisabledOrDuplicateRows() {
        add("a", 10, 1, 7)
        add("b", 0, 1)
        val post = subscriptionBody("token", plan().rules)
        assertEquals(2, post.length())
        assertFalse(post.toString().contains("予定a"))
        assertFalse(post.toString().contains("送信しないメモ"))
        assertEquals("token", post.getString("token"))
        assertTrue(post.objects("routines").isNotEmpty())
        assertEquals(setOf(1, 7), post.objects("routines").flatMap { row ->
            assertEquals(setOf("id", "title", "startTime", "daysOfWeek", "notificationMinutes"),
                row.keys().asSequence().toSet())
            assertEquals("08:00", row.getString("startTime"))
            assertEquals(10, row.getInt("notificationMinutes"))
            val days = row.arr("daysOfWeek")
            List(days.length()) { days.getInt(it) }
        }.toSet())
        assertEquals(0, subscriptionBody("token", emptyList()).arr("routines").length())
    }
}
