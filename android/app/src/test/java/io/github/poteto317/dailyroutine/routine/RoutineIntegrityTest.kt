package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class RoutineIntegrityTest {
    private val monday = LocalDate.of(2026, 12, 28)
    private val run = RoutineDraft("朝の運動", setOf(1), "health", "09:00", "45", goal = "2")

    @Test fun goalSnapshotIsIndependentOfTheRoutineEvenWithinASingleWrite() {
        val data = emptyPayload()
        saveRoutine(data, monday, run)
        val snapshot = data.obj("dailyHistory").obj(monday.toString()).objects("routineSnapshots").single()
        data.objects("routines").single().obj("weeklyGoal").put("targetPerWeek", 7)
        assertEquals(2, snapshot.obj("weeklyGoal").getInt("targetPerWeek"))
    }

    @Test fun archivePreservesCompletionOfAlreadyRemovedRoutineWithoutCountingOtherWeekdays() {
        val data = emptyPayload()
        saveRoutine(data, monday, run.copy(days = setOf(1, 2)))
        val ids = schedule(data, monday).map { it.id }
        data.obj("dailyHistory").remove(monday.toString())
        data.obj("dailyProgress").put("completedRoutineIds", JSONArray(ids + "already-removed"))
        rollDay(data, monday.plusDays(1))
        val past = data.obj("dailyHistory").obj(monday.toString())
        assertEquals(setOf(ids[0], "already-removed"), past.arr("completedRoutineIds").strings().toSet())
        assertEquals(listOf(ids[0]), past.objects("routineSnapshots").map { it.getString("id") })
    }

    @Test fun migratedHistoryWithoutSnapshotsIsCompletedWithoutOverwritingItsMetadata() {
        val data = emptyPayload()
        saveRoutine(data, monday, run)
        val id = schedule(data, monday).single().id
        data.obj("dailyProgress").put("completedRoutineIds", JSONArray().put(id))
        data.obj("dailyHistory").put(monday.toString(),
            json("date" to monday.toString(), "completedRoutineIds" to listOf(id), "extra" to 10))
        rollDay(data, monday.plusDays(1))
        val past = data.obj("dailyHistory").obj(monday.toString())
        assertEquals(10, past.getInt("extra"))
        assertEquals(id, past.objects("routineSnapshots").single().getString("id"))
    }

    @Test fun corruptedDayNumbersCannotBeTreatedAsEveryDayOrSilentlyRemoved() {
        listOf("1", JSONArray().put(1).put(9), JSONArray().put(1).put("invalid")).forEach { raw ->
            val data = emptyPayload()
            saveRoutine(data, monday, run)
            data.objects("routines").single().put("daysOfWeek", raw)
            val before = data.toString()
            assertThrows(IllegalArgumentException::class.java) {
                saveRoutine(data, monday, run.copy(startTime = "11:00"))
            }
            assertEquals(before, data.toString())
        }
    }

    @Test fun readsAllLegacyHolidayFlagsWithWebPrecedence() {
        val row = json("sets" to listOf("holiday", "weekday"), "holidayMode" to "exclude", "showOnHoliday" to true)
        assertEquals((1..5).toSet(), routineDays(row))
        row.remove("holidayMode")
        assertEquals((1..5).toSet() + 7, routineDays(row))
        row.put("isHolidayPriority", true)
        assertEquals(setOf(7), routineDays(row))
        val explicit = json("daysOfWeek" to listOf(0), "holidayBehavior" to "show")
        assertEquals(setOf(0, 7), routineDays(explicit))
        assertEquals(setOf(7), routineDays(explicit.put("holidayBehavior", "only")))
    }

    @Test fun checkedAndDraftedJsonCanRoundTripFromFirestoreNumbers() {
        val data = emptyPayload()
        saveRoutine(data, monday, run)
        val synced = data.objects("routines").single()
        synced.put("duration", 45L).put("extra", JSONObject().put("level", 23L))
        val draftSource = schedule(JSONObject(data.toString()), monday)
        saveRoutine(data, monday, run.copy(title = "朝の散歩"), draftSource)
        val stored = data.objects("routines").single()
        assertEquals(23L, stored.obj("extra").getLong("level"))
        assertEquals("朝の散歩", stored.getString("title"))
    }

    @Test fun staleSourceOrPresetPreventsAccidentalReplacement() {
        val data = emptyPayload()
        saveRoutine(data, monday, run)
        val expected = schedule(data, monday)
        savePreset(data, monday, "朝", "", 1)
        val preset = data.objects("presets").single().copyJson()
        saveRoutine(data, monday, run.copy(title = "編集後"), expected)
        val before = data.toString()
        assertThrows(IllegalArgumentException::class.java) { savePreset(data, monday, "曜日", "", 1, preset, expected) }
        assertThrows(IllegalArgumentException::class.java) { applyPreset(data, monday, preset, setOf(1), expected) }
        assertEquals(before, data.toString())
    }

    @Test fun repeatedCheckAndUndoThenDeletionHasNoStaleIdsOrHistoricalSideEffects() {
        val data = emptyPayload()
        saveRoutine(data, monday, run.copy(days = setOf(1, 3, 7)))
        val one = schedule(data, monday).first()
        repeat(5) { toggleRoutine(data, monday, one.id) }
        assertEquals(setOf(one.id), completedIds(data, monday))
        val before = data.obj("dailyHistory").obj(monday.toString()).toString()
        deleteRoutines(data, monday.plusDays(7), listOf(one))
        assertEquals(before, data.obj("dailyHistory").obj(monday.toString()).toString())
        assertTrue(completedIds(data, monday.plusDays(7)).isEmpty())
        assertEquals(setOf(3, 7), schedule(data, monday.plusDays(7)).map { it.day }.toSet())
    }
}
