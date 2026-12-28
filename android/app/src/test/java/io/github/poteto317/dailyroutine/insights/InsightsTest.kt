package io.github.poteto317.dailyroutine.insights

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Test

class InsightsTest {
    private val today = LocalDate.of(2026, 12, 27) // 日曜日
    private val goal = json("targetPerWeek" to 2, "startedAt" to "2026-12-07T00:00:00Z")
    private val a = json("id" to "a", "groupId" to "run", "title" to "歩く", "weeklyGoal" to goal, "category" to "health")
    private val b = a.copyJson().put("id", "b")
    private val c = json("id" to "c", "title" to "読む", "category" to "study")
    private val data = emptyPayload().apply {
        arr("routines").put(a).put(b)
        obj("pomodoroHistory").put(today.toString(), json("completedPomodoros" to 4))
    }

    private fun record(date: LocalDate, ids: List<String>, vararg plans: org.json.JSONObject) {
        data.obj("dailyHistory").put(date.toString(), json(
            "date" to date.toString(), "completedRoutineIds" to ids, "routineSnapshots" to plans,
        ))
    }

    @Test fun sundayFallsInCurrentWeekAndWeightedAverageIgnoresNoScheduleDays() {
        record(today.minusDays(6), listOf("a"), a, b, c)
        record(today, listOf("a"), a)
        val week = stats(data, today, today, Mode.WEEK)
        assertEquals(today.minusDays(6), week.days.first().date)
        assertEquals(today, week.days.last().date)
        assertEquals(50.0, week.average, .01)
        assertEquals(2, week.completed)
        assertEquals(4, week.total)
        assertEquals(4, week.days.last().focus)
        assertEquals(today, week.best?.date)
        assertEquals(today.minusDays(6), week.worst?.date)
        assertEquals(3, week.categories.single { it.key == "health" }.total)
        assertEquals(2, week.categories.single { it.key == "health" }.done)
    }

    @Test fun deletedAndRepeatedCompletionIdsDoNotInflateDailyWeeklyOrCategoryTotals() {
        for ((ids, expected) in listOf(
            listOf("deleted", "a") to 1, listOf("deleted") to 0, listOf("a", "a") to 1,
        )) {
            record(today, ids, a)
            val before = data.toString()
            val week = stats(data, today, today, Mode.WEEK)
            val day = week.days.last()
            val category = stats(data, today, today, Mode.CATEGORY).categories.single()
            assertEquals(listOf(1, 1, 1), listOf(day.total, week.total, category.total))
            assertEquals(listOf(expected, expected, expected), listOf(day.done, week.completed, category.done))
            assertTrue(listOf(day.rate, week.average, category.rate).all { it == expected * 100.0 })
            assertEquals(before, data.toString())
        }
    }

    @Test fun monthlyBoundariesAndFutureCalendarCells() {
        val leap = LocalDate.of(2028, 2, 11)
        val month = stats(data, leap, leap, Mode.MONTH)
        assertEquals(29, month.days.size)
        assertTrue(month.days[10].holiday)
        assertTrue(month.days[11].future)
        assertTrue(month.days[11].weekend)
        assertNull(month.worst)
        assertNull(month.best)
        assertEquals(0.0, month.average, 0.01)
    }

    @Test fun goalsCountDaysAndCurrentIncompleteWeekKeepsThePreviousStreak() {
        listOf(20L,19L,13L,12L,6L).forEach { record(today.minusDays(it), listOf("a","b"), a, b) }
        val first = goals(data, today, today).single()
        assertEquals(1, first.done)
        assertEquals(2, first.longest)
        assertEquals(2, first.current)
        val next = goals(data, today.plusDays(1), today.plusDays(1)).single()
        assertEquals(0, next.current)
        assertEquals(2, next.longest)
        record(today, listOf("a"), a)
        assertEquals(3, goals(data, today, today).single().current)
    }

    @Test fun pastGoalsSurviveDeletionButInvalidAndFutureDefinitionsAreIgnored() {
        record(today.minusDays(7), listOf("b"), b)
        data.put("routines", org.json.JSONArray().put(a.copyJson().put("weeklyGoal", json("targetPerWeek" to 20))))
        assertEquals("歩く", goals(data, today.minusDays(7), today).single().title)
        assertTrue(goals(data, today, today).isEmpty())
        assertTrue(goals(data, today.minusYears(1), today).isEmpty())
    }
}
