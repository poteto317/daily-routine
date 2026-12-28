package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.math.BigDecimal
import java.time.YearMonth
import org.json.JSONArray
import org.json.JSONObject

internal enum class BudgetKind(val label: String, val key: String, val prefix: String) {
    CATEGORY("カテゴリ", "budgetCategories", "budget-category"),
    INCOME("収入", "budgetIncomeItems", "budget-income-item"),
    FIXED("固定費", "budgetExpenseItems", "budget-expense-item"),
    VARIABLE("変動費", "budgetExpenseItems", "budget-expense-item");

    val expense get() = this == FIXED || this == VARIABLE
}

internal fun JSONObject.budgetEntries(kind: BudgetKind): List<JSONObject> =
    objects(kind.key).filter { !kind.expense || it.word("kind") == kind.name.lowercase() }

internal fun JSONObject.putBudgetEntry(
    kind: BudgetKind, name: String, amount: Number? = null, old: JSONObject? = null,
): JSONObject {
    require(name.isNotBlank()) { "名前を入力してください。" }
    val items = getJSONArray(kind.key)
    val row = old?.copyJson() ?: json("id" to "${kind.prefix}-${id()}", "createdAt" to isoNow())
    row.put("name", name.trim())
    if (kind != BudgetKind.CATEGORY) {
        require(amount != null && amount.toDouble().isFinite() && amount.toDouble() > 0) { "0 より大きい金額を入力してください。" }
        row.put("amount", amount)
    }
    if (kind.expense) row.put("kind", kind.name.lowercase())
    if (old == null) items.put(row) else items.put(items.checkedRows(INVALID_BUDGET).originalIndex(old), row)
    return row
}

internal fun JSONObject.removeBudgetEntry(kind: BudgetKind, old: JSONObject) {
    val items = getJSONArray(kind.key)
    // 削除されたカテゴリを参照している支出の ID は Web と同様に残す。
    items.remove(items.checkedRows(INVALID_BUDGET).originalIndex(old))
}

internal data class Allowance(val income: BigDecimal, val fixed: BigDecimal, val variable: BigDecimal) {
    val total: BigDecimal get() = income - fixed - variable
}

internal fun JSONObject.allowance(): Allowance {
    fun total(kind: BudgetKind) = budgetEntries(kind).sumOf { it.decimal() }
    return Allowance(total(BudgetKind.INCOME), total(BudgetKind.FIXED), total(BudgetKind.VARIABLE))
}

internal const val ALLOWANCE_TYPE = "daily-routine-budget-allowance"
internal const val ALLOWANCE_MAX_BYTES = 1024 * 1024

internal fun JSONObject.exportAllowance(): JSONObject = json(
    "type" to ALLOWANCE_TYPE, "version" to 1, "exportDate" to isoNow(),
    "incomeItems" to getJSONArray("budgetIncomeItems"),
    "expenseItems" to getJSONArray("budgetExpenseItems"),
)

internal fun JSONObject.exportMonth(month: YearMonth): JSONObject {
    val rows = monthRows(month).filter { it.word("date").take(7) == month.toString() }
    val categories = rows.map { it.word("categoryId") }.toSet()
    return json(
        "budgetData" to json("expenses" to json(month.toString() to rows)),
        "budgetCategories" to objects("budgetCategories").filter { it.refId in categories },
    )
}

internal data class AllowanceItems(val income: JSONArray, val expenses: JSONArray) {
    val counts: String get() {
        val fixed = expenses.objects().count { it.word("kind") == "fixed" }
        return "収入 ${income.length()} 件・固定費 $fixed 件・変動費 ${expenses.length() - fixed} 件"
    }

    fun applyTo(data: JSONObject, expected: JSONObject) {
        for (key in listOf("budgetIncomeItems", "budgetExpenseItems")) {
            check(sameJson(data.getJSONArray(key), expected.getJSONArray(key))) { CHANGED }
        }
        data.put("budgetIncomeItems", income).put("budgetExpenseItems", expenses)
    }
}

/** 専用の入出力ファイルは Web と同じ許可項目だけを復元し、通常の編集では未知の属性も維持する。 */
internal fun parseAllowance(text: String): AllowanceItems {
    require(text.toByteArray().size <= ALLOWANCE_MAX_BYTES)
    val file = readBackupJson(text)
    require(file.word("type") == ALLOWANCE_TYPE && safeYen(file.opt("version")) == 1L)

    fun parse(key: String, kind: BudgetKind): JSONArray {
        val source = file.getJSONArray(key)
        val used = mutableSetOf<String>()
        val entries = JSONArray()
        repeat(source.length()) { index ->
            val raw = source.getJSONObject(index)
            val name = raw.word("name").trim()
            val amount = raw.opt("amount") as? Number
            require(name.isNotEmpty() && amount != null && amount.toDouble().isFinite() && amount.toDouble() > 0)
            val uid = raw.refId.takeIf { it.isNotEmpty() && !used.contains(it) } ?: "${kind.prefix}-${id()}"
            used.add(uid)
            val entry = json(
                "id" to uid, "name" to name, "amount" to amount,
                "createdAt" to raw.word("createdAt").ifEmpty { isoNow() },
            )
            if (kind.expense) {
                val type = raw.word("kind")
                require(type == "fixed" || type == "variable")
                entry.put("kind", type)
            }
            entries.put(entry)
        }
        return entries
    }
    val items = AllowanceItems(parse("incomeItems", BudgetKind.INCOME), parse("expenseItems", BudgetKind.FIXED))
    require(items.income.length() + items.expenses.length() > 0)
    return items
}
