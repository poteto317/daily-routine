package io.github.poteto317.dailyroutine.core

import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test

class MenuTest {
    @Test fun onlyAdminsSeeTestsAndAccounts() {
        val data = Profile.initial().data
        val ids = menuFor(data, false).map { it.id }
        assertFalse("account-admin" in ids)
        assertFalse("test-matrix" in ids)
        assertEquals("home", ids.first())
        assertEquals("settings", ids.last())
        assertEquals("account-admin", menuFor(data, true).last().id)
        assertTrue(menuFor(data, true).any { it.id == "test-matrix" })
    }

    @Test fun listsFollowTheOldSlotAndHiddenFeaturesAreSkipped() {
        val data = Profile.initial().data
        data.obj("settings").put("menuOrder", JSONArray(listOf("todo-lists", "meal", "meal", "journal")))
        data.obj("settings").obj("visibleFeatures").put("journal", false)
        data.arr("todoLists").put(json("id" to "a", "title" to "近所"))
            .put(json("id" to "b", "title" to "後日", "isHidden" to true))
        val ids = menuFor(data, false).map { it.id }
        assertEquals(listOf("home", "todo-list-a", "meal"), ids.take(3))
        assertFalse("todo-list-b" in ids || "journal" in ids)
        assertEquals(1, ids.count { it == "meal" })
    }
}
