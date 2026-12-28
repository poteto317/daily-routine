package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class FinanceTest {
    private val today = LocalDate.parse("2028-02-05")
    private val month = YearMonth.from(today)
    private val data = emptyPayload()

    @Test fun monthlyMoneyUsesSharedTemplatesAndTodaysException() {
        data.putBudgetEntry(BudgetKind.INCOME, "給料", 90_000)
        data.putBudgetEntry(BudgetKind.INCOME, "副業", 10_000)
        data.putBudgetEntry(BudgetKind.FIXED, "家賃", 62_000)
        data.putBudgetEntry(BudgetKind.VARIABLE, "食費", 9_000)
        data.writeExpense(today.minusDays(4), 0, today)
        data.writeExpense(today.minusDays(3), 500, today)
        data.writeExpense(today.minusDays(3), 900, today)
        data.writeExpense(today, 400, today)
        data.writeExpense(today.plusDays(2), 1200, today)
        val summary = data.monthOverview(month, today)
        assertEquals(BigDecimal(29_000), summary.allowance)
        assertEquals(BigDecimal(1_000), summary.dailyBudget)
        assertEquals(BigDecimal(3_000), summary.totalExpense)
        assertEquals(BigDecimal(400), summary.todayExpense)
        assertEquals(BigDecimal(26_000), summary.remaining)
        assertEquals(26, summary.unenteredDays)
        assertEquals(BigDecimal(1_000), summary.dailyRemainingBudget)
        assertEquals(listOf(today.minusDays(2), today.minusDays(1)), summary.missing)
        assertEquals(25, data.monthOverview(month, today.plusDays(1)).unenteredDays)
        val past = data.monthOverview(month.minusMonths(1), today)
        assertTrue(past.missing.isEmpty())
        assertEquals(BigDecimal(29_000), past.remaining)
        assertEquals(0, past.unenteredDays)
        assertEquals(BigDecimal.ZERO, past.dailyRemainingBudget)
    }

    @Test fun zeroOnlyBeforeTodayAndNegativeRemaining() {
        for (offset in 0L..1L) {
            assertThrows(IllegalArgumentException::class.java) { data.writeExpense(today.plusDays(offset), 0, today) }
        }
        assertThrows(IllegalArgumentException::class.java) { data.writeExpense(today, -1, today) }
        val row = data.writeExpense(today, 125.5, today)
        assertEquals("manual", row.getString("origin"))
        val instant = Instant.parse(row.getString("createdAt"))
        assertEquals(instant.atZone(japan).format(DateTimeFormatter.ofPattern("HH:mm")), row.getString("usedTime"))
        assertEquals(BigDecimal("-125.5"), data.monthOverview(month, today).remaining)
        data.deleteExpense(row)
        assertTrue(data.monthOverview(month, today).expenses.isEmpty())
        for (bad in listOf(" ", "-1", "1e4", "1円", "1..2", "Infinity", "0,1")) assertNull(parseMoney(bad))
        assertEquals(330.25, parseMoney(" ３３０．２５ ")!!.toDouble(), 0.0)
    }

    @Test fun moveExpensePreservesMetadataAndDoesNotModifyDeletedCategories() {
        val category = data.putBudgetEntry(BudgetKind.CATEGORY, "  食品　")
        assertEquals("食品", category.getString("name"))
        val old = data.writeExpense(today, 200, today, category.refId).put("unknown", 7)
        data.removeBudgetEntry(BudgetKind.CATEGORY, category)
        assertEquals(category.refId, data.monthOverview(month, today).expenses.single().getString("categoryId"))
        val moved = data.writeExpense(today.minusMonths(1), 500, today, "", old)
        assertEquals(7, moved.getInt("unknown"))
        assertEquals(old.refId, moved.refId)
        assertEquals(old.getString("usedTime"), moved.getString("usedTime"))
        assertFalse(moved.has("categoryId"))
        assertTrue(data.monthOverview(month, today).expenses.isEmpty())
        assertEquals(500, data.monthOverview(month.minusMonths(1), today).expenses.single().getInt("amount"))
        assertThrows(IllegalStateException::class.java) { data.deleteExpense(old) }
    }

    @Test fun nameAndFixedVariableChangesKeepUnknownFieldsAndRejectStaleForms() {
        val original = data.putBudgetEntry(BudgetKind.FIXED, "費用", 400).put("memo", "保つ")
        val updated = data.putBudgetEntry(BudgetKind.VARIABLE, "変動", 700, original)
        assertEquals("variable", updated.getString("kind"))
        assertEquals(original.refId, updated.refId)
        assertEquals("保つ", updated.getString("memo"))
        assertEquals(1, data.objects("budgetExpenseItems").size)
        assertThrows(IllegalStateException::class.java) { data.removeBudgetEntry(BudgetKind.FIXED, original) }
        assertThrows(IllegalArgumentException::class.java) { data.putBudgetEntry(BudgetKind.CATEGORY, "　") }
        assertThrows(IllegalArgumentException::class.java) { data.putBudgetEntry(BudgetKind.INCOME, "給料", 0) }
        data.removeBudgetEntry(BudgetKind.VARIABLE, updated)
        assertTrue(data.objects("budgetExpenseItems").isEmpty())
    }

    @Test fun sortedByDateThenUsedTimeWithJstFallbackThenTimestampThenIndex() {
        fun insert(name: String, timestamp: String, time: String?) {
            data.writeExpense(today, 500, today).apply {
                put("id", name)
                put("createdAt", timestamp)
                if (time == null) remove("usedTime") else put("usedTime", time)
            }
        }
        insert("first", "2028-02-05T00:00:00.000Z", null)
        insert("second", "2028-02-05T00:00:00.000Z", "09:00")
        insert("later", "2028-02-05T00:00:00.001Z", "")
        insert("top", "2028-02-04T13:00:00.000Z", "13:00")
        insert("invalid", "broken", null)
        val sorted = data.monthOverview(month, today).expenses
        assertEquals(listOf("top", "later", "second", "first", "invalid"), sorted.map { it.refId })
    }

    @Test fun monthlyExportPreservesOnlyMatchingCategories() {
        val food = data.putBudgetEntry(BudgetKind.CATEGORY, "食費")
        data.putBudgetEntry(BudgetKind.CATEGORY, "交通")
        data.writeExpense(today, 330, today, food.refId).put("other", true)
        data.writeExpense(today.minusMonths(1), 50, today)
        val exported = JSONObject(data.exportMonth(month).toString())
        assertEquals(2, exported.length())
        assertEquals(food.refId, exported.objects("budgetCategories").single().refId)
        val rows = exported.obj("budgetData").obj("expenses")
        assertEquals(1, rows.length())
        assertTrue(rows.objects("2028-02").single().getBoolean("other"))
    }

    @Test fun allowanceRoundTripAndAtomicReplacement() {
        data.putBudgetEntry(BudgetKind.INCOME, "給料", 900)
        data.putBudgetEntry(BudgetKind.FIXED, "家賃", 300)
        data.putBudgetEntry(BudgetKind.VARIABLE, "食費", 250.5)
        val exported = data.exportAllowance()
        assertEquals("daily-routine-budget-allowance", exported.getString("type"))
        assertEquals(1, exported.getInt("version"))
        Instant.parse(exported.getString("exportDate"))
        val items = parseAllowance(exported.toString())
        val target = emptyPayload()
        val before = target.copyJson()
        items.applyTo(target, before)
        assertEquals(data.arr("budgetIncomeItems").toString(), target.arr("budgetIncomeItems").toString())
        assertEquals(data.arr("budgetExpenseItems").toString(), target.arr("budgetExpenseItems").toString())
        assertThrows(IllegalStateException::class.java) { items.applyTo(target, before) }
        val raw = exported.objects("incomeItems").single().put("other", true)
        exported.arr("incomeItems").put(raw)
        val duplicates = parseAllowance(exported.toString()).income.objects()
        assertNotEquals(duplicates.first().refId, duplicates.last().refId)
        assertFalse(duplicates.first().has("other"))
    }

    @Test fun allowanceRejectsEmptyInvalidMixedVersionAndOversizedInput() {
        val empty = data.exportAllowance().toString()
        data.putBudgetEntry(BudgetKind.INCOME, "給料", 400)
        data.putBudgetEntry(BudgetKind.VARIABLE, "通勤", 200)
        val valid = data.exportAllowance()
        for (bad in listOf(
            empty, "[]", "null", "{}", valid.toString() + "x", " ".repeat(1_048_576) + valid,
            valid.toString().dropLast(1) + ",\"nested\":" + "[".repeat(68) + "]".repeat(68) + "}",
            valid.copyJson().put("version", "1").toString(),
            valid.copyJson().put("expenseItems", JSONArray().put("x")).toString(),
            valid.copyJson().apply { objects("expenseItems").single().put("amount", "200") }.toString(),
            valid.copyJson().apply { objects("expenseItems").single().put("amount", 0) }.toString(),
            valid.copyJson().apply { objects("expenseItems").single().put("kind", "other") }.toString(),
        )) assertTrue(runCatching { parseAllowance(bad) }.isFailure)
    }
}
