package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

private val clockFormat = DateTimeFormatter.ofPattern("HH:mm", Locale.JAPAN).withZone(japan)
private fun JSONObject.createdInstant() = runCatching { Instant.parse(word("createdAt")) }.getOrNull()
internal fun JSONObject.usedTime(createdAt: Instant? = createdInstant()): String =
    word("usedTime").ifEmpty { createdAt?.let(clockFormat::format) ?: "00:00" }

private data class SortKey(val row: JSONObject, val index: Int) {
    val instant = row.createdInstant()
    val time = row.usedTime(instant)
}

private fun sortedExpenses(rows: List<JSONObject>) = rows.mapIndexed { i, row -> SortKey(row, i) }
    .sortedWith(
        compareByDescending<SortKey> { it.row.word("date") }
            .thenByDescending { it.time }.thenByDescending { it.instant }
            .thenByDescending { it.row.word("createdAt") }.thenByDescending { it.index },
    ).map { it.row }

internal data class BudgetOverview(
    val month: YearMonth, val expenses: List<JSONObject>, val budget: Allowance, val todayExpense: BigDecimal,
    val unenteredDays: Int, val missing: List<LocalDate>,
) {
    val allowance = budget.total
    val totalExpense = expenses.sumOf { it.decimal() }
    val remaining = allowance - totalExpense
    val dailyBudget = allowance.max(BigDecimal.ZERO).divide(month.lengthOfMonth().toBigDecimal(), 0, RoundingMode.HALF_UP)
    val dailyRemainingBudget = if (unenteredDays == 0) BigDecimal.ZERO
        else remaining.divide(unenteredDays.toBigDecimal(), 0, RoundingMode.HALF_UP)
}

internal fun JSONObject.monthOverview(month: YearMonth, today: LocalDate): BudgetOverview {
    val rows = monthRows(month)
    val current = YearMonth.from(today) == month
    val entered = mutableSetOf<LocalDate>()
    var todayAmount = BigDecimal.ZERO
    for (row in rows) {
        val date = dateOrNull(row.word("date"))
        check(date != null && YearMonth.from(date) == month) { INVALID_BUDGET }
        // 今日は入力済みでも分母に含め、今日以降の 0 円は確定と見なさない。
        if (date == today) todayAmount += row.decimal()
        else if (date < today || row.decimal().signum() != 0) entered.add(date)
    }
    val missing = if (current) (1 until today.dayOfMonth).map(month::atDay).filterNot(entered::contains)
        else emptyList()
    return BudgetOverview(
        month, sortedExpenses(rows), allowance(), todayAmount,
        if (current) month.lengthOfMonth() - entered.size else 0, missing,
    )
}

internal val JSONObject.buckets: JSONObject get() = getJSONObject("budgetData").getJSONObject("expenses")
internal fun JSONObject.monthRows(month: YearMonth): List<JSONObject> {
    val key = month.toString()
    val all = buckets
    if (!all.has(key)) return emptyList()
    val rows = all.optJSONArray(key) ?: error(INVALID_BUDGET)
    return rows.checkedRows(INVALID_BUDGET).map { it.reconciled() }
}

/** 外部編集の後で日付・金額を元に戻しても、解除した購入との対応は復活させない。 */
internal fun JSONObject.reconciled(): JSONObject {
    val links = optJSONArray("purchaseLinks") ?: return this
    val sameDay = links.objects().filter { it.word("date") == word("date") }
    val detached = word("origin") == "shopping" &&
        (sameDay.size != 1 || sameDay.first().yen != yen)
    if (!detached && sameDay.size == links.length()) return this
    return copyJson().apply {
        if (detached) put("origin", "manual")
        if (detached || sameDay.isEmpty()) remove("purchaseLinks") else put("purchaseLinks", JSONArray(sameDay))
    }
}

internal fun newExpense(date: LocalDate, amount: Number, origin: String, categoryId: String = ""): JSONObject {
    val created = isoNow()
    return json(
        "id" to "expense-${id()}", "date" to date.toString(), "amount" to amount,
        "origin" to origin, "createdAt" to created, "usedTime" to clockFormat.format(Instant.parse(created)),
    ).apply { setCategory(categoryId) }
}

internal fun JSONObject.setCategory(categoryId: String) {
    if (categoryId.isBlank()) remove("categoryId") else put("categoryId", categoryId)
}

internal fun JSONObject.writeExpense(
    date: LocalDate, amount: Number, today: LocalDate, categoryId: String = "", old: JSONObject? = null,
): JSONObject {
    require(date.year in 1..9999)
    val value = amount.toDouble()
    require(value.isFinite() && (value > 0 || value == 0.0 && date < today)) {
        "0 円は今日より前の日だけ記録できます。"
    }
    if (categoryId.isNotEmpty() && categoryId != old?.word("categoryId")) {
        check(checkoutCategories().containsKey(categoryId)) { CHANGED }
    }
    val next = if (old == null) newExpense(date, amount, "manual", categoryId)
        else old.reconciled().copyJson().apply {
            put("date", date.toString())
            put("amount", amount)
            setCategory(categoryId)
        }.reconciled()
    val month = YearMonth.from(date)
    val key = month.toString()
    val destination = monthRows(month)
    if (old != null) {
        val source = YearMonth.parse(old.word("date").take(7))
        val position = monthRows(source).originalIndex(old)
        if (month == source) {
            buckets.getJSONArray(key).put(position, next)
            return next
        }
        check(destination.none { it.refId == next.refId }) { CHANGED }
        buckets.getJSONArray(source.toString()).remove(position)
    }
    buckets.put(key, buckets.arr(key).put(next))
    return next
}

internal fun JSONObject.deleteExpense(old: JSONObject) {
    val month = YearMonth.parse(old.word("date").take(7))
    val position = monthRows(month).originalIndex(old)
    buckets.getJSONArray(month.toString()).remove(position)
}
