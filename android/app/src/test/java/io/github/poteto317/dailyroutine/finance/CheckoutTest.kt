package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.io.IOException
import java.math.BigInteger
import java.time.LocalDate
import java.time.YearMonth
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class CheckoutTest {
    private val date = LocalDate.parse("2026-12-01")
    private val data = emptyPayload()
    private val category = data.putBudgetEntry(BudgetKind.CATEGORY, "食品")
    private val item = data.putItem("パン", ShopKind.REPEAT, cycle = Cycle(7, date))
    private fun review(vararg ids: String, categoryId: String = "") =
        PaymentReview(data.checkoutDay(date), ids.toList(), categoryId)
    private fun rows() = data.checkoutDay(date).expenses
    private fun current() = data.objects("shoppingItems").single()
    private fun buy(amount: Long?, vararg ids: String) = data.buy(current(), date, date, amount, review(*ids))
    private fun correct(amount: Long?, vararg ids: String) =
        data.correct(current(), current().purchases.first().refId, amount, "市場", review(*ids))
    private fun undo() = data.undo(current(), review())

    @Test fun onlyUniqueExactUnusedReceiptAutoSelectsAndManualAndSpentAreExcluded() {
        data.writeExpense(date, 800, date)
        val receipt = data.postReceipt(800, review(categoryId = category.refId))
        fun match(amount: Long) = data.checkoutDay(date).match(MatchMode.PURCHASE, amount)
        assertEquals(listOf(receipt.refId), match(800).suggested)
        assertEquals(1, match(900).candidates.size)
        assertNull(match(900).suggested)
        buy(200, receipt.refId)
        assertEquals(BigInteger.valueOf(600), rows().last().remainingYen())
        assertNull(match(600).suggested)
        assertNull(match(800).suggested)
        buy(600, receipt.refId)
        assertEquals(emptyList<String>(), match(800).suggested)
        assertEquals(2, rows().size)
        assertEquals(category.refId, rows().last().getString("categoryId"))
        assertEquals(listOf(receipt.refId), data.checkoutDay(date).match(MatchMode.RECEIPT, 800).suggested)
        assertEquals(1600, data.monthOverview(YearMonth.from(date), date).totalExpense.toInt())
    }

    @Test fun separatePurchasesAndReceiptCombinationDiscountCorrectionAndRescan() {
        buy(200)
        val first = rows().single().put("extra", true)
        buy(300)
        val second = rows().last()
        val day = data.checkoutDay(date)
        assertEquals(listOf(first.refId), day.match(MatchMode.RECEIPT, 200).suggested)
        assertNull(day.match(MatchMode.RECEIPT, 450).suggested)
        val combined = data.postReceipt(450, review(second.refId, first.refId, categoryId = category.refId))
        assertEquals(first.refId, combined.refId)
        assertTrue(combined.getBoolean("extra"))
        assertEquals(1, rows().size)
        assertEquals(BigInteger.valueOf(-50), combined.remainingYen())
        assertEquals(2, combined.objects("purchaseLinks").size)
        correct(200)
        assertEquals(450, rows().single().getInt("amount"))
        assertEquals(BigInteger.valueOf(50), rows().single().remainingYen())
        undo()
        assertEquals(1, rows().single().objects("purchaseLinks").size)
        buy(50)
        val merged = data.postReceipt(450, review(rows().last().refId, first.refId))
        assertEquals(first.refId, merged.refId)
        assertEquals(2, merged.objects("purchaseLinks").size)
        assertFalse(merged.has("categoryId"))
        assertEquals(1, rows().size)
        data.postReceipt(450, review(merged.refId))
        assertEquals(1, rows().size)
        data.postReceipt(450, review())
        assertEquals(2, rows().size)
        assertNull(data.checkoutDay(date).match(MatchMode.RECEIPT, 450).suggested)
    }

    @Test fun invalidSelectionsLegacyAmountAndCrossMonthDuplicates() {
        val manual = data.writeExpense(date, 800, date)
        val legacy = data.writeExpense(date, 800, date).apply { remove("origin") }
        assertTrue(data.checkoutDay(date).match(MatchMode.PURCHASE, 900).candidates.isEmpty())
        val receipt = data.postReceipt(800, review())
        for (ids in listOf(listOf(manual.refId), listOf(legacy.refId, receipt.refId), listOf(legacy.refId, legacy.refId), listOf("bad"))) {
            assertThrows(IllegalStateException::class.java) { data.postReceipt(800, review(*ids.toTypedArray())) }
        }
        val purchase = buy(0).purchases.first()
        val other = date.minusDays(1)
        val link = json("purchaseId" to purchase.refId, "date" to other.toString(), "amount" to 500)
        data.writeExpense(other, 500, date).put("origin", "shopping").put("purchaseLinks", JSONArray().put(link))
        assertThrows(IllegalStateException::class.java) { correct(500) }
        assertEquals(0, current().purchases.single().getInt("amount"))
    }

    @Test fun blankZeroPostedPendingPostedThenUndoOrDelete() {
        for (empty in listOf(null, 0L)) {
            val id = buy(empty).purchases.single().refId
            assertTrue(rows().isEmpty())
            correct(300)
            assertEquals(300, rows().single().getInt("amount"))
            assertEquals(id, rows().single().objects("purchaseLinks").single().getString("purchaseId"))
            val expenseId = rows().single().refId
            correct(399)
            assertEquals(expenseId, rows().single().refId)
            assertEquals(399, rows().single().getInt("amount"))
            correct(empty)
            assertTrue(rows().isEmpty())
            assertEquals("pending", current().purchases.single().getString("budget"))
            correct(400)
            assertEquals(400, rows().single().getInt("amount"))
            undo()
            assertTrue(rows().isEmpty())
        }
        buy(500)
        data.removeItem(current())
        assertEquals(500, rows().single().getInt("amount"))
    }

    @Test fun deletedDetachedAndHistoricalPurchasesAreNeverReposted() {
        buy(200)
        data.deleteExpense(rows().single())
        correct(250)
        assertTrue(rows().isEmpty())
        undo()
        buy(500)
        val old = rows().single()
        val changed = data.writeExpense(date, 450, date, old = old)
        assertEquals("manual", changed.getString("origin"))
        assertFalse(changed.has("purchaseLinks"))
        undo()
        assertEquals(450, rows().single().getInt("amount"))
        buy(null).purchases.single().remove("budget")
        correct(550)
        assertEquals(1, rows().size)
        assertFalse(current().purchases.single().has("budget"))
        undo()
        assertEquals(1, rows().size)
    }

    @Test fun externalCorrectionDoesNotReattachOldPayment() {
        buy(200)
        rows().single().put("amount", 500)
        val corrected = rows().single()
        assertEquals("manual", corrected.getString("origin"))
        data.writeExpense(date, 200, date, old = corrected)
        undo()
        assertEquals(200, rows().single().getInt("amount"))
    }

    @Test fun staleDayAndRenamedCategoryRejectedBeforeChanges() {
        val old = review(categoryId = category.refId)
        data.putBudgetEntry(BudgetKind.CATEGORY, "食品とお酒", old = category)
        assertThrows(IllegalStateException::class.java) { data.buy(item, date, date, 300, old) }
        assertThrows(IllegalStateException::class.java) { data.postReceipt(300, old) }
        val fresh = review()
        data.writeExpense(date, 100, date)
        assertThrows(IllegalStateException::class.java) { data.postReceipt(300, fresh) }
        assertThrows(IllegalStateException::class.java) { data.buy(item, date, date, 300, fresh) }
        assertTrue(current().purchases.isEmpty())
        assertEquals(1, rows().size)
    }

    @Test fun brokenBudgetIsNeverReplacedAndDeferredAmountIsAvailable() {
        data.obj("budgetData").obj("expenses").put("2026-12", "broken")
        val pending = data.buy(item, date, date, null)
        assertEquals("pending", pending.purchases.single().getString("budget"))
        assertThrows(IllegalStateException::class.java) { data.checkoutDay(date) }
        assertThrows(IllegalStateException::class.java) { data.correct(pending, pending.purchases.first().refId, 220, "") }
        assertEquals("broken", data.obj("budgetData").obj("expenses").getString("2026-12"))
    }

    @Test fun fileFailureCannotPublishOnlyHalfOfAPurchase() {
        val store = ProfileStore(Profile(data, JSONObject())) { throw IOException() }
        val before = store.current
        assertThrows(IOException::class.java) {
            store.commit { profile ->
                profile.edit(1) { updated, _ -> updated.buy(item, date, date, 100, review()) }
            }
        }
        assertSame(before, store.current)
        assertTrue(rows().isEmpty())
        assertTrue(current().purchases.isEmpty())
    }
}
