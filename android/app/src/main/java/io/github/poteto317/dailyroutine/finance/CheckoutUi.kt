package io.github.poteto317.dailyroutine.finance

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import org.json.JSONObject

private data class Choice(val ids: List<String>?) : java.io.Serializable

@Composable
internal fun rememberCheckout(s: Session, date: LocalDate): CheckoutDay? {
    val data = s.data
    val valid = remember(data) { runCatching { data.validateLedger() }.isSuccess }
    return remember(data, date) { if (valid) data.checkoutDay(date, validate = false) else null }
}

/** 入力中は確認した会計を固定する。同日の入れ替わりには改めて選択を求める。 */
@Composable
internal fun checkoutOptions(
    s: Session,
    latest: CheckoutDay?,
    mode: MatchMode,
    amount: Long?,
    initialCategory: String = "",
    adjustment: JSONObject? = null,
): PaymentReview? {
    var choice by rememberSaveable(amount, latest?.date) { mutableStateOf<Choice?>(null) }
    var category by rememberSaveable { mutableStateOf<String?>(initialCategory) }
    if (latest == null) {
        FinanceError(INVALID_BUDGET)
        return null
    }
    val snapshot = latest
    val dayTag = remember(latest) { reviewTag(json("date" to latest.date.toString(), "rows" to latest.expenses)) }
    val categoryTag = remember(latest) { reviewTag(json("categories" to latest.categories)) }
    var checkedDay by rememberSaveable(latest.date) { mutableStateOf(dayTag) }
    var checkedCategories by rememberSaveable { mutableStateOf(categoryTag) }
    val changed = dayTag != checkedDay
    val renamed = categoryTag != checkedCategories
    if (changed || renamed) {
        FinanceError(REVIEW_CHANGED)
        Secondary("最新の支出を確認") {
            if (changed) choice = null
            if (renamed) category = null
            checkedDay = dayTag
            checkedCategories = categoryTag
        }
        return null
    }
    if (adjustment != null) {
        Caption(adjustmentMessage(adjustment, snapshot, amount))
        return PaymentReview(snapshot, emptyList())
    }
    val receipt = mode == MatchMode.RECEIPT
    val match = remember(snapshot, amount, mode) {
        amount?.takeIf { it > 0 }?.let { snapshot.match(mode, it) }
    }
    val ids = if (choice == null) match?.suggested else choice?.ids
    val selected = match?.candidates.orEmpty().filter { it.refId in ids.orEmpty() }
    if (amount != null && match != null && match.candidates.isNotEmpty()) {
        val names = remember(s.data, match) { s.data.purchaseNames(match.candidates) }
        SectionLabel("同じ日の支出")
        Caption(when {
            choice == null && selected.size == 1 -> "同日・同額の1件を選びました。別の会計なら変更できます。"
            receipt -> "レシートに含める買い物を選択してください。登録済みの会計は1件まで選べます。"
            else -> "この購入を含む会計があれば選択してください。"
        })
        val existing = selected.any { it.word("origin") != "shopping" }
        match.candidates.forEachIndexed { index, row ->
            val checked = row.refId in ids.orEmpty()
            val enabled = !receipt || !existing || checked || row.word("origin") == "shopping"
            CheckoutRow(
                row, names[row.refId], snapshot.categories[row.word("categoryId")],
                if (match.candidates.size > 1) index + 1 else null,
                checked, enabled, receipt,
            ) {
                choice = when {
                    !receipt -> Choice(listOf(row.refId))
                    checked -> Choice((ids.orEmpty() - row.refId).takeIf { it.isNotEmpty() })
                    else -> Choice(ids.orEmpty() + row.refId)
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().heightIn(min = 52.dp).selectable(
                selected = ids?.isEmpty() == true, role = Role.RadioButton, onClick = { choice = Choice(emptyList()) },
            ).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            RadioButton(selected = ids?.isEmpty() == true, onClick = null)
            Spacer(Modifier.width(12.dp))
            Text("別の会計として登録")
        }
        if (selected.isNotEmpty()) MatchSummary(selected, amount, receipt)
        if (ids == null) Caption("支出を選ぶか、別の会計として登録してください。")
    }
    val needsCategory = receipt || ids?.isEmpty() == true
    if (needsCategory) {
        CategoryPicker(snapshot.categories, category) { category = it }
        if (category == null) FinanceError("変更後のカテゴリを選び直してください。")
        if (!receipt) Caption("購入日に家計簿の支出を1件登録します。")
    }
    if (ids == null || needsCategory && category == null) return null
    return PaymentReview(snapshot, ids, if (needsCategory) category.orEmpty() else "")
}

@Composable
private fun CheckoutRow(
    row: JSONObject, name: String?, category: String?, index: Int?,
    selected: Boolean, enabled: Boolean, receipt: Boolean, select: () -> Unit,
) {
    val title = when (row.word("origin")) {
        "shopping" -> name ?: "買い物リスト"
        "receipt" -> "レシート"
        else -> "登録元不明"
    }
    val colors = MaterialTheme.colorScheme
    val background = if (selected) colors.secondaryContainer else colors.surfaceContainerLow
    val foreground = if (selected) colors.onSecondaryContainer else colors.onSurface
    val control = if (receipt) Modifier.toggleable(selected, enabled, Role.Checkbox) { select() }
        else Modifier.selectable(selected, enabled, Role.RadioButton, onClick = select)
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = background, contentColor = foreground.copy(alpha = if (enabled) 1f else 0.6f),
    ) {
        Row(
            Modifier.fillMaxWidth().then(control).padding(12.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (receipt) Checkbox(checked = selected, onCheckedChange = null, enabled = enabled)
            else RadioButton(selected = selected, onClick = null, enabled = enabled)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(title + (index?.let { "  #$it" } ?: ""), fontWeight = FontWeight.Bold)
                Text("${category ?: "未分類"}  ·  ${row.usedTime()}", style = MaterialTheme.typography.bodySmall)
                Text(moneyText(row.yen), fontWeight = FontWeight.SemiBold)
                if (!receipt && row.arr("purchaseLinks").length() > 0) {
                    Text("残り ${moneyText(row.remainingYen())}", style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
private fun MatchSummary(selected: List<JSONObject>, amount: Long, receipt: Boolean) {
    val total = if (receipt) amount else requireNotNull(selected.single().yen)
    val left = if (receipt) total.toBigInteger() - selected.flatMap { it.objects("purchaseLinks") }
        .sumOf { requireNotNull(it.yen).toBigInteger() }
    else selected.single().remainingYen() - amount.toBigInteger()
    Highlight {
        if (left.signum() < 0) Text("品目の合計が ${moneyText(left.negate())} 多くなります。")
        Text("家計簿には ${moneyText(total)} の1件だけを計上します。", fontWeight = FontWeight.SemiBold)
        if (!receipt) Text("登録済みのカテゴリを使います。", style = MaterialTheme.typography.bodyMedium)
    }
}
