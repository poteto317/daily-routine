package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.Instant
import java.time.LocalDate
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class RoutineTest {
    private val data = emptyPayload()
    private val monday = LocalDate.of(2026, 12, 28)
    private val holiday = LocalDate.of(2027, 1, 1)
    private val run = RoutineDraft(
        title = "朝の運動", category = "health", startTime = "09:00", duration = "30",
        days = setOf(1), notification = "5", description = "公園まで", goal = "3",
    )
    private fun rows() = schedule(data, monday)
    private fun add(draft: RoutineDraft) = saveRoutine(data, monday, draft)
    private fun stored(day: Int) = data.objects("routines").single { it.arr("daysOfWeek").getInt(0) == day }

    @Test fun readingBlankProfileAndOldRowsDoesNotDirtyIt() {
        val empty = Profile.initial()
        assertSame(empty, empty.edit(1) { payload, _ ->
            rollDay(payload, monday)
            assertTrue(schedule(payload, monday).isEmpty())
            assertEquals(0, dayProgress(payload, monday).totalMinutes)
        })
        val legacy = json("id" to "old", "sets" to listOf("weekday", "holiday"), "title" to "旧形式",
            "startTime" to "06:30", "duration" to 20, "unknown" to true)
        data.arr("routines").put(legacy)
        val before = data.toString()
        val split = rows()
        assertEquals(listOf(1, 2, 3, 4, 5, 7), split.map { it.day })
        assertEquals("old", split.first().id)
        assertTrue(split.all { it.group == "old" && it.category == "other" })
        assertEquals(split.map { it.id }, rows().map { it.id })
        assertEquals(before, data.toString())
        deleteRoutines(data, monday, listOf(split.last()))
        assertEquals(listOf(1, 2, 3, 4, 5), rows().map { it.day })
        assertTrue(data.objects("routines").all { it.getBoolean("unknown") && !it.has("sets") })
        assertEquals(setOf(7), routineDays(legacy.put("holidayMode", "only")))
        assertEquals(setOf(0, 6, 7), routineDays(json("sets" to listOf("weekend"), "showOnHoliday" to true)))
    }

    @Test fun holidayWinsEvenWhenFridayHasItsOwnRoutine() {
        assertEquals(7, routineDay(holiday))
        assertEquals(1, routineDay(monday))
        assertEquals(listOf(7, 5, 6, 0, 1, 2, 3, 4), orderedDays(holiday))
        assertEquals(listOf(1, 2, 3, 4, 5, 6, 0, 7), orderedDays(monday))
        add(run.copy(days = setOf(5, 7)))
        assertEquals(2, rows().map { it.id }.toSet().size)
        assertEquals(1, rows().map { it.group }.toSet().size)
        assertEquals(30, dayProgress(data, holiday).totalMinutes)
        assertEquals(0, dayProgress(data, monday).totalMinutes)
        val holidayId = stored(7).getString("id")
        toggleRoutine(data, holiday, holidayId)
        val history = data.obj("dailyHistory").obj(holiday.toString())
        assertEquals(holidayId, history.objects("routineSnapshots").single().getString("id"))
        assertEquals(30, dayProgress(data, holiday).completedMinutes)
    }

    @Test fun detectOverlapsAcrossSelectedDaysOnlyAndOfferTheFirstSharedGap() {
        add(run.copy(days = setOf(1, 3)))
        add(run.copy(startTime = "09:30", days = setOf(3)))
        add(run.copy(startTime = "10:30", days = setOf(1)))
        assertEquals("10:00", nextSlot(rows(), setOf(1, 3), 540, 30))
        assertEquals("11:00", nextSlot(rows(), setOf(1, 3), 540, 31))
        assertEquals("09:00", nextSlot(rows(), setOf(7), 540, 30))
        assertTrue(conflicts(rows(), run.copy(startTime = "08:30")).isEmpty())
        assertEquals(listOf(3), conflicts(rows(), run.copy(days = setOf(2,3), startTime = "08:31")).map { it.day })
        val before = data.toString()
        assertThrows(IllegalArgumentException::class.java) { add(run.copy(days = setOf(1, 7))) }
        assertEquals(before, data.toString())
        add(run.copy(startTime = "23:50", duration = "20"))
        assertNull(nextSlot(rows(), setOf(1), 1430, 15))
    }

    @Test fun rejectInvalidFieldsAndReadSettingsWithoutChangingThem() {
        listOf(
            run.copy(title = "　"), run.copy(days = emptySet()), run.copy(days = setOf(8)),
            run.copy(category = "unknown"), run.copy(startTime = "24:00"), run.copy(startTime = "1:00"),
            run.copy(duration = "1441"), run.copy(duration = "0"), run.copy(duration = "2.5"),
            run.copy(goal = "0"), run.copy(goal = "8"), run.copy(goal = "01"), run.copy(notification = "-1"),
        ).forEach { assertNotNull(it.problem()) }
        assertNull(run.copy(goal = "7", duration = "1440", notification = "0").problem())
        val settings = data.obj("settings").put("defaultDurationMinutes", 10).put("defaultNotificationMinutes", 20)
        val initial = initialDraft(settings, rows(), 1)
        assertEquals("10", initial.duration)
        assertEquals("20", initial.notification)
        add(run.copy(notification = "0"))
        assertEquals(0, stored(1).getInt("notificationMinutes"))
        stored(1).remove("notificationMinutes")
        assertEquals("", rows().single().draft().notification)
    }

    @Test fun singleEditKeepsOtherDaysAndSharesOnlyWeeklyGoal() {
        add(run.copy(days = setOf(1, 3)))
        stored(1).put("future", "keep")
        stored(3).put("future", "also keep")
        stored(1).obj("weeklyGoal").put("startedAt", "2020-01-01T00:00:00.000Z").put("newField", 4)
        val mondayRow = rows().first()
        val group = mondayRow.group
        val edit = run.copy(title = "朝の散歩", description = "", startTime = "07:00", days = setOf(1, 6))
        saveRoutine(data, monday, edit, listOf(mondayRow))
        assertEquals(setOf(1, 3, 6), rows().map { it.day }.toSet())
        assertTrue(rows().all { it.group == group })
        assertEquals("朝の運動", stored(3).getString("title"))
        assertEquals("朝の散歩", stored(6).getString("title"))
        assertEquals("keep", stored(1).getString("future"))
        assertFalse(stored(1).has("description"))
        assertEquals("2020-01-01T00:00:00.000Z", stored(1).obj("weeklyGoal").getString("startedAt"))
        assertEquals(4, stored(1).obj("weeklyGoal").getInt("newField"))
        saveRoutine(data, monday, edit.copy(goal = "5", days = setOf(1)), rows().filter { it.day == 1 })
        assertTrue(rows().all { it.json.obj("weeklyGoal").getInt("targetPerWeek") == 5 })
        assertTrue(Instant.parse(stored(1).obj("weeklyGoal").getString("startedAt")).isAfter(Instant.parse("2020-01-01T00:00:00Z")))
        val keepId = stored(3).getString("id")
        saveRoutine(data, monday, edit.copy(goal = "", days = setOf(3, 7)), rows())
        assertEquals(setOf(3, 7), rows().map { it.day }.toSet())
        assertTrue(rows().none { it.json.has("weeklyGoal") })
        assertEquals(keepId, stored(3).getString("id"))
        assertEquals("also keep", stored(3).getString("future"))
        deleteRoutines(data, monday, rows())
        assertTrue(rows().isEmpty())
    }

    @Test fun staleEditDoesNotEraseNewerValuesOrAddDuplicateDays() {
        add(run.copy(days = setOf(1, 2)))
        assertThrows(IllegalArgumentException::class.java) {
            saveRoutine(data, monday, run.copy(days = setOf(1, 2), startTime = "15:00"), listOf(rows().first()))
        }
        val source = rows()
        stored(1).put("title", "同期後の値")
        assertThrows(IllegalArgumentException::class.java) { saveRoutine(data, monday, run, source) }
        assertThrows(IllegalArgumentException::class.java) { deleteRoutines(data, monday, source) }
        assertEquals("同期後の値", stored(1).getString("title"))
    }

    @Test fun repairsDuplicateGroupDaysUsingTodaysCompletedIdFirst() {
        add(run.copy(days = setOf(1,2)))
        val other = stored(1).copyJson().put("id", "completed")
        data.arr("routines").put(other)
        data.put("dailyProgress", json("date" to monday.toString(), "completedRoutineIds" to listOf("completed")))
        assertEquals(2, rows().size)
        assertEquals("completed", rows().first { it.day == 1 }.id)
        assertEquals(30, dayProgress(data, monday).completedMinutes)
    }
}
