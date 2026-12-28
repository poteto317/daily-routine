package io.github.poteto317.dailyroutine.routine

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class PresetTest {
    private val data = emptyPayload()
    private val today = LocalDate.of(2026, 12, 28)
    private val walk = RoutineDraft(title = "散歩", days = setOf(1, 2), goal = "3", notification = "5")
    private fun rows() = schedule(data, today)
    private fun presets() = data.objects("presets")

    private fun create() {
        saveRoutine(data, today, walk)
        saveRoutine(data, today, walk.copy(title = "起床", startTime = "06:30", days = setOf(1)))
        savePreset(data, today, "  朝  ", "  休日用  ", 1)
    }

    @Test fun creatingUsesSortedTemplatesAndDuplicationIsIndependent() {
        create()
        val source = presets().single().put("unknown", 10)
        assertEquals("朝", source.getString("name"))
        assertEquals("休日用", source.getString("description"))
        val templates = source.objects("routineTemplates")
        assertEquals(listOf("起床", "散歩"), templates.map { it.getString("title") })
        assertEquals(5, templates.first().getInt("notificationMinutes"))
        assertFalse(templates.any { it.has("id") || it.has("groupId") || it.has("daysOfWeek") || it.has("weeklyGoal") })
        duplicatePreset(data, source)
        val copy = presets().last()
        assertEquals("朝のコピー", copy.getString("name"))
        assertNotEquals(source.getString("id"), copy.getString("id"))
        templates.first().put("title", "変更")
        assertEquals("起床", copy.objects("routineTemplates").first().getString("title"))
        reorderPresets(data, presets().map { it.getString("id") }, 1, 0)
        assertEquals("朝のコピー", presets().first().getString("name"))
        savePreset(data, today, "夜", " ", 2, source)
        assertFalse(presets().last().has("description"))
        assertEquals(10, presets().last().getInt("unknown"))
        assertEquals("散歩", presets().last().objects("routineTemplates").single().getString("title"))
        deletePreset(data, copy)
        assertEquals("夜", presets().single().getString("name"))
    }

    @Test fun appliesAsOneNewGroupPerTemplateAndPreservesOtherDaysAndHistory() {
        create()
        toggleRoutine(data, today, rows().first().id)
        val old = rows()
        val preset = presets().single()
        val monday = old.filter { it.day == 1 }
        applyPreset(data, today, preset, setOf(1, 7), monday)
        val after = rows()
        assertEquals(old.single { it.day == 2 }.id, after.single { it.day == 2 }.id)
        assertEquals(5, after.map { it.id }.distinct().size)
        assertTrue(after.none { row -> monday.any { it.id == row.id } })
        val groups = after.filter { it.day != 2 }.groupBy { it.group }.values
        assertEquals(2, groups.size)
        assertTrue(groups.all { g -> g.map { it.day }.toSet() == setOf(1, 7) && g.map { it.title }.distinct().size == 1 })
        assertEquals(0, dayProgress(data, today).completedMinutes)
        assertEquals(0, data.obj("dailyProgress").arr("completedRoutineIds").length())
        assertTrue(after.filter { it.day == 7 }.none { it.json.has("weeklyGoal") })
    }

    @Test fun rejectsUnconfirmedReplacementsConcurrentUpdatesAndInvalidOrEmptyDays() {
        create()
        val selected = presets().single().copyJson()
        assertThrows(IllegalArgumentException::class.java) { applyPreset(data, today, selected, setOf(1), emptyList()) }
        assertThrows(IllegalArgumentException::class.java) { applyPreset(data, today, selected, emptySet(), emptyList()) }
        assertThrows(IllegalArgumentException::class.java) { savePreset(data, today, "  ", "", 1) }
        assertThrows(IllegalArgumentException::class.java) { savePreset(data, today, "空", "", 7) }
        presets().single().put("updatedAt", "changed")
        assertThrows(IllegalArgumentException::class.java) { savePreset(data, today, "上書き", "", 1, selected) }
        assertThrows(IllegalArgumentException::class.java) { applyPreset(data, today, selected, setOf(7), emptyList()) }
        val broken = presets().single().put("routineTemplates", org.json.JSONArray().put(JSONObject()))
        val before = data.toString()
        assertThrows(IllegalArgumentException::class.java) { applyPreset(data, today, broken, setOf(1), rows().filter { it.day == 1 }) }
        assertEquals(before, data.toString())
    }

    @Test fun legacyTemplatesAreDeduplicatedByTitleAndTimeAndInvalidRowsIgnored() {
        create()
        val preset = presets().single()
        val original = preset.objects("routineTemplates").first()
        preset.arr("routineTemplates").put(original.copyJson().put("duration", 60))
            .put(original.copyJson().put("startTime", "27:00"))
            .put(original.copyJson().put("title", "数値不正").put("duration", "30"))
            .put(original.copyJson().put("category", "bad"))
            .put(original.copyJson().put("title", "開始時刻違い").put("startTime", "05:00"))
        assertEquals(listOf("05:00", "06:30", "09:00"), templates(preset).map { it.getString("startTime") })
    }
}
