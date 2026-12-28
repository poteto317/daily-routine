package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

/** 購入と家計簿を同じ Session.save の作業用コピーに書く。空欄・0 円は購入履歴だけに残す。 */
internal fun JSONObject.buy(
    item: JSONObject, date: LocalDate, today: LocalDate, amount: Long?, review: PaymentReview? = null,
    product: String = "", store: String = "",
): JSONObject {
    val previous = item.purchases.firstOrNull()?.let { LocalDate.parse(it.word("date")) }
    require(date.year in 1..9999 && date <= today && (previous == null || date >= previous))
    check(!item.optBoolean("done")) { CHANGED }
    return changeItem(item) {
        val before = optJSONObject("schedule")
        val after = cycle()?.afterPurchase(date, previous)?.asJson(before)
        val purchase = json(
            "id" to "purchase-${id()}", "name" to word("name"), "kind" to word("kind"),
            "date" to date.toString(), "amount" to amount, "product" to product.trim(), "store" to store.trim(),
            "before" to before, "after" to after?.copyJson(),
        )
        this@buy.postPurchase(purchase, review)
        put("purchases", JSONArray(listOf(purchase) + purchases))
        put("done", word("kind") != "repeat")
        put("schedule", after ?: JSONObject.NULL)
    }
}

internal fun JSONObject.correct(
    item: JSONObject, purchaseId: String, amount: Long?, store: String, review: PaymentReview? = null,
): JSONObject = changeItem(item) {
    require(amount == null || amount in 0..MAX_YEN)
    val index = purchases.indexOfFirst { it.refId == purchaseId }
    check(index >= 0) { CHANGED }
    val old = purchases[index]
    val changed = old.copyJson().put("amount", amount ?: JSONObject.NULL).put("store", store.trim())
    when (old.word("budget")) {
        "pending" -> this@correct.postPurchase(changed, review)
        "posted" -> this@correct.adjustPurchase(old, changed, review)
        // 連携開始前の履歴から新規支出は作らない。
    }
    getJSONArray("purchases").put(index, changed)
}

internal fun JSONObject.undo(item: JSONObject, review: PaymentReview? = null): JSONObject = changeItem(item) {
    val latest = purchases.firstOrNull() ?: error(CHANGED)
    if (latest.word("budget") == "posted") this@undo.adjustPurchase(latest, null, review)
    if (restoresSchedule()) put("schedule", latest.get("before"))
    getJSONArray("purchases").remove(0)
    put("done", false)
}

private fun JSONObject.postPurchase(purchase: JSONObject, review: PaymentReview?) {
    val amount = purchase.yen
    require(purchase.isNull("amount") || amount != null)
    if (amount == null || amount == 0L) {
        purchase.put("budget", "pending")
        return
    }
    check(review != null && review.day.date.toString() == purchase.word("date")) { REVIEW_CHANGED }
    val selected = review.selected(this, MatchMode.PURCHASE, amount, purchase.refId)
    val date = review.day.date
    val payment = selected.singleOrNull()?.copyJson() ?: newExpense(date, amount, "shopping", review.categoryId)
    val link = json("purchaseId" to purchase.refId, "date" to date.toString(), "amount" to amount)
    payment.put("purchaseLinks", payment.arr("purchaseLinks").put(link))
    replacePayments(date, selected, payment)
    purchase.put("budget", "posted")
}

/** 訂正・取り消しは登録元と購入 ID・日付・元金額が一致する場合だけ反映する。 */
private fun JSONObject.adjustPurchase(old: JSONObject, changed: JSONObject?, review: PaymentReview?) {
    check(review != null && review.day.date.toString() == old.word("date") && review.ids.isEmpty()) { REVIEW_CHANGED }
    val day = review.confirmed(this)
    if (old.yen == changed?.yen) return
    val existing = day.linkedExpense(old) ?: return
    val amount = changed?.yen?.takeIf { it > 0 }
    val single = existing.word("origin") == "shopping"
    // 複数品のレシートでは割当だけを更新し、合計の金額を維持する。
    val next = if (single && amount == null) null else existing.copyJson().apply {
        val links = objects("purchaseLinks").mapNotNull { link ->
            if (link.word("purchaseId") != old.refId) link else amount?.let { link.put("amount", it) }
        }
        put("purchaseLinks", JSONArray(links))
        if (single && amount != null) put("amount", amount)
    }
    replacePayments(day.date, listOf(existing), next)
    if (amount == null) changed?.put("budget", "pending")
}

internal fun adjustmentMessage(purchase: JSONObject, day: CheckoutDay?, amount: Long?): String {
    if (!purchase.has("budget")) return "連携開始前の購入です。家計簿は変更しません。"
    if (purchase.word("budget") == "pending") return "この購入はまだ家計簿に登録されていません。"
    if (day == null) return INVALID_BUDGET
    val expense = day.linkedExpense(purchase) ?: return "対応する支出がないため、購入履歴だけを変更します。"
    return when {
        expense.word("origin") != "shopping" -> "別の会計に含まれています。家計簿の支払合計は変更しません。"
        amount == null || amount == 0L -> "この購入で登録した家計簿の支出も削除します。"
        amount == purchase.yen -> "家計簿に登録済みです。支払合計は変更しません。"
        else -> "家計簿の支出も ${moneyText(amount)} に訂正します。"
    }
}
