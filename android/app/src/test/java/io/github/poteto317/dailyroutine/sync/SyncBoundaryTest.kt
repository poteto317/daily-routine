package io.github.poteto317.dailyroutine.sync

import java.net.SocketTimeoutException
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncBoundaryTest {
    @Test fun validMissingDocumentIsNotATimeout() = runTest {
        val result = syncRequest<String?>({ true }) { delay(29_999); null }
        assertNull(result)
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    @Test fun timeoutInvalidatesDelayedTransactionBeforeCommit() = runTest {
        lateinit var check: () -> Unit
        val result = runCatching {
            syncRequest({ true }) {
                check = it
                delay(30_001)
                error("遅延結果が届いた")
            }
        }
        assertTrue(result.exceptionOrNull() is SocketTimeoutException)
        assertEquals(30_000L, testScheduler.currentTime)
        assertThrows(CancellationException::class.java) { check() }
    }

    @Test fun userCancellationAlsoStopsAnOutstandingSdkCallback() = runTest {
        lateinit var guard: () -> Unit
        val request = launch(start = CoroutineStart.UNDISPATCHED) {
            syncRequest({ true }) {
                guard = it
                awaitCancellation()
            }
        }
        request.cancelAndJoin()
        assertThrows(CancellationException::class.java) { guard() }
    }

    @Test fun invalidatingTheSessionStopsTheTransactionAndDropsResults() = runTest {
        var active = false
        var started = false
        val stale = runCatching { syncRequest({ active }) { started = true } }
        assertTrue(stale.exceptionOrNull() is CancellationException)
        assertFalse(started)
        active = true
        val expired = runCatching { syncRequest({ active }) { active = false; "old" } }
        assertTrue(expired.exceptionOrNull() is CancellationException)
    }

    @Test fun syncJsonRoundTripsNestedNullUnknownFieldsAndNumericTypes() {
        val raw = mapOf("dailyProgress" to null, "routines" to listOf(
            mapOf("id" to "x", "future" to listOf(1L, true, 0.5, null)),
        ))
        val json = raw.toJson()
        assertTrue(json.has("dailyProgress"))
        assertTrue(json.isNull("dailyProgress"))
        assertEquals(raw, json.toFields())
        assertThrows(IllegalArgumentException::class.java) { mapOf("unsupported" to Any()).toJson() }
        assertThrows(IllegalArgumentException::class.java) {
            JSONObject().put("nested", JSONArray().put(JSONArray())).toFields()
        }
    }

    @Test fun sizeWarningUsesUtf8AndTheLargestIndividualDocument() {
        val keyBytes = """{"settings":{"text":""},"dailyHistoryMonths":[]}""".toByteArray().size
        fun base(bytes: Int) = MonthlyData(mapOf("settings" to mapOf("text" to "a".repeat(bytes - keyBytes))), emptyMap())
        base(786_431).checkSize(false, "s1", "phone")
        val warning = assertThrows(LargeUploadException::class.java) { base(786_432).checkSize(false, "s1", "phone") }
        assertEquals(786_432, warning.bytes)
        base(786_432).checkSize(true, "s1", "phone")
        val small = mapOf("entries" to mapOf("note" to "あ".repeat(150_000)))
        MonthlyData(emptyMap(), mapOf("2026-01" to small, "2026-02" to small)).checkSize(false, "s1", "phone")
        val large = mapOf("entries" to mapOf("note" to "あ".repeat(270_000)))
        assertThrows(LargeUploadException::class.java) {
            MonthlyData(emptyMap(), mapOf("2026-01" to large)).checkSize(false, "s1", "phone")
        }
        assertThrows(IllegalArgumentException::class.java) { base(1_048_577).checkSize(true, "s1", "phone") }
        assertThrows(IllegalArgumentException::class.java) { base(1_048_575).checkSize(true, "s1", "phone") }
    }
}
