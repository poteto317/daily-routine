package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.math.BigInteger
import java.time.LocalDate
import java.time.YearMonth
import org.json.JSONArray
import org.json.JSONObject

internal const val REVIEW_CHANGED = "同じ日の支出かカテゴリが変わりました。最新の内容を確認してください。"

/** 読み込み時の順序を維持し、欠損したカテゴリと ID の重複だけを候補から除く。 */
internal fun JSONObject.checkoutCategories(): Map<String, String> {
    val grouped = objects("budgetCategories").groupBy { it.refId }
    return buildMap {
        for ((id, rows) in grouped) {
            val row = rows.singleOrNull() ?: continue
            val name = row.word("name")
            if (id.isNotBlank() && name.isNotBlank() && row.opt("createdAt") is String) put(id, name)
        }
    }
}

/** 全月で一意な支出 ID と購入 ID を検証する。確認対象の日以外に残る二重計上も防ぐ。 */
internal fun JSONObject.validateLedger(): Set<String> {
    val ids = mutableSetOf<String>()
    val purchases = mutableSetOf<String>()
    val months = buckets
    for (month in months.keys()) {
        val rows = months.optJSONArray(month) ?: error(INVALID_BUDGET)
        for (row in rows.checkedRows(INVALID_BUDGET)) {
            val date = row.word("date")
            val origin = row.word("origin")
            check(row.refId.isNotBlank() && ids.add(row.refId) && dateOrNull(date) != null &&
                date.take(7) == month && (row.opt("amount") as? Number)?.toDouble()?.isFinite() == true &&
                row.opt("createdAt") is String &&
                (!row.has("usedTime") || row.opt("usedTime") is String) &&
                (!row.has("categoryId") || row.opt("categoryId") is String) &&
                (!row.has("origin") || origin in setOf("manual", "shopping", "receipt"))) { INVALID_BUDGET }
            if (!row.has("purchaseLinks")) {
                check(origin != "shopping") { INVALID_BUDGET }
                continue
            }
            val links = row.optJSONArray("purchaseLinks") ?: error(INVALID_BUDGET)
            check(origin != "manual" && (origin != "shopping" || links.length() == 1)) { INVALID_BUDGET }
            for (link in links.checkedRows(INVALID_BUDGET)) {
                val id = link.word("purchaseId")
                check(id.isNotBlank() && purchases.add(id) && dateOrNull(link.word("date")) != null &&
                    (link.yen ?: 0) > 0) { INVALID_BUDGET }
            }
        }
    }
    return purchases
}

internal enum class MatchMode { PURCHASE, RECEIPT }
internal data class ExpenseMatch(val candidates: List<JSONObject>, val suggested: List<String>?)
internal data class CheckoutDay(
    val date: LocalDate, val expenses: List<JSONObject>, val categories: Map<String, String>,
) {
    fun match(mode: MatchMode, amount: Long): ExpenseMatch {
        require(amount in 1..MAX_YEN)
        val candidates = expenses.filter { row ->
            val total = row.yen ?: return@filter false
            val origin = row.word("origin")
            if (total <= 0 || origin == "manual") return@filter false
            if (mode == MatchMode.RECEIPT) {
                if (origin == "shopping") row.objects("purchaseLinks").singleOrNull()?.yen == total else total == amount
            } else {
                val left = row.remainingYen()
                origin != "shopping" && left.signum() > 0 && (origin == "receipt" || left >= amount.toBigInteger())
            }
        }
        val exact = candidates.singleOrNull {
            it.yen == amount && (mode == MatchMode.RECEIPT || it.arr("purchaseLinks").length() == 0)
        }
        // null は判断待ち、空配列は「別の会計として登録」。
        return ExpenseMatch(candidates, when {
            exact != null -> listOf(exact.refId)
            candidates.isEmpty() -> emptyList()
            else -> null
        })
    }

    fun linkedExpense(purchase: JSONObject): JSONObject? {
        if (purchase.word("budget") != "posted" || purchase.word("date") != date.toString()) return null
        return expenses.find { row ->
            (row.word("origin") != "shopping" || row.yen == purchase.yen) &&
                row.objects("purchaseLinks").any { it.word("purchaseId") == purchase.refId && it.yen == purchase.yen }
        }
    }
}

internal fun JSONObject.checkoutDay(date: LocalDate, validate: Boolean = true): CheckoutDay {
    if (validate) validateLedger()
    return CheckoutDay(
        date, monthRows(YearMonth.from(date)).filter { it.word("date") == date.toString() }, checkoutCategories(),
    )
}

internal fun JSONObject.remainingYen(): BigInteger = requireNotNull(yen).toBigInteger() -
    objects("purchaseLinks").sumOf { requireNotNull(it.yen).toBigInteger() }

internal data class PaymentReview(val day: CheckoutDay, val ids: List<String>, val categoryId: String = "") {
    fun confirmed(data: JSONObject, purchaseId: String? = null): CheckoutDay {
        val linked = data.validateLedger()
        check(purchaseId == null || purchaseId !in linked) { REVIEW_CHANGED }
        val latest = data.checkoutDay(day.date, validate = false)
        check(sameJson(JSONArray(day.expenses), JSONArray(latest.expenses))) { REVIEW_CHANGED }
        return latest
    }

    fun selected(data: JSONObject, mode: MatchMode, amount: Long, purchaseId: String? = null): List<JSONObject> {
        val latest = confirmed(data, purchaseId)
        val selected = latest.match(mode, amount).candidates.filter { it.refId in ids }
        check(selected.size == ids.size && selected.count { it.word("origin") != "shopping" } <= 1) { REVIEW_CHANGED }
        val checkNew = mode == MatchMode.RECEIPT || selected.isEmpty()
        if (checkNew && categoryId.isNotEmpty()) {
            check(day.categories[categoryId] != null && day.categories[categoryId] == latest.categories[categoryId]) {
                REVIEW_CHANGED
            }
        }
        selected.forEach {
            val id = it.word("categoryId")
            check(day.categories[id] == latest.categories[id]) { REVIEW_CHANGED }
        }
        return selected
    }
}

/** 選んだ会計だけを置き換える。元の順序、未選択の会計、他の月、未知の属性を保持する。 */
internal fun JSONObject.replacePayments(date: LocalDate, selected: List<JSONObject>, next: JSONObject?) {
    val month = YearMonth.from(date).toString()
    val removed = selected.mapTo(mutableSetOf()) { it.refId }
    val changed = JSONArray()
    for (row in buckets.objects(month)) {
        if (row.refId !in removed) changed.put(row)
        else if (next != null && next.refId == row.refId) changed.put(next)
    }
    if (next != null && next.refId !in removed) changed.put(next)
    buckets.put(month, changed)
}

internal fun JSONObject.postReceipt(amount: Long, review: PaymentReview): JSONObject {
    require(review.day.date.year in 1000..9999)
    val selected = review.selected(this, MatchMode.RECEIPT, amount)
    val base = selected.firstOrNull { it.word("origin") != "shopping" } ?: selected.firstOrNull()
    val receipt = base?.copyJson() ?: newExpense(review.day.date, amount, "receipt")
    receipt.put("amount", amount).put("origin", "receipt")
    receipt.put("purchaseLinks", JSONArray(selected.flatMap { it.objects("purchaseLinks") }))
    receipt.setCategory(review.categoryId)
    replacePayments(review.day.date, selected, receipt)
    return receipt
}
