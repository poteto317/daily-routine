package io.github.poteto317.dailyroutine.finance

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.arr
import io.github.poteto317.dailyroutine.ui.*
import java.math.BigDecimal
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONObject

@Composable
internal fun BudgetMonthPage(
    s: Session, month: YearMonth, summary: BudgetOverview?, details: Boolean,
    onMove: (YearMonth) -> Unit, onEdit: (LocalDate, String?) -> Unit,
    onReceipt: () -> Unit, onCategories: () -> Unit, onAllowance: () -> Unit, onDetails: () -> Unit, onBack: () -> Unit,
) {
    val current = YearMonth.from(s.today)
    val categories = remember(s.data) { s.data.checkoutCategories() }
    val commit = remember { FinanceCommit() }
    var deleting by remember { mutableStateOf<JSONObject?>(null) }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        key(month) {
            LazyColumn(
                Modifier.widthIn(max = 680.dp).fillMaxWidth(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 36.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (details) item { BackHeading("月次サマリー", "家計簿に戻る", onBack) }
                item { MonthControls(month, current, onMove) }
                if (summary == null) {
                    item { Panel { FinanceError(INVALID_BUDGET) } }
                } else if (details) {
                    item { MonthlyBreakdown(summary, onAllowance) }
                    item { BudgetFiles(s, month, summary.expenses.isNotEmpty()) }
                } else {
                    item { BudgetHero(summary, onDetails) }
                    item {
                        Actions {
                            Action("＋ 支出を記録") { onEdit(if (current == month) s.today else month.atDay(1), null) }
                            Secondary("レシートから登録", onClick = onReceipt)
                        }
                    }
                    if (summary.missing.isNotEmpty()) item {
                        MissingDates(summary.missing) { onEdit(it, null) }
                    }
                    item {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) { SectionLabel("支出一覧  ${summary.expenses.size}件") }
                            TextButton(onClick = onCategories) { Text("カテゴリ管理") }
                        }
                        FinanceError(commit.error)
                    }
                    if (summary.expenses.isEmpty()) item {
                        Panel {
                            Caption("この月の支出はまだありません。金額やレシートから最初の支出を記録できます。")
                        }
                    }
                    itemsIndexed(summary.expenses) { _, row ->
                        ExpenseRow(
                            row, categories[row.word("categoryId")], !commit.busy,
                            onEdit = { onEdit(LocalDate.parse(row.word("date")), row.refId) },
                            onDelete = { deleting = row },
                        )
                    }
                    item { BudgetFiles(s, month, summary.expenses.isNotEmpty()) }
                }
            }
        }
    }
    deleting?.let { row ->
        val links = row.arr("purchaseLinks").length()
        val notice = if (links > 0) "関連する購入履歴 ${links} 件は残ります。" else "この操作は元に戻せません。"
        RemoveDialog(
            "支出を削除しますか？",
            "${row.word("date")} の ${moneyText(row.decimal())} を削除します。$notice",
            onDismiss = { deleting = null },
        ) {
            deleting = null
            commit.save(s, { deleteExpense(row) }) { s.message("支出を削除しました。") }
        }
    }
}

@Composable
private fun MonthControls(month: YearMonth, current: YearMonth, onMove: (YearMonth) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        TextButton(onClick = { onMove(month.minusMonths(1)) }, enabled = month > YearMonth.of(1, 1)) { Text("‹ 前月") }
        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                "${month.year}年 ${month.monthValue}月",
                style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
                modifier = Modifier.semantics { heading() },
            )
            if (month != current) TextButton(onClick = { onMove(current) }) { Text("今月に戻る") }
        }
        TextButton(onClick = { onMove(month.plusMonths(1)) }, enabled = month < YearMonth.of(9999, 12)) {
            Text("次月 ›")
        }
    }
}

@Composable
private fun BudgetHero(summary: BudgetOverview, onDetails: () -> Unit) {
    val over = summary.remaining.signum() < 0
    val colors = MaterialTheme.colorScheme
    Surface(
        Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large,
        color = if (over) colors.errorContainer else colors.primaryContainer,
        contentColor = if (over) colors.onErrorContainer else colors.onPrimaryContainer,
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(if (over) "予算オーバー" else "${summary.month.monthValue}月の残り", Modifier.weight(1f), fontWeight = FontWeight.Medium)
                TextButton(
                    onClick = onDetails,
                    colors = ButtonDefaults.textButtonColors(contentColor = LocalContentColor.current),
                ) { Text("月次サマリー ›") }
            }
            Text(
                moneyText(summary.remaining), style = MaterialTheme.typography.headlineLarge,
                fontWeight = FontWeight.Bold,
            )
            Text(
                "支出 ${moneyText(summary.totalExpense)}  /  予算 ${moneyText(summary.allowance)}",
                style = MaterialTheme.typography.bodyMedium,
            )
            if (summary.allowance.signum() > 0) {
                val progress = (summary.totalExpense.toDouble() / summary.allowance.toDouble()).coerceIn(0.0, 1.0)
                LinearProgressIndicator(
                    progress = { progress.toFloat() }, modifier = Modifier.fillMaxWidth(),
                    color = LocalContentColor.current, trackColor = LocalContentColor.current.copy(alpha = 0.14f),
                )
            }
            if (summary.unenteredDays > 0) {
                HorizontalDivider(Modifier.padding(vertical = 4.dp), color = LocalContentColor.current.copy(alpha = 0.20f))
                MoneyLine("今日の支出", summary.todayExpense)
                MoneyLine("1日あたり使える金額", summary.dailyRemainingBudget.max(BigDecimal.ZERO))
            }
        }
    }
}

@Composable
private fun MonthlyBreakdown(summary: BudgetOverview, onAllowance: () -> Unit) {
    Panel("月に使える金額") {
        AllowanceLines(summary.budget)
        MoneyLine("1日あたりの予算", summary.dailyBudget)
        Secondary("収入・固定費・変動費を編集", onClick = onAllowance)
    }
    Highlight(summary.remaining.signum() < 0) {
        MoneyLine("使った金額（${summary.expenses.size}件）", summary.totalExpense)
        MoneyLine(if (summary.remaining.signum() < 0) "予算オーバー" else "残り", summary.remaining, true)
        if (summary.unenteredDays > 0) {
            MoneyLine("1日あたり使える金額", summary.dailyRemainingBudget.max(BigDecimal.ZERO))
            Text(
                "残りを今日と未入力の日の合計 ${summary.unenteredDays} 日で割っています。",
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

@Composable
internal fun AllowanceLines(allowance: Allowance) {
    MoneyLine("収入", allowance.income)
    MoneyLine("固定費", allowance.fixed)
    MoneyLine("変動費", allowance.variable)
    HorizontalDivider()
    MoneyLine("お小遣い", allowance.total, true)
}

private val missingLabel = DateTimeFormatter.ofPattern("d日(E)", Locale.JAPAN)

@Composable
private fun MissingDates(dates: List<LocalDate>, choose: (LocalDate) -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    Panel {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { SectionLabel("未入力の日  ${dates.size}日") }
            if (dates.size > 3) TextButton(onClick = { expanded = !expanded }) {
                Text(if (expanded) "閉じる" else "すべて表示")
            }
        }
        Caption("日付を選んで入力。出費のない日は 0 円で記録できます。")
        Actions {
            for (date in if (expanded) dates else dates.take(3)) {
                OutlinedButton(
                    onClick = { choose(date) }, contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier.semantics { contentDescription = "${date.label()}の支出を記録" },
                ) { Text(missingLabel.format(date)) }
            }
        }
    }
}

@Composable
private fun ExpenseRow(
    row: JSONObject, category: String?, enabled: Boolean, onEdit: () -> Unit, onDelete: () -> Unit,
) {
    val links = row.arr("purchaseLinks").length()
    val source = when (row.word("origin")) {
        "shopping" -> "買い物リスト"
        "receipt" -> if (links > 0) "レシート · 買い物${links}件" else "レシート"
        "manual" -> "手入力"
        else -> if (links > 0) "登録元不明 · 買い物${links}件" else "登録元不明"
    }
    Panel {
        Caption("${LocalDate.parse(row.word("date")).label()}  ${row.usedTime()}  ·  $source")
        MoneyLine(category ?: "未分類", row.decimal(), true)
        Actions {
            Secondary("編集", enabled, onEdit)
            RemoveButton("削除", enabled, onDelete)
        }
    }
}
