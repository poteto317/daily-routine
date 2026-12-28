package io.github.poteto317.dailyroutine.core

import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test

class SyncPolicyTest {
    @Test fun changesOnBothSidesRequireAChoiceIncludingTheFirstSync() {
        val first = Profile.initial()
        val edited = first.edit(3) { data, _ -> data.put("presets", JSONArray().put(json("name" to "朝"))) }
        assertEquals(Direction.DOWNLOAD, first.direction(25, "web"))
        assertEquals(Direction.NONE, first.direction(null, null))
        assertEquals(Direction.ASK, edited.direction(25, "web"))
        assertEquals(Direction.UPLOAD, edited.direction(null, null))
        val sent = edited.uploaded(edited.generation, 25, "pixel")
        assertEquals(Direction.NONE, sent.direction(25, "pixel"))
        assertEquals(Direction.DOWNLOAD, sent.direction(25, "other"))
        val dirty = sent.edit(27) { data, _ -> data.arr("presets").put(json("name" to "昼")) }
        assertEquals(Direction.ASK, dirty.direction(24, "other"))
        assertEquals(Direction.ASK, dirty.direction(null, null))
        assertEquals(Direction.UPLOAD, dirty.direction(25, "pixel"))
    }

    @Test fun cancelledDownloadDoesNotChangeDataAndOldWebPayloadPreservesFields() {
        val edited = Profile.initial().edit(3) { data, _ ->
            data.put("dailyProgress", json("date" to "2026-12-28"))
            data.obj("settings").obj("visibleFeatures").put("meal", false)
            data.arr("presets").put(json("name" to "昼"))
        }
        val remote = json("dailyProgress" to null, "settings" to json("visibleFeatures" to json("weather" to false)))
        assertThrows(IllegalStateException::class.java) { edited.downloaded(0, remote, 4, "web") }
        val accepted = edited.downloaded(edited.generation, remote, 4, "web")
        assertFalse(accepted.data.obj("settings").obj("visibleFeatures").getBoolean("meal"))
        assertFalse(accepted.data.obj("settings").obj("visibleFeatures").getBoolean("weather"))
        assertEquals("2026-12-28", accepted.data.obj("dailyProgress").getString("date"))
        assertEquals(1, accepted.data.arr("presets").length())
        assertFalse(accepted.dirty)
        assertTrue(edited.dirty)
    }

    @Test fun oldSessionCannotCommitAfterLogoutAndReturn() {
        val sessions = SessionIds()
        val old = sessions.switch("a")
        sessions.switch("b")
        val latest = sessions.switch("a")
        assertFalse(sessions.matches(old))
        assertTrue(sessions.matches(latest))
    }
}
