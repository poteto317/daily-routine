package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class ShoppingTest {
    private val today = LocalDate.parse("2026-12-29")
    private val cycle = Cycle(14, today.plusDays(2))
    private val data = emptyPayload()

    @Test fun cycleSuggestionDeferralAndFixedDatesAcrossYearBoundary() {
        assertFalse(cycle.suggested(today.minusDays(1)))
        assertTrue(cycle.suggested(today))
        val deferred = cycle.defer(today)
        assertEquals(Cycle(17, LocalDate.parse("2027-01-03"), deferred = true), deferred)
        assertFalse(deferred.suggested(LocalDate.parse("2027-01-02")))
        assertTrue(deferred.suggested(LocalDate.parse("2027-01-03")))
        val fixed = cycle.copy(automatic = false).defer(LocalDate.parse("2027-01-05"))
        assertEquals(LocalDate.parse("2027-01-08"), fixed.due)
        assertEquals(14, fixed.days)
        assertEquals(3650, cycle.copy(days = 3650).defer(today).days)
        assertFalse(cycle.copy(days = 1).suggested(today.plusDays(1)))
        assertTrue(cycle.copy(days = 3650).suggested(today.minusDays(1)))
    }

    @Test fun priceCyclesAdjustHalfOfDifferenceWithQuarterStepLimit() {
        val start = LocalDate.parse("2026-12-01")
        for ((elapsed, days) in listOf(0L to 14, 1L to 10, 10L to 12, 13L to 13, 15L to 15, 18L to 16, 60L to 18)) {
            val date = start.plusDays(elapsed)
            assertEquals(Cycle(days, date.plusDays(days.toLong())), cycle.afterPurchase(date, start))
        }
        assertEquals(14, cycle.copy(automatic = false).afterPurchase(today, start).days)
        assertEquals(LocalDate.parse("2028-02-29"), cycle.afterPurchase(LocalDate.parse("2028-02-15"), null).due)
    }

    @Test fun repeatBuysUndoOnlyRestoreUnchangedScheduleAndKeepUnknownMetadata() {
        val item = data.putItem("洗剤", ShopKind.REPEAT, cycle = cycle)
        item.getJSONObject("schedule").put("source", "web")
        val first = data.buy(item, today.minusDays(10), today, null)
        val second = data.buy(first, today, today, 0)
        assertEquals(Cycle(12, today.plusDays(12)), second.cycle())
        assertEquals("web", second.obj("schedule").getString("source"))
        val undone = data.undo(second)
        assertEquals(first.cycle(), undone.cycle())
        val deferred = data.deferItem(undone, today.plusDays(5))
        val undoAgain = data.undo(deferred)
        assertEquals(deferred.cycle(), undoAgain.cycle())
        assertEquals("web", undoAgain.obj("schedule").getString("source"))
        assertThrows(IllegalStateException::class.java) { data.deferItem(undoAgain, today) }
    }

    @Test fun itemAndOfferEditingPreserveUnknownMetadata() {
        val wish = data.putItem("  お茶 ", ShopKind.WISH, " 無糖 ").put("other", "残す")
        val offered = data.putOffer(wish, " A ", " 店 ", 350, " https://example.com/お茶 ", " 緑茶 ")
        val offer = offered.offers.single().put("other", 3)
        val updated = data.putOffer(offered, "B", "店2", null, note = "紅茶", offerId = offer.refId)
        assertEquals("残す", updated.getString("other"))
        assertEquals(3, updated.offers.single().getInt("other"))
        assertEquals("B", updated.offers.single().getString("product"))
        assertTrue(updated.offers.single().isNull("amount"))
        assertThrows(IllegalStateException::class.java) { data.removeItem(wish) }
        val removed = data.removeOffer(updated, offer.refId)
        assertTrue(removed.offers.isEmpty())
        val bought = data.buy(removed, today, today, null, product = "B", store = "店2")
        assertTrue(bought.getBoolean("done"))
        val reopened = data.reopenItem(bought)
        assertFalse(reopened.getBoolean("done"))
        val edited = data.putItem("別名", old = reopened)
        assertEquals("お茶", edited.purchases.single().getString("name"))
        assertEquals("B", edited.purchases.single().getString("product"))
        assertEquals("店2", edited.purchases.single().getString("store"))
        data.removeItem(edited)
        assertTrue(data.objects("shoppingItems").isEmpty())
        assertTrue(data.objects("todoLists").isEmpty())
    }

    @Test fun purchaseDatesHistoryAndPriceSummary() {
        val item = data.putItem("りんご", ShopKind.REPEAT, cycle = cycle)
        val first = data.buy(item, today.minusDays(1), today, null)
        assertThrows(IllegalArgumentException::class.java) { data.buy(first, today.minusDays(2), today, null) }
        assertThrows(IllegalArgumentException::class.java) { data.buy(first, today.plusDays(1), today, null) }
        val second = data.buy(first, today, today, 0)
        val third = data.buy(second, today, today, 300, PaymentReview(data.checkoutDay(today), emptyList()))
        assertEquals(PriceSummary(300, 0, 150), third.priceSummary())
        assertEquals(3, third.purchases.size)
        assertEquals("posted", third.purchases.first().getString("budget"))
        assertEquals("pending", third.purchases[1].getString("budget"))
        assertTrue(third.purchases.last().isNull("amount"))
    }

    @Test fun japaneseDigitInputOnlySafeYenAndPlainWebLinks() {
        assertEquals(398L, parseYen("　３９８ "))
        assertEquals(0L, parseYen("0"))
        for (bad in listOf("1.5", "1e4", "-1", "9007199254740992", "1円")) assertNull(parseYen(bad))
        assertEquals("https://example.com/%E3%81%8A%E8%8C%B6", productLink(" https://example.com/お茶 "))
        assertEquals("http://example.com/", productLink("http://example.com"))
        for (bad in listOf(
            "javascript:alert(0)", "//example.com", "https:/example.com", "https://a:b@example.com",
            "https://user@example.com", "https://example.com\\@other.com", "https://ex.com\n/x", "intent://test",
        )) assertNull(productLink(bad))
    }

    @Test fun restorationRejectsDuplicateIdsInvalidSchedulesFuturePurchasesAndMalformedEntries() {
        val item = data.putItem("米", ShopKind.REPEAT, cycle = cycle)
        val bought = data.buy(item, today, today, 0)
        fun valid(vararg entries: JSONObject, on: LocalDate = today) = canRestoreShoppingItems(JSONArray(entries.toList()), on)
        assertTrue(valid(bought))
        assertTrue(valid())
        assertFalse(valid(bought, on = today.minusDays(1)))
        assertFalse(valid(bought, bought))
        assertFalse(valid(bought, bought.copyJson().put("id", "different")))
        assertFalse(valid(bought.copyJson().apply { obj("schedule").put("days", 3651) }))
        assertFalse(valid(bought.copyJson().apply { obj("schedule").put("due", "2026-02-29") }))
        assertFalse(valid(bought.copyJson().apply { purchases.single().put("budget", "old") }))
        assertFalse(valid(bought.copyJson().apply { purchases.single().put("amount", "100") }))
        assertFalse(valid(bought.copyJson().apply { purchases.single().put("amount", -1) }))
        assertFalse(valid(bought.copyJson().put("done", true)))
        assertFalse(canRestoreShoppingItems(JSONArray().put(3), today))
    }
}
