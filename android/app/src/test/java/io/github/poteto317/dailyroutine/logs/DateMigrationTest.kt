package io.github.poteto317.dailyroutine.logs

import io.github.poteto317.dailyroutine.core.*
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class DateMigrationTest {
    private val data = emptyPayload()
    private val weights = data.obj("weightHistory")
    private val meals = data.obj("mealHistory")

    private fun early(day: Int) = json(
        "id" to "morning-$day", "date" to "2026-08-$day",
        "createdAt" to "2026-08-${day}T22:00:00.000Z", "unknown" to "keep",
    )

    @Test fun onlyUtcKeysMatchingTheOriginalCreationTimeAreMigratedOnce() {
        weights.put("2026-08-11", early(11)).put("2026-08-12", early(12)).put("2026-08-13", JSONObject.NULL)
        val lunch = json("id" to "lunch", "createdAt" to "2026-08-12T03:00:00Z")
        meals.put("2026-08-12", JSONArray().put(early(12)).put(lunch))
        meals.put("2026-08-13", JSONArray().put(json("id" to "already-there")))
        meals.put("2026-08-14", JSONArray().put(early(11)))
        migrateDateKeys(data)
        val migrated = data.obj("weightHistory")
        assertFalse(migrated.has("2026-08-11"))
        assertEquals("morning-11", migrated.obj("2026-08-12").getString("id"))
        assertEquals("2026-08-13", migrated.obj("2026-08-13").getString("date"))
        assertEquals("keep", migrated.obj("2026-08-13").getString("unknown"))
        val after = data.obj("mealHistory")
        assertEquals("lunch", after.objects("2026-08-12").single().getString("id"))
        assertEquals(2, after.objects("2026-08-13").size)
        assertEquals(1, after.objects("2026-08-14").size)
        val before = data.toString()
        migrateDateKeys(data)
        assertEquals(before, data.toString())
    }

    @Test fun blockedConsecutiveMovesNeverLoseAWeightOrMalformedMeals() {
        weights.put("2026-08-11", early(11)).put("2026-08-12", early(12))
        weights.put("2026-08-13", json("id" to "evening", "createdAt" to "2026-08-13T11:00:00Z"))
        meals.put("2026-08-11", JSONArray().put(early(11)))
        meals.put("2026-08-12", "malformed")
        val before = data.toString()
        migrateDateKeys(data)
        assertEquals(before, data.toString())
    }
}
