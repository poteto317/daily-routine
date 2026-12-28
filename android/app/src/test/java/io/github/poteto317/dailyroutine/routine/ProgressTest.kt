package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Test

class ProgressTest {
    private val data = emptyPayload()
    private val today = LocalDate.of(2026, 12, 28)
    private val walk = RoutineDraft(title = "散歩", days = setOf(1), goal = "2", category = "health")
    private fun rows() = schedule(data, today)

    @Test fun togglingChangesDailyProgressAndHistoryButNeverTheRecurringDefinition() {
        saveRoutine(data, today, walk)
        saveRoutine(data, today, walk.copy(startTime = "15:00", title = "読書", duration = "60", category = "hobby"))
        val first = rows().first().id
        val second = rows().last().id
        toggleRoutine(data, today, first)
        val day = dayProgress(data, today)
        assertEquals(90, day.totalMinutes)
        assertEquals(30, day.completedMinutes)
        assertEquals(listOf(second, first), displayRows(rows(), 1, "all", day.completed).map { it.id })
        assertEquals(first, displayRows(rows(), 1, "health", day.completed).single().id)
        assertTrue(data.objects("routines").none { it.getBoolean("isCompleted") })
        val history = data.obj("dailyHistory").obj(today.toString())
        assertEquals(first, history.arr("completedRoutineIds").getString(0))
        assertEquals(2, history.objects("routineSnapshots").first().obj("weeklyGoal").getInt("targetPerWeek"))
        val resetAt = data.obj("dailyProgress").getString("lastResetTime")
        data.obj("dailyProgress").put("unknown", true)
        history.put("unknown", 7)
        toggleRoutine(data, today, first)
        assertEquals(0, dayProgress(data, today).completedMinutes)
        assertEquals(0, data.obj("dailyHistory").obj(today.toString()).arr("completedRoutineIds").length())
        assertEquals(7, data.obj("dailyHistory").obj(today.toString()).getInt("unknown"))
        assertTrue(data.obj("dailyProgress").getBoolean("unknown"))
        assertEquals(resetAt, data.obj("dailyProgress").getString("lastResetTime"))
    }

    @Test fun rollOverPreservesOldSnapshotsAndIgnoresMissingCurrentFutureAndInvalidDates() {
        saveRoutine(data, today, walk)
        toggleRoutine(data, today, rows().single().id)
        val day = today.toString()
        val before = data.obj("dailyHistory").obj(day).toString()
        data.objects("routines").single().put("title", "新しいタイトル")
        rollDay(data, today.plusDays(5))
        assertEquals(before, data.obj("dailyHistory").obj(day).toString())
        assertEquals("2027-01-02", data.obj("dailyProgress").getString("date"))
        assertEquals(0, data.obj("dailyProgress").arr("completedRoutineIds").length())
        assertEquals(1, data.obj("dailyHistory").length())
        listOf("2027-01-02", "2027-01-03", "2026-02-30", "").forEach { date ->
            data.obj("dailyProgress").put("date", date)
            val previous = data.toString()
            rollDay(data, today.plusDays(5))
            assertEquals(previous, data.toString())
        }
    }

    @Test fun missingHistoryUsesCorrectOldHolidaySnapshotOnlyOnce() {
        val newYear = LocalDate.of(2027, 1, 1)
        saveRoutine(data, newYear, walk.copy(days = setOf(5, 7)))
        val special = schedule(data, newYear).single { it.day == 7 }
        data.put("dailyProgress", json("date" to "2027-01-01", "completedRoutineIds" to listOf(special.id)))
        data.obj("dailyHistory").remove("2027-01-01")
        repeat(2) { rollDay(data, newYear.plusDays(1)) }
        val old = data.obj("dailyHistory").obj("2027-01-01")
        assertEquals(special.id, old.arr("completedRoutineIds").getString(0))
        assertEquals(special.group, old.objects("routineSnapshots").single().getString("groupId"))
        assertEquals(1, data.obj("dailyHistory").length())
    }

    @Test fun reorderMovesOnlyFilteredRowsAndRejectsStaleTimesConflictsAndMidnight() {
        saveRoutine(data, today, walk)
        saveRoutine(data, today, walk.copy(startTime = "10:00", category = "work", title = "仕事"))
        saveRoutine(data, today, walk.copy(startTime = "11:00", title = "ランニング", duration = "45"))
        val health = rows().filter { it.category == "health" }
        val before = data.toString()
        assertThrows(IllegalArgumentException::class.java) { reorderRoutines(data, today, health, 1, 0) }
        assertEquals(before, data.toString())
        val original = rows()
        data.objects("routines")[2].put("duration", 10)
        assertThrows(IllegalArgumentException::class.java) { reorderRoutines(data, today, original, 2, 0) }
        val source = rows().filter { it.category == "health" }
        data.objects("routines").first().put("title", "新しい名前")
        reorderRoutines(data, today, source, 1, 0)
        assertEquals(listOf("ランニング", "仕事", "新しい名前"), rows().map { it.title })
        assertEquals(listOf("09:00", "10:00", "09:10"), rows().map { it.startTime })
        assertEquals(listOf(0, 1, 2), rows().map { it.json.getInt("sortOrder") })
        val late = emptyPayload()
        saveRoutine(late, today, walk.copy(startTime = "23:30", duration = "15"))
        saveRoutine(late, today, walk.copy(startTime = "23:45", duration = "30"))
        assertThrows(IllegalArgumentException::class.java) {
            reorderRoutines(late, today, schedule(late, today), 0, 1)
        }
    }
}
