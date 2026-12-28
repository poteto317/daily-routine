package io.github.poteto317.dailyroutine.core

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class CloudTest {
    @Test fun callableBodyPreservesNumbersNestedListsAndNull() {
        val body = json("items" to listOf(json("name" to "水", "amount" to 100), null))
        val map = body.cloudFields()
        assertEquals(listOf(mapOf("name" to "水", "amount" to 100), null), map["items"])
        assertNull(cloudResult(null))
        assertEquals("水", cloudResult(map)!!.arr("items").getJSONObject(0).getString("name"))
        assertTrue(runCatching { cloudResult("error") }.isFailure)
    }
}
