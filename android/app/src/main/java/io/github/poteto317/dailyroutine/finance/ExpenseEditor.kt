package io.github.poteto317.dailyroutine.finance

import androidx.activity.compose.BackHandler
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import java.time.YearMonth

@Composable
internal fun ExpenseEditor(
    s: Session, expenseId: String?, start: LocalDate, onCancel: () -> Unit, onSaved: (LocalDate) -> Unit,
) {
    val old = rememberOriginal {
        if (expenseId == null) null else runCatching {
            s.data.monthRows(YearMonth.from(start)).singleOrNull { it.refId == expenseId }
        }.getOrNull()
    }
    if (expenseId != null && old == null) {
        Page { Panel { FinanceError(CHANGED); Secondary("戻る", onClick = onCancel) } }
        return
    }
    val commit = rememberFormCommit()
    var input by rememberSaveable { mutableStateOf(old?.amountInput().orEmpty()) }
    var date by rememberSaveable { mutableStateOf(start) }
    val categories = remember(s.data) { s.data.checkoutCategories() }
    var category by rememberSaveable { mutableStateOf(old?.word("categoryId").orEmpty()) }
    var categoryName by rememberSaveable { mutableStateOf(categories[category]) }
    val changedCategory = categoryName != categories[category]
    val amount = parseMoney(input)
    val today = s.today
    val error = when {
        date.year !in 1..9999 -> "日付を選び直してください。"
        input.isNotBlank() && amount == null -> "0 以上の金額を数字で入力してください。"
        amount?.toDouble() == 0.0 && date >= today -> "0 円は今日より前の日だけ記録できます。"
        changedCategory -> "カテゴリが変更されました。選び直してください。"
        else -> ""
    }
    val valid = error.isEmpty() && amount != null
    val save: () -> Unit = save@ {
        if (!valid) return@save
        val selected = category
        val expected = categoryName
        val value = date
        val actionDate = s.actionNow().toLocalDate()
        commit.save(s, {
            check(checkoutCategories()[selected] == expected) { REVIEW_CHANGED }
            writeExpense(value, amount, actionDate, selected, old)
        }) { s.message(if (old == null) "支出を記録しました。" else "支出を変更しました。"); onSaved(value) }
    }

    BackHandler(commit.busy) { }
    Page {
        Panel(if (old == null) "支出を記録" else "支出を編集") {
            Caption("日付")
            DateBar(date) { if (it.year in 1..9999) date = it }
            Actions {
                Secondary("前月", date > LocalDate.of(1, 1, 31)) { date = date.minusMonths(1) }
                Secondary("今日") { date = today }
                Secondary("翌月", date < LocalDate.of(9999, 12, 1)) { date = date.plusMonths(1) }
            }
            MoneyField(input, { input = it })
            if (date < today) {
                TextButton(onClick = { input = "0" }) { Text("出費なし（0 円）") }
            } else {
                Caption("出費なしの記録は、昨日までの日付に限ります。")
            }
            CategoryPicker(categories, if (changedCategory) null else category) {
                category = it
                categoryName = categories[it]
            }
            if (old != null && old.word("origin") == "shopping" &&
                (date != start || amount?.toDouble() != old.yen?.toDouble())) {
                Caption("日付や金額を変えると、購入履歴との関連を外し、手入力の支出として保存します。")
            } else if (old?.has("purchaseLinks") == true && date != start) {
                Caption("日付を変えると、この会計に含めた購入履歴との関連を外します。")
            }
            FinanceError(error)
            SaveButtons(commit, if (old == null) "追加" else "保存", valid, onCancel, save)
        }
    }
}
