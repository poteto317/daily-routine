package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

/** 買い物の編集は表示していた 1 件だけを照合し、同時に変わった他の品目を保持する。 */
internal fun JSONObject.changeItem(
    old: JSONObject?, update: JSONObject.() -> Unit,
): JSONObject {
    val items = getJSONArray("shoppingItems")
    check(validShoppingItems(items)) { INVALID_SHOPPING }
    val list = items.objects().toMutableList()
    val index = if (old == null) -1 else list.originalIndex(old)
    val item = old?.copyJson() ?: json(
        "id" to "shopping-${id()}", "done" to false, "offers" to JSONArray(), "purchases" to JSONArray(),
    )
    item.update()
    item.put("updatedAt", System.currentTimeMillis())
    if (index == -1) list.add(0, item) else list[index] = item
    val next = JSONArray(list)
    check(validShoppingItems(next)) { INVALID_SHOPPING }
    put("shoppingItems", next)
    return item
}

internal fun JSONObject.putItem(
    name: String, kind: ShopKind = ShopKind.ONCE, note: String = "", cycle: Cycle? = null,
    old: JSONObject? = null,
): JSONObject {
    require(name.isNotBlank())
    require((kind == ShopKind.REPEAT) == (cycle != null))
    return changeItem(old) {
        put("done", optBoolean("done") && word("kind") == kind.key)
        put("name", name.trim()).put("kind", kind.key).put("note", note.trim())
        put("schedule", cycle?.asJson(optJSONObject("schedule")) ?: JSONObject.NULL)
    }
}

internal fun JSONObject.removeItem(old: JSONObject) {
    val items = getJSONArray("shoppingItems")
    check(validShoppingItems(items)) { INVALID_SHOPPING }
    items.remove(items.objects().originalIndex(old))
}

internal fun JSONObject.reopenItem(old: JSONObject) = changeItem(old) { put("done", false) }

internal fun JSONObject.deferItem(old: JSONObject, today: LocalDate) = changeItem(old) {
    val current = cycle()
    check(current != null && current.suggested(today)) { CHANGED }
    put("schedule", current.defer(today).asJson(optJSONObject("schedule")))
}

internal fun JSONObject.putOffer(
    old: JSONObject, product: String, store: String = "", amount: Long? = null,
    url: String = "", note: String = "", offerId: String? = null,
): JSONObject = changeItem(old) {
    val link = productLink(url)
    require(product.isNotBlank() && link != null && (amount == null || amount in 0..MAX_YEN))
    val rows = getJSONArray("offers")
    val index = if (offerId == null) rows.length() else offers.indexOfFirst { it.refId == offerId }
    check(index >= 0) { CHANGED }
    val entry = rows.optJSONObject(index) ?: json("id" to "offer-${id()}")
    entry.put("product", product.trim()).put("store", store.trim()).put("note", note.trim())
        .put("url", link).put("amount", amount ?: JSONObject.NULL)
    rows.put(index, entry)
}

internal fun JSONObject.removeOffer(old: JSONObject, offerId: String) = changeItem(old) {
    val index = offers.indexOfFirst { it.refId == offerId }
    check(index >= 0) { CHANGED }
    getJSONArray("offers").remove(index)
}

internal data class PriceSummary(val latest: Long, val lowest: Long, val average: Long)

internal fun JSONObject.priceSummary(): PriceSummary? {
    val amounts = purchases.mapNotNull { it.yen }
    if (amounts.isEmpty()) return null
    val total = amounts.sumOf { it.toBigInteger() }
    val average = (total + (amounts.size / 2).toBigInteger()) / amounts.size.toBigInteger()
    return PriceSummary(amounts.first(), amounts.min(), average.toLong())
}

internal fun JSONObject.purchaseNames(rows: List<JSONObject>): Map<String, String> {
    val wanted = rows.filter { it.word("origin") == "shopping" }
        .associateBy { it.objects("purchaseLinks").firstOrNull()?.word("purchaseId") }
    if (wanted.isEmpty() || !validShoppingItems(arr("shoppingItems"))) return emptyMap()
    return buildMap {
        for (item in objects("shoppingItems")) {
            for (purchase in item.purchases) {
                val row = wanted[purchase.refId] ?: continue
                if (purchase.word("budget") == "posted" && purchase.word("date") == row.word("date") &&
                    purchase.yen == row.yen) put(row.refId, purchase.word("name"))
            }
        }
    }
}
