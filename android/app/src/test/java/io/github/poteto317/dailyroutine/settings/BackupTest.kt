package io.github.poteto317.dailyroutine.settings

import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.insights.Mode
import io.github.poteto317.dailyroutine.insights.stats
import io.github.poteto317.dailyroutine.routine.rollDay
import io.github.poteto317.dailyroutine.routine.strings
import java.time.LocalDate
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class BackupTest {
    private val today = LocalDate.of(2026, 12, 28)
    private val all = Group.entries.toSet()

    @Test fun webExportNamesCoverAll21FieldsAndNothingPrivate() {
        val data = emptyPayload().put("dailyProgress", json("date" to "2026-12-28", "completedRoutineIds" to listOf("r")))
        data.put("private", "not for export")
        val result = JSONObject(exportBackup(data, all))
        assertEquals("3.0", result.getString("version"))
        assertEquals(23, result.length())
        assertFalse(result.has("dailyProgress") || result.has("dailyHistory") || result.has("private"))
        assertTrue(result.has("progress") && result.has("history"))
        val restored = emptyPayload()
        restoreBackup(restored, result.toString(), all, today)
        data.remove("private")
        assertTrue(sameJson(data, restored))
        assertFalse(JSONObject(exportBackup(emptyPayload(), all)).has("progress"))
    }

    @Test fun oldBackupRestoresOnlyRequestedDataIncludingExplicitEmptyArrays() {
        val data = emptyPayload()
        data.arr("presets").put(json("name" to "週末"))
        data.arr("workTemplates").put(json("id" to "stay"))
        data.obj("settings").put("theme", "dark")
        val text = """{"version":"2.0","presets":[],"settings":{"theme":"light"},"todoLists":false}"""
        restoreBackup(data, text, setOf(Group.PRESETS, Group.RECORDS), today)
        assertEquals("dark", data.obj("settings").getString("theme"))
        assertEquals(0, data.arr("presets").length())
        assertEquals(1, data.arr("workTemplates").length())
    }

    @Test fun malformedInputOrBadShoppingDataNeverPartiallyApplies() {
        val data = emptyPayload()
        val before = data.toString()
        listOf(
            "{}", "[]", """{"routines":["invalid"]}""", """{"routines":[{"title":"x"}]}""",
            """{"settings":{"theme":"dark"},"shoppingItems":[{"id":"invalid"}]}""",
            """{"settings":{"theme":"dark"},"history":{"x":[]}}""",
            """{"settings":{"theme":"dark"},"shoppingItems":null}""",
            """{"presets":[]}extra""",
        ).forEach {
            assertTrue(it, runCatching { restoreBackup(data, it, all, today) }.isFailure)
            assertEquals(before, data.toString())
        }
    }

    @Test fun mixedLegacyJournalsBecomeEditableListsWithoutLosingAttributes() {
        val data = emptyPayload()
        val text = """{"journalHistory":{"2026-12-27":{"text":"旧","extra":3},"2026-12-28":[{"text":"朝"},{"text":"夜"}]}}"""
        restoreBackup(data, text, setOf(Group.RECORDS), today)
        val history = data.obj("journalHistory")
        assertEquals(3, history.arr("2026-12-27").getJSONObject(0).getInt("extra"))
        assertEquals(listOf("朝", "夜"), history.objects("2026-12-28").map { it.getString("text") })
    }

    private fun routine(id: String, day: Int = 1) = json(
        "id" to id, "title" to "朝", "startTime" to "07:00", "daysOfWeek" to listOf(day),
        "duration" to 15, "category" to "health",
    )

    @Test fun progressOnlyUpdatesExistingCalendarAndStatisticsAndSurvivesRollover() {
        val data = emptyPayload()
        data.arr("routines").put(routine("r")).put(routine("more"))
        val earlier = json("id" to "r", "title" to "当時の朝", "extra" to true)
        data.obj("dailyHistory").put(today.toString(), json(
            "date" to today.toString(), "completedRoutineIds" to emptyList<String>(), "routineSnapshots" to listOf(earlier),
        ))
        val text = """{"progress":{"date":"2026-12-28","completedRoutineIds":["r"]},"history":{}}"""
        restoreBackup(data, text, setOf(Group.PROGRESS), today)
        assertEquals(1, stats(data, today, today, Mode.WEEK).completed)
        rollDay(data, today.plusDays(1))
        val day = data.obj("dailyHistory").obj(today.toString())
        assertEquals(listOf("r"), day.arr("completedRoutineIds").strings())
        val rows = day.objects("routineSnapshots")
        assertEquals(listOf("r", "more"), rows.map { it.getString("id") })
        assertTrue(sameJson(earlier, rows.first()))
    }

    @Test fun pastProgressAloneIsArchivedAtItsOriginalDate() {
        val data = emptyPayload()
        data.arr("routines").put(routine("r"))
        val text = """{"progress":{"date":"2026-12-28","completedRoutineIds":["r"]}}"""
        restoreBackup(data, text, setOf(Group.PROGRESS), today.plusDays(1))
        assertEquals(1, stats(data, today, today.plusDays(1), Mode.WEEK).completed)
        assertEquals("2026-12-29", data.obj("dailyProgress").getString("date"))
        assertEquals(0, data.obj("dailyProgress").arr("completedRoutineIds").length())
    }

    @Test fun invalidSelectedSchedulesTodosAndProgressNeverOverwriteOtherData() {
        val row = routine("r")
        for (part in listOf(
            json("routines" to listOf(row, row)),
            json("routines" to listOf(routine("r", 8))),
            json("todoLists" to listOf(JSONObject())),
            json("todoCategories" to listOf(json("name" to "無効"))),
            json("progress" to json("date" to "bad", "completedRoutineIds" to emptyList<String>())),
        )) {
            val data = emptyPayload()
            data.arr("routines").put(routine("keep"))
            val before = data.toString()
            val text = part.put("settings", json("theme" to "dark")).toString()
            assertTrue(text, runCatching { restoreBackup(data, text, all, today) }.isFailure)
            assertEquals(before, data.toString())
            restoreBackup(data, text, setOf(Group.SETTINGS), today)
            assertEquals("dark", data.obj("settings").getString("theme"))
        }
    }

    @Test fun oldUtcMealAndWeightDatesAreMigratedWhenSelected() {
        val data = emptyPayload()
        val text = """{"weightHistory":{"2026-12-27":{"date":"2026-12-27","createdAt":"2026-12-27T17:00:00.000Z","weight":60}}}"""
        restoreBackup(data, text, all, today)
        assertTrue(data.obj("weightHistory").has("2026-12-28"))
    }

    @Test fun publicReleaseCodeControlsUpdateAndInvalidMetadataIsRejected() {
        fun info(code: Any) = json("versionCode" to code, "versionName" to "1.0.0")
        assertEquals("最新版です", releaseStatus(info(5), 5))
        assertTrue(releaseStatus(info(6), 5).contains("1.0.0"))
        assertFalse(releaseStatus(info(4), 5).contains("更新できます"))
        for (bad in listOf(0, -1, 1.5, "2", Long.MAX_VALUE)) {
            assertTrue(runCatching { releaseStatus(info(bad), 1) }.isFailure)
        }
        assertTrue(runCatching { releaseStatus(JSONObject(), 1) }.isFailure)
    }

    @Test fun reorderPreservesHiddenAndUnknownPositions() {
        val data = emptyPayload()
        data.obj("settings").obj("visibleFeatures").put("journal", false)
        data.obj("settings").put("menuOrder", org.json.JSONArray(listOf("meal","journal","future","budget","meal")))
        moveMenu(data, false, "meal", "budget")
        val order = data.obj("settings").arr("menuOrder")
        assertEquals(listOf("budget","journal","future","meal"), (0..3).map { order.getString(it) })
        assertSame(data, moveMenu(data, false, "journal", "budget"))
    }

    @Test fun durationAndRefreshUseWebLimits() {
        assertTrue(numberOptions.all { it.accepts(it.min.toString()) && it.accepts(it.max.toString()) })
        assertTrue(numberOptions.none { it.accepts((it.max + 1).toString()) || it.accepts("") || it.accepts("1.5") })
    }
}
