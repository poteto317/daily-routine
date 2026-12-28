package io.github.poteto317.dailyroutine.logs

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class LogsTest {
    private val data = emptyPayload()
    private val today = LocalDate.of(2027, 1, 3)
    private val yesterday = today.minusDays(1)
    private val monday = LocalDate.of(2026, 12, 28)

    @Test fun journalKeepsSeveralEntriesAndMovesOnlyTheEditedOne() {
        data.saveJournal(yesterday, today, "   ", " 昼 ")
        val entry = data.records(Log.Journal).single()
        assertEquals("無題", entry.text("title"))
        assertEquals("昼", entry.text("content"))
        entry.value.put("futureField", json("tag" to true))
        data.saveJournal(yesterday, today, " 夜 ", "")
        data.saveJournal(today, today, "朝", "")
        data.saveJournal(today, today, "訂正", "昼", entry.ref)
        val moved = data.records(Log.Journal).single { it.id == entry.id }
        assertEquals(today, moved.date)
        assertEquals(today.toString(), moved.text("date"))
        assertEquals(entry.text("createdAt"), moved.text("createdAt"))
        assertTrue(moved.value.obj("futureField").getBoolean("tag"))
        assertEquals(2, data.obj("journalHistory").arr(today.toString()).length())
        val last = data.records(Log.Journal).single { it.date == yesterday }
        assertEquals("夜", last.text("title"))
        data.deleteLog(last.ref)
        assertFalse(data.obj("journalHistory").has(yesterday.toString()))
        assertEquals(2, data.records(Log.Journal).size)
    }

    @Test fun journalValidatesChangedDatesButAllowsEditingAFutureLegacyEntry() {
        assertThrows(IllegalArgumentException::class.java) { data.saveJournal(today, today, "", "  ") }
        val future = today.plusDays(1)
        for (date in listOf(LocalDate.of(1899, 12, 31), future)) {
            assertThrows(IllegalArgumentException::class.java) { data.saveJournal(date, today, "日記", "") }
        }
        val legacy = json("id" to "old", "date" to future.toString(), "title" to "旧形式", "content" to "")
        data.obj("journalHistory").put(future.toString(), legacy)
        val ref = data.records(Log.Journal).single().ref
        data.saveJournal(future, today, "編集", "", ref)
        assertEquals("編集", data.obj("journalHistory").arr(future.toString()).getJSONObject(0).getString("title"))
    }

    @Test fun weekStartsMondayAndOneWeeklyLogSurvivesTheYearBoundary() {
        assertEquals(monday, today.weekStart())
        assertEquals(monday, monday.weekStart())
        assertEquals(monday.plusWeeks(1), today.plusDays(1).weekStart())
        data.saveWeekly(monday, today, "  成果\n  課題")
        val entry = data.records(Log.Weekly).single()
        assertEquals("  成果\n  課題", entry.text("content"))
        assertEquals(monday.toString(), entry.text("weekStart"))
        entry.value.put("future", 7)
        data.saveWeekly(monday, today, "追記", entry.ref)
        val changed = data.records(Log.Weekly).single()
        assertEquals(entry.id, changed.id)
        assertEquals(entry.text("createdAt"), changed.text("createdAt"))
        assertEquals(7, changed.value.getInt("future"))
        assertThrows(IllegalArgumentException::class.java) { data.saveWeekly(monday, today, " \n ", changed.ref) }
        assertThrows(IllegalArgumentException::class.java) { data.saveWeekly(monday.plusWeeks(1), today, "来週") }
        assertThrows(IllegalArgumentException::class.java) { data.saveWeekly(today, today, "日曜") }
        data.deleteLog(changed.ref)
        assertEquals(0, data.obj("weeklyLogHistory").length())
    }

    @Test fun changedOrMissingRecordsCannotBeOverwrittenByStaleFormsOrDeletion() {
        data.saveWeight(today, "65.5", "")
        val ref = data.records(Log.Weight).single().ref
        data.obj("weightHistory").obj(today.toString()).put("updatedAt", "newer")
        assertThrows(IllegalArgumentException::class.java) { data.saveWeight(today, "70", "", ref) }
        assertThrows(IllegalArgumentException::class.java) { data.saveWeight(today, "70", "") }
        assertThrows(IllegalArgumentException::class.java) { data.deleteLog(ref) }
        data.deleteLog(data.records(Log.Weight).single().ref)
        assertThrows(IllegalArgumentException::class.java) { data.saveWeight(today, "70", "", ref) }
    }

    @Test fun weightComparesAgainstPreviousRecordedDayAndNumbersAreFinitePositive() {
        for (invalid in listOf("", "0", "-1", "2abc", "1e400", "NaN", "Infinity")) {
            assertThrows(IllegalArgumentException::class.java) { data.saveWeight(today, invalid, "") }
        }
        data.saveWeight(today.minusDays(3), " 66.8 ", " 朝 ")
        data.saveWeight(today, "６５．５", "夕方")
        val first = data.records(Log.Weight).first()
        data.saveWeight(today, "65.3", " ", first.ref)
        val entries = data.records(Log.Weight)
        assertEquals(2, entries.size)
        assertEquals(first.id, entries.first().id)
        assertFalse(entries.first().value.has("notes"))
        assertEquals("朝", entries.last().text("notes"))
        val points = weightPoints(entries)
        assertEquals(today, points.first().date)
        assertEquals(-1.5, points.first().change!!, 0.0001)
        assertNull(points.last().change)
        assertEquals("+1.2 kg", changeText(1.2))
        assertEquals("0.0 kg", changeText(0.0))
        assertEquals("-1.5 kg", changeText(points.first().change!!))
    }

    @Test fun mealsAreSortedByDateAndTimeAndKeepOptionalWebFieldsWhenEdited() {
        data.saveMeal(yesterday, "snack", "23:50", "みかん", "")
        data.saveMeal(today, "breakfast", "08:05", " トースト ", " 自宅 ")
        data.saveMeal(today, "lunch", "12:30", "ご飯", "")
        data.saveMeal(today, "dinner", "19:00", "鍋", "")
        val meals = data.records(Log.Meal)
        assertEquals(listOf("鍋", "ご飯", "トースト", "みかん"), meals.map { it.text("description") })
        val morning = meals[2]
        assertEquals("自宅", morning.text("notes"))
        morning.value.put("photo", "legacy").put("calories", 400)
        data.saveMeal(today, "breakfast", "08:15", "パン", " ", morning.ref)
        val edited = data.records(Log.Meal).single { it.id == morning.id }
        assertEquals("legacy", edited.text("photo"))
        assertEquals(400, edited.value.getInt("calories"))
        assertFalse(edited.value.has("notes"))
        assertEquals("08:15", edited.text("time"))
        data.deleteLog(meals.last().ref)
        assertFalse(data.obj("mealHistory").has(yesterday.toString()))
        for (time in listOf("", "24:00", "7:05", "12:60", "00:00:00")) {
            assertThrows(IllegalArgumentException::class.java) { data.saveMeal(today, "dinner", time, "鍋", "") }
        }
        assertThrows(IllegalArgumentException::class.java) { data.saveMeal(today, "midnight", "01:02", "鍋", "") }
        assertThrows(IllegalArgumentException::class.java) { data.saveMeal(today, "snack", "01:02", " ", "") }
    }

    @Test fun workoutUsesExerciseSnapshotAndNumericFieldsSpecificToEachType() {
        val bench = data.exercises().first()
        val run = data.exercises().first { it.label == "running" }
        val input = WorkoutInput(today, "strength", bench.id, "60.5", "10", "2", "100")
        data.saveWorkout(input)
        data.saveWorkout(WorkoutInput(yesterday, "running", run.id, calories = "180"))
        val records = data.records(Log.Workout)
        assertEquals(bench.id, records.first().text("exerciseId"))
        assertEquals("60.5 kg × 10 回 × 2 セット", workoutSummary(records.first()))
        assertEquals("180 kcal", workoutSummary(records.last()))
        assertFalse(records.first().value.has("caloriesBurned"))
        assertFalse(records.last().value.has("weightKg"))
        data.saveExercise("strength", "胸の日", bench)
        data.deleteExercise(data.exercises().first())
        val edited = input.copy(date = yesterday, exerciseId = null, sets = "")
        data.saveWorkout(edited, records.first().ref)
        assertFalse(data.obj("workoutRecordHistory").has(today.toString()))
        val moved = data.records(Log.Workout).single { it.id == records.first().id }
        assertEquals("ベンチプレス", moved.text("exerciseName"))
        assertEquals(bench.id, moved.text("exerciseId"))
        assertFalse(moved.value.has("sets"))
        assertThrows(IllegalArgumentException::class.java) { data.saveWorkout(input) }
        data.deleteLog(moved.ref)
        assertEquals(run.id, data.records(Log.Workout).single().text("exerciseId"))
    }

    @Test fun legacyWorkoutsRemainEditableWithoutAnExerciseIdAndCanBeRelinked() {
        val record = json("id" to "legacy", "date" to today.toString(), "label" to "strength",
            "exerciseName" to "旧名", "weightKg" to 5, "reps" to 2, "unknown" to "保つ")
        data.obj("workoutRecordHistory").put(today.toString(), org.json.JSONArray().put(record))
        val input = WorkoutInput(today, "strength", null, "5", "1.5", "2.5")
        data.saveWorkout(input, data.records(Log.Workout).single().ref)
        val kept = data.records(Log.Workout).single()
        assertFalse(kept.value.has("exerciseId"))
        assertEquals("旧名", kept.text("exerciseName"))
        assertEquals("保つ", kept.text("unknown"))
        val bench = data.exercises().first()
        data.saveWorkout(input.copy(exerciseId = bench.id), kept.ref)
        assertEquals(bench.name, data.records(Log.Workout).single().text("exerciseName"))
    }

    @Test fun invalidWorkoutDoesNotAddPartialData() {
        val draft = WorkoutInput(today, "strength", data.exercises().first().id, "5", "10", "1")
        val invalid = listOf(
            draft.copy(exerciseId = null), draft.copy(exerciseId = "missing"),
            draft.copy(label = "running", calories = "3"), draft.copy(weight = "0"),
            draft.copy(reps = "Infinity"), draft.copy(sets = "-1"),
            WorkoutInput(today, "running", "workout-default-running-running", calories = "0"),
        )
        for (input in invalid) assertThrows(IllegalArgumentException::class.java) { data.saveWorkout(input) }
        assertEquals(0, data.obj("workoutRecordHistory").length())
    }
}
