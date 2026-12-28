package io.github.poteto317.dailyroutine.finance

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

@Composable
internal fun BudgetSettings(s: Session, categoriesOnly: Boolean, back: () -> Unit) {
    var editing by rememberSaveable { mutableStateOf<BudgetKind?>(null) }
    var selected by rememberSaveable { mutableStateOf<String?>(null) }
    val commit = remember { FinanceCommit() }
    var removing by remember { mutableStateOf<Pair<BudgetKind, JSONObject>?>(null) }
    fun edit(kind: BudgetKind, old: JSONObject? = null) {
        editing = kind
        selected = old?.refId
    }
    fun close() { editing = null; selected = null }
    BackHandler(editing != null) { close() }
    val initial = editing
    if (initial != null) {
        BudgetEntryEditor(s, initial, selected, ::close)
        return
    }
    val groups = if (categoriesOnly) listOf(BudgetKind.CATEGORY)
        else listOf(BudgetKind.INCOME, BudgetKind.FIXED, BudgetKind.VARIABLE)
    val allowance = remember(s.data) { runCatching { s.data.allowance() }.getOrNull() }
    Page {
        if (categoriesOnly) {
            BackHeading("カテゴリ管理", "家計簿に戻る", back)
            Caption("ここで登録したカテゴリを支出、購入、レシートに付けられます。")
        } else {
            BackHeading("お小遣いの設定", "サマリーへ", back)
            if (allowance != null) Highlight(allowance.total.signum() < 0) { AllowanceLines(allowance) }
            else FinanceError(INVALID_BUDGET)
            Caption("収入から固定費と変動費を引いた金額が毎月の予算です。変更はすべての月に反映されます。")
        }
        FinanceError(commit.error)
        for (kind in groups) {
            val entries = s.data.budgetEntries(kind)
            Panel {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { SectionLabel("${kind.label}  ${entries.size}件") }
                    Action("＋ 追加", !commit.busy) { edit(kind) }
                }
                if (entries.isEmpty()) Caption("${kind.label}はまだありません。")
                entries.forEach { item ->
                    HorizontalDivider()
                    if (categoriesOnly) {
                        Text(item.word("name"), style = MaterialTheme.typography.titleMedium)
                    } else {
                        MoneyLine(item.word("name"), item.opt("amount") as? Number)
                    }
                    Actions {
                        Secondary("編集", !commit.busy) { edit(kind, item) }
                        RemoveButton("削除", !commit.busy) { removing = kind to item }
                    }
                }
            }
        }
        if (!categoriesOnly) Panel("収支項目の書き出し・読み込み") { BudgetFiles(s) }
    }
    removing?.let { (kind, row) ->
        val note = if (categoriesOnly) "支出の記録は残り、カテゴリは未分類と表示されます。"
            else "すべての月の予算に反映されます。"
        RemoveDialog(
            "${kind.label}の削除",
            "「${row.word("name")}」を削除しますか？$note",
            onDismiss = { removing = null },
        ) {
            removing = null
            commit.save(s, { removeBudgetEntry(kind, row) }) { s.message("${kind.label}を削除しました。") }
        }
    }
}

@Composable
private fun BudgetEntryEditor(s: Session, initial: BudgetKind, id: String?, close: () -> Unit) {
    val original = rememberOriginal { s.data.budgetEntries(initial).singleOrNull { it.refId == id } }
    if (id != null && original == null) {
        Page { Panel { FinanceError(CHANGED); Secondary("戻る", onClick = close) } }
        return
    }
    val focus = LocalFocusManager.current
    val isCategory = initial == BudgetKind.CATEGORY
    val commit = rememberFormCommit()
    var kind by rememberSaveable { mutableStateOf(initial) }
    var name by rememberSaveable { mutableStateOf(original?.word("name").orEmpty()) }
    var input by rememberSaveable { mutableStateOf(original?.amountInput().orEmpty()) }
    val amount = parseMoney(input)
    val valid = name.isNotBlank() && (isCategory || amount != null && amount.toDouble() > 0)
    val title = "${kind.label}を" + if (original == null) "追加" else "編集"
    val save: () -> Unit = save@ {
        if (!valid) return@save
        focus.clearFocus()
        val group = kind
        val label = name
        commit.save(s, { putBudgetEntry(group, label, amount, original) }) { close() }
    }

    BackHandler(commit.busy) { }
    Page {
        Panel(title) {
            OutlinedTextField(
                value = name, onValueChange = { name = it }, singleLine = true,
                label = { Text(if (isCategory) "カテゴリ名" else "項目名") },
                modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.small,
                keyboardOptions = KeyboardOptions(imeAction = if (isCategory) ImeAction.Done else ImeAction.Next),
                keyboardActions = KeyboardActions(onDone = { save() }),
            )
            if (!isCategory) {
                MoneyField(input, { input = it }, finish = save)
                if (input.isNotEmpty() && (amount == null || amount.toDouble() <= 0)) {
                    FinanceError("0 より大きい金額を入力してください。")
                }
            }
            if (kind.expense) {
                Caption("分類")
                Actions {
                    listOf(BudgetKind.FIXED, BudgetKind.VARIABLE).forEach { option ->
                        FilterChip(selected = kind == option, onClick = { kind = option }, label = { Text(option.label) })
                    }
                }
            }
            if (name.isNotEmpty() && name.isBlank()) FinanceError("名前を入力してください。")
            SaveButtons(commit, if (original == null) "作成" else "保存", valid, close, save)
        }
    }
}
