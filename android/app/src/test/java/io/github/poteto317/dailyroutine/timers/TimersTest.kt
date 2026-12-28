package io.github.poteto317.dailyroutine.timers

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDateTime
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class TimersTest {
    private val start = LocalDateTime.parse("2026-12-31T23:33:00")
    private val data = emptyPayload()
    private val local = JSONObject()

    @Test fun untouchedAndPausedTimersDoNotChangeHistoryOrDirtyTheProfile() {
        val clean = Profile.initial()
        assertSame(clean, clean.edit(1) { d, l -> tickTimers(d, l, start) })
        val running = clean.edit(2) { d, l -> controlPomodoro(d, l, start, TimerAction.START) }
        assertFalse(running.dirty)
        val paused = running.edit(3) { d, l ->
            controlPomodoro(d, l, start.plusSeconds(60).plusNanos(500_000_000), TimerAction.PAUSE)
        }
        assertEquals(1_439_500L, readPomodoro(paused.local)!!.remaining)
        assertSame(paused, paused.edit(4) { d, l -> tickTimers(d, l, start.plusDays(1)) })
        val resumedAt = start.plusHours(2)
        val resumed = paused.edit(5) { d, l -> controlPomodoro(d, l, resumedAt, TimerAction.START) }
        val deadline = resumedAt.plusSeconds(1439).plusNanos(500_000_000)
        assertSame(resumed, resumed.edit(6) { d, l -> tickTimers(d, l, deadline.minusNanos(1)) })
        val finished = resumed.edit(7) { d, l -> tickTimers(d, l, deadline) }
        assertEquals(1L, finished.generation)
        assertEquals(Phase.BREAK, readPomodoro(finished.local)!!.phase)
        assertNull(readPomodoro(finished.local)!!.due)
        assertSame(finished, finished.edit(8) { d, l -> tickTimers(d, l, deadline.plusDays(2)) })
    }

    @Test fun longBackgroundCountsOnlyOneCompletionOnItsDayEvenAfterReload() {
        data.obj("pomodoroHistory").put("2026-12-31", json("completedPomodoros" to 4, "future" to 8))
        controlPomodoro(data, local, start, TimerAction.START)
        val now = start.plusMinutes(88)
        tickTimers(data, local, now)
        // 23:58 に集中が終わった後、操作なしで休憩・集中が続くことはない。
        val yesterday = data.obj("pomodoroHistory").obj("2026-12-31")
        assertEquals(5, yesterday.getInt("completedPomodoros"))
        assertEquals("2026-12-31", yesterday.getString("date"))
        assertEquals(8, yesterday.getInt("future"))
        assertFalse(data.obj("pomodoroHistory").has("2027-01-01"))
        val timer = readPomodoro(local)!!
        assertEquals(Phase.BREAK, timer.phase)
        assertEquals(300_000L, timer.left(now.millis()))
        assertNull(timer.due)
        val reloaded = Profile.decode(Profile(data, local).encode())
        assertSame(reloaded, reloaded.edit(1) { d, l -> tickTimers(d, l, now.plusDays(10)) })
        controlPomodoro(data, local, now, TimerAction.START)
        tickTimers(data, local, now.plusMinutes(5))
        assertEquals(Phase.FOCUS, readPomodoro(local)!!.phase)
        assertNull(readPomodoro(local)!!.due)
        assertFalse(data.obj("pomodoroHistory").has("2027-01-01"))
    }

    @Test fun midnightUsesTheNewDayAndRepeatedActionsOnlyCountStartedPhases() {
        data.obj("settings").put("pomodoroFocusMinutes", 1).put("pomodoroBreakMinutes", 2)
        val before = start.withHour(23).withMinute(59)
        controlPomodoro(data, local, before, TimerAction.START)
        tickTimers(data, local, before.plusMinutes(1))
        assertEquals(120_000L, readPomodoro(local)!!.remaining)
        assertFalse(data.obj("pomodoroHistory").has("2026-12-31"))
        controlPomodoro(data, local, before.plusMinutes(1), TimerAction.START)
        tickTimers(data, local, before.plusMinutes(3))
        assertEquals(60_000L, readPomodoro(local)!!.remaining)
        controlPomodoro(data, local, before.plusMinutes(4), TimerAction.START)
        tickTimers(data, local, before.plusDays(10))
        assertEquals(2, data.obj("pomodoroHistory").obj("2027-01-01").getInt("completedPomodoros"))
        assertEquals(1, data.obj("pomodoroHistory").length())
    }

    @Test fun skipAndResetNeverCountAnIncompleteFocusAndStaleActionsAreIgnored() {
        controlPomodoro(data, local, start, TimerAction.START)
        val expected = readPomodoro(local)
        controlPomodoro(data, local, start.plusMinutes(1), TimerAction.SKIP, expected)
        assertEquals(Phase.BREAK, readPomodoro(local)!!.phase)
        assertEquals(300_000L, readPomodoro(local)!!.remaining)
        controlPomodoro(data, local, start.plusMinutes(1), TimerAction.PAUSE, expected)
        controlPomodoro(data, local, start.plusMinutes(2), TimerAction.START)
        tickTimers(data, local, start.plusMinutes(7))
        assertEquals(Phase.FOCUS, readPomodoro(local)!!.phase)
        controlPomodoro(data, local, start.plusMinutes(8), TimerAction.RESET)
        assertNull(readPomodoro(local))
        assertEquals(0, data.obj("pomodoroHistory").length())
    }

    @Test fun aPauseAtTheBoundaryCompletesAndTheNextPhaseUsesEditedSettings() {
        controlPomodoro(data, local, start, TimerAction.START)
        val active = readPomodoro(local)
        data.obj("settings").put("pomodoroFocusMinutes", 50).put("pomodoroBreakMinutes", 8)
        val at = start.plusMinutes(25)
        controlPomodoro(data, local, at, TimerAction.PAUSE, active)
        controlPomodoro(data, local, at, TimerAction.PAUSE, active)
        assertEquals(1, data.obj("pomodoroHistory").obj(start.toLocalDate().toString()).getInt("completedPomodoros"))
        assertEquals(480_000L, readPomodoro(local)!!.remaining)
        assertNull(readPomodoro(local)!!.due)
    }

    @Test fun appTickAndVisibleScreenTickProduceExactlyOneInAppCompletion() {
        controlPomodoro(data, local, start, TimerAction.START)
        val before = readPomodoro(local)
        val at = start.plusMinutes(25)
        tickTimers(data, local, at)
        val completed = readPomodoro(local)
        tickTimers(data, local, at.plusSeconds(1))
        assertTrue(completedInView(before, completed, at.millis()))
        assertFalse(completedInView(completed, readPomodoro(local), at.plusSeconds(1).millis()))
        assertFalse(completedInView(null, completed, at.millis()))
        assertFalse(completedInView(before, completed, at.plusHours(1).millis()))
        assertEquals(1, data.obj("pomodoroHistory").obj(at.toLocalDate().toString()).getInt("completedPomodoros"))
    }

    @Test fun malformedDailyCountIsNeverReplacedByAnImplicitZero() {
        val date = start.toLocalDate().toString()
        data.obj("pomodoroHistory").put(date, json("completedPomodoros" to "broken"))
        controlPomodoro(data, local, start, TimerAction.START)
        val before = readPomodoro(local)
        assertThrows(IllegalArgumentException::class.java) { tickTimers(data, local, start.plusHours(1)) }
        assertEquals(before, readPomodoro(local))
        discardFailedCompletion(local, requireNotNull(before))
        assertNull(readPomodoro(local))
        assertEquals("broken", data.obj("pomodoroHistory").obj(date).getString("completedPomodoros"))
    }

    @Test fun workUsesSecondsAndTheSameTemplateEvenAfterPausingAcrossMidnight() {
        controlWork(local, start, WorkAction.START)
        val first = readWork(local)!!
        controlWork(local, start.plusSeconds(50), WorkAction.STOP)
        controlWork(local, start.plusMinutes(30), WorkAction.START)
        controlWork(local, start.plusMinutes(31), WorkAction.STOP)
        val stopped = readWork(local)!!
        assertEquals(110L, stopped.seconds(start.plusHours(8).millis()))
        val form = WorkForm("  レビュー ", "tired", "  中断あり  ")
        saveWork(data, local, stopped, form, start.plusMinutes(32))
        assertNull(readWork(local))
        saveWork(data, local, stopped, form, start.plusMinutes(32))
        val record = data.obj("workSessionHistory").objects("2027-01-01").single()
        assertEquals(first.id, record.getString("id"))
        assertEquals("レビュー", record.getString("workName"))
        assertEquals("2026-12-31T14:33:00.000Z", record.getString("startTime"))
        assertEquals("2026-12-31T15:04:00.000Z", record.getString("endTime"))
        assertEquals("2026-12-31T15:05:00.000Z", record.getString("createdAt"))
        assertEquals(110, record.getInt("duration"))
        assertEquals("中断あり", record.getString("notes"))
        assertEquals("tired", record.getString("mood"))
        val template = data.objects("workTemplates").single().put("future", true)
        assertEquals(template.getString("id"), record.getString("workTemplateId"))
        val later = start.plusHours(2)
        controlWork(local, later, WorkAction.START)
        controlWork(local, later.plusSeconds(105), WorkAction.STOP)
        saveWork(data, local, readWork(local)!!, WorkForm("レビュー"), later.plusSeconds(106))
        assertEquals(1, data.objects("workTemplates").size)
        assertTrue(template.getBoolean("future"))
        val records = data.obj("workSessionHistory").objects("2027-01-01")
        assertEquals(2, records.size)
        assertFalse(records.last().has("notes"))
        assertEquals("normal", records.last().getString("mood"))
        assertEquals(template.getString("lastUsedAt"), records.last().getString("createdAt"))
        assertEquals(215L, records.sumOf { it.getLong("duration") })
        deleteWork(data, "2027-01-01", record)
        assertEquals(records.last(), data.obj("workSessionHistory").objects("2027-01-01").single())
    }

    @Test fun invalidFormAndDiskErrorsLeaveTheMeasurementAvailable() {
        controlWork(local, start, WorkAction.START)
        controlWork(local, start.plusSeconds(5), WorkAction.STOP)
        val before = Profile(data, local)
        val stopped = readWork(local)!!
        for (form in listOf(WorkForm("   "), WorkForm("資料", "bad"))) {
            assertThrows(IllegalArgumentException::class.java) { saveWork(data, local, stopped, form, start.plusMinutes(1)) }
        }
        val store = ProfileStore(before) { error("disk") }
        assertThrows(IllegalStateException::class.java) {
            store.commit { it.edit(1) { d, l -> saveWork(d, l, stopped, WorkForm("資料"), start.plusMinutes(1)) } }
        }
        assertSame(before, store.current)
        assertEquals(stopped, readWork(local))
        assertEquals(0, data.arr("workTemplates").length())
        controlWork(local, start, WorkAction.DISCARD)
        assertNull(readWork(local))
    }

    @Test fun resumingAfterClockRollbackCannotEraseElapsedTimeOrDraft() {
        controlWork(local, start, WorkAction.START)
        controlWork(local, start.plusSeconds(60), WorkAction.STOP)
        val prior = readWork(local)!!
        val form = WorkForm("研修", "good", "途中")
        form.saveDraft(local, prior.id)
        assertThrows(IllegalArgumentException::class.java) {
            controlWork(local, start.plusSeconds(20), WorkAction.START)
        }
        assertEquals(prior, readWork(local))
        assertEquals(form, readDraft(local, prior.id))
        controlWork(local, start.plusMinutes(5), WorkAction.DISCARD)
        controlWork(local, start.plusMinutes(6), WorkAction.START)
        form.saveDraft(local, prior.id)
        assertEquals(WorkForm(), readDraft(local, readWork(local)!!.id))
    }

    @Test fun changedOrMalformedRecordsCannotBeDeletedFromAnOldView() {
        val row = json("id" to "entry", "notes" to "first")
        val day = data.obj("workSessionHistory").put("date", org.json.JSONArray().put(1).put(row)).arr("date")
        val expected = row.copyJson()
        row.put("notes", "second")
        assertThrows(IllegalArgumentException::class.java) { deleteWork(data, "date", expected) }
        assertEquals(2, day.length())
        deleteWork(data, "date", row)
        assertEquals(1, day.getInt(0))
    }

    @Test fun templateStatsMatchWebIncludingZeroSessionsAndRecentOrder() {
        val rows = listOf(100, 105, 0, 110, 200).mapIndexed { index, seconds ->
            json("id" to "s$index", "duration" to seconds, "workTemplateId" to "a",
                "createdAt" to "2026-01-0${5 - index}T00:00:00.000Z")
        }
        data.put("workSessionHistory", json("bad" to 0, "day" to (rows.reversed() + "bad")))
        data.put("workTemplates", json("v" to (1..7).map {
            json("name" to "Task $it", "id" to "$it", "lastUsedAt" to "2026-01-0${it}T00:00:00.000Z")
        }).arr("v"))
        val book = WorkBook(data)
        assertEquals(listOf("7", "6", "5", "4", "3"), book.suggestions("task").map { it.optString("id") })
        val stats = book.stats.getValue("a")
        assertEquals(5, stats.count)
        assertEquals(100L, stats.best)
        assertEquals(128.75, stats.average, 0.001)
        assertEquals(Trend.IMPROVING, stats.trend)
        assertEquals(rows.take(3), stats.recent)
        assertEquals("新記録", stats.badge(rows.first()))
        assertEquals("改善", stats.badge(rows[3]))
        assertEquals("100:01:05", clockText(360065))
    }
}
