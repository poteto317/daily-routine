package io.github.poteto317.dailyroutine.core

import java.time.LocalDate
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class StoreTest {
    @Test fun firestoreIntegersAndJsonNumbersRepresentTheSameEdit() {
        assertTrue(sameJson(json("age" to 12L), json("age" to 12)))
        assertTrue(sameJson(12.0, 12))
        assertFalse(sameJson(Long.MAX_VALUE, Long.MAX_VALUE - 1))
        assertFalse(sameJson(11.9, 12))
    }

    @Test fun firstOpenHasAllWebFieldsButNoUserChanges() {
        val state = Profile.initial()
        assertEquals(21, state.data.length())
        assertTrue(state.data.isNull("dailyProgress"))
        assertEquals(30, state.data.obj("settings").getInt("defaultDurationMinutes"))
        assertEquals(0, state.data.arr("workoutExercises").length())
        assertFalse(state.dirty)
        assertEquals(state, state.edit(1234) { _, _ -> })
    }

    @Test fun equalTimestampsAndAnEditWhileUploadingDoNotHideChanges() {
        val first = Profile.initial().edit(42) { data, _ -> data.put("future", "保持") }
        val second = first.edit(42) { data, _ -> data.put("journalHistory", json("x" to "編集")) }
        assertTrue(second.generation > first.generation)
        assertTrue(second.editedAt > first.editedAt)
        assertTrue(second.uploaded(first.generation, 55, "Pixel").dirty)
        assertFalse(second.uploaded(second.generation, 56, "Pixel").dirty)
        assertEquals("保持", Profile.decode(second.encode()).data.getString("future"))
        assertFalse(first.data.obj("journalHistory").has("x"))
    }

    @Test fun localOnlySettingsAndFailedWritesNeverMarkAsSynced() {
        val store = ProfileStore(Profile.initial()) { throw java.io.IOException("disk full") }
        assertThrows(java.io.IOException::class.java) {
            store.commit { it.edit(2) { data, local ->
                data.put("journalHistory", json("a" to "A"))
                local.put("panel", "open")
            } }
        }
        assertEquals(0L, store.current.generation)
        assertFalse(store.current.local.has("panel"))
        assertFalse(store.current.data.obj("journalHistory").has("a"))
        assertFalse(store.current.edit(3) { _, local -> local.put("theme", 1) }.dirty)
    }

    @Test fun invalidFilesFailInsteadOfBecomingEmpty() {
        listOf("{", "{}", """{"data":{},"local":{}}""",
            Profile.initial().encode().replace("\"routines\":[]", "\"routines\":true")
        ).forEach { assertTrue(runCatching { Profile.decode(it) }.isFailure) }
    }

    @Test fun holidaysMatchWeb() {
        listOf("2026-01-01", "2026-01-12", "2026-03-20", "2026-09-23", "2027-03-22")
            .forEach { assertTrue(it, isHoliday(LocalDate.parse(it))) }
        assertFalse(isHoliday(LocalDate.parse("2026-01-13")))
    }
}
