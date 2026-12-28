package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.io.IOException
import java.time.LocalDate
import kotlinx.coroutines.*
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class ReceiptTest {
    private val sent = linkedMapOf("first" to " 食費 ", "second" to "衣料")
    private val result = json("date" to "2028-02-29", "amount" to 800, "categoryIndex" to 2)

    @Test fun validDecodedAgainstSentOrderAndInvalidFieldsAreLeftBlank() {
        assertEquals(ReceiptDraft(LocalDate.parse("2028-02-29"), "800", "second"), decodeReceipt(result, sent))
        for (value in listOf(null, "5", 1.25, 0, -1, 9007199254740992L)) {
            val response = json("date" to "2025-02-29", "amount" to value, "categoryIndex" to value)
            assertEquals(ReceiptDraft(null, "", ""), decodeReceipt(response, sent))
        }
        assertNull(decodeReceipt(null, sent))
        assertThrows(IllegalArgumentException::class.java) { decodeReceipt(json("amount" to 5), sent) }
    }

    @Test fun callableReceivesImageAndAtMostHundredTrimmedNamesWithoutIdentifiers() = runTest {
        val names = (0..100).associate { "ID$it" to " " + "項".repeat(110) + " " }
        val draft = scanReceipt("jpeg", names, { true }) { name, payload ->
            assertEquals("scanBudgetReceipt", name)
            assertEquals(2, payload.length())
            assertEquals("jpeg", payload.getString("image"))
            assertFalse(payload.toString().contains("ID"))
            assertEquals(100, payload.arr("categories").length())
            assertEquals(100, payload.arr("categories").getString(0).length)
            result
        }
        assertEquals("ID1", draft!!.categoryId)
    }

    @Test fun nullResponseNetworkFailureAndAccountSwitchAreDistinct() = runTest {
        assertNull(scanReceipt("jpeg", sent, { true }) { _, _ -> null })
        val failure = runCatching { scanReceipt("jpeg", sent, { true }) { _, _ -> throw IOException() } }
        assertTrue(failure.exceptionOrNull() is IOException)
        var active = true
        val stale = runCatching { scanReceipt("jpeg", sent, { active }) { _, _ -> active = false; result } }
        assertTrue(stale.isFailure)
        var called = false
        val signedOut = runCatching { scanReceipt("jpeg", sent, { false }) { _, _ -> called = true; result } }
        assertTrue(signedOut.isFailure)
        assertFalse(called)
    }

    @Test fun cancellationIgnoresLateResponseEvenWhenCallableDoesNotCooperate() = runTest {
        var shown = false
        val started = CompletableDeferred<Unit>()
        val task = launch {
            scanReceipt("jpeg", sent, { true }) { _, _ ->
                started.complete(Unit)
                withContext(NonCancellable) { delay(10); result }
            }
            shown = true
        }
        started.await()
        task.cancelAndJoin()
        assertFalse(shown)
    }

    @Test fun checkoutCategoriesExcludeMissingNamesAndAmbiguousIds() {
        val data = emptyPayload()
        val food = data.putBudgetEntry(BudgetKind.CATEGORY, "食費")
        val other = data.putBudgetEntry(BudgetKind.CATEGORY, "衣料品")
        data.arr("budgetCategories").put(food.copyJson()).put(JSONObject())
        assertEquals(mapOf(other.refId to "衣料品"), data.checkoutCategories())
    }
}
