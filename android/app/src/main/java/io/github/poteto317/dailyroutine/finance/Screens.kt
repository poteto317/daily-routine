package io.github.poteto317.dailyroutine.finance

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.arr
import io.github.poteto317.dailyroutine.core.objects
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import java.time.YearMonth

private enum class BudgetView { HOME, SUMMARY, ALLOWANCE, CATEGORIES, EXPENSE, RECEIPT }

@Composable
fun BudgetScreen(s: Session) = key(s.uid) {
    var view by rememberSaveable { mutableStateOf(BudgetView.HOME) }
    var selectedMonth by rememberSaveable { mutableStateOf<String?>(null) }
    var expenseId by rememberSaveable { mutableStateOf<String?>(null) }
    var expenseDate by rememberSaveable { mutableStateOf("") }
    val current = YearMonth.from(s.today)
    val month = selectedMonth?.let(YearMonth::parse) ?: current
    val summary = remember(s.data, month, s.today) {
        runCatching { s.data.monthOverview(month, s.today) }.getOrNull()
    }
    fun move(next: YearMonth) {
        selectedMonth = next.takeUnless { it == current }?.toString()
    }
    fun home() { view = BudgetView.HOME }
    fun back() {
        if (view == BudgetView.ALLOWANCE) view = BudgetView.SUMMARY else home()
    }
    fun edit(date: LocalDate, id: String?) {
        expenseId = id
        expenseDate = date.toString()
        view = BudgetView.EXPENSE
    }
    fun saved(date: LocalDate) { move(YearMonth.from(date)); home() }
    BackHandler(view != BudgetView.HOME) { back() }
    key(view) {
        when (view) {
            BudgetView.HOME, BudgetView.SUMMARY -> BudgetMonthPage(
                s = s, month = month, summary = summary, details = view == BudgetView.SUMMARY,
                onMove = { move(it) }, onEdit = { date, id -> edit(date, id) },
                onReceipt = { view = BudgetView.RECEIPT },
                onCategories = { view = BudgetView.CATEGORIES },
                onAllowance = { view = BudgetView.ALLOWANCE },
                onDetails = { view = BudgetView.SUMMARY }, onBack = ::home,
            )
            BudgetView.ALLOWANCE -> BudgetSettings(s, false, ::back)
            BudgetView.CATEGORIES -> BudgetSettings(s, true, ::back)
            BudgetView.EXPENSE -> ExpenseEditor(s, expenseId, LocalDate.parse(expenseDate), ::home) { saved(it) }
            BudgetView.RECEIPT -> ReceiptScreen(
                s, onCancel = ::home, onSaved = { saved(it) },
                onManual = { edit(if (month == current) s.today else month.atDay(1), null) },
            )
        }
    }
}

@Composable
fun ShoppingScreen(s: Session) = key(s.uid) {
    val nav = rememberShoppingNavigation()
    val data = s.data
    val items = remember(data) {
        if (validShoppingItems(data.arr("shoppingItems"))) data.objects("shoppingItems") else null
    }
    BackHandler(nav.task != ShopTask.NONE || nav.detailId != null) { nav.back() }
    if (items == null) {
        Page { Panel("買い物リスト") { FinanceError(INVALID_SHOPPING) } }
    } else if (nav.task != ShopTask.NONE) {
        key(nav.task, nav.itemId, nav.childId) {
            // 操作対象は画面を開いた時点で固定し、編集確定時に最新の保存データと照合する。
            val original = rememberOriginal { items.find { it.refId == nav.itemId } }
            ShoppingOperation(s, nav, original)
        }
    } else if (nav.detailId != null) {
        val detail = items.find { it.refId == nav.detailId }
        if (detail != null) ShoppingDetail(s, nav, detail) else MissingItem(nav::back)
    } else {
        ShoppingList(s, nav, items)
    }
}
