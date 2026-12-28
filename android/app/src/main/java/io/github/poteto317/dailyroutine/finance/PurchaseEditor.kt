package io.github.poteto317.dailyroutine.finance

import androidx.activity.compose.BackHandler
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import org.json.JSONObject

@Composable
internal fun PurchaseEditor(
    s: Session, nav: ShoppingNavigation, item: JSONObject, previous: JSONObject? = null, offer: JSONObject? = null,
) {
    val commit = rememberFormCommit()
    val last = item.purchases.firstOrNull()
    val lastDate = last?.let { LocalDate.parse(it.word("date")) }
    var input by rememberSaveable { mutableStateOf(previous?.amountInput().orEmpty()) }
    var store by rememberSaveable { mutableStateOf((previous ?: offer)?.word("store").orEmpty()) }
    var product by rememberSaveable { mutableStateOf(offer?.word("product").orEmpty()) }
    var manualDate by rememberSaveable { mutableStateOf<LocalDate?>(null) }
    val today = s.today
    val date = previous?.let { LocalDate.parse(it.word("date")) } ?: manualDate ?: today
    val amount = parseYen(input)
    val error = when {
        previous == null && date > today -> "購入日は今日までの日付を選んでください。"
        previous == null && lastDate != null && date < lastDate -> "前回の購入日（${lastDate.label()}）以降を選んでください。"
        input.isNotBlank() && amount == null -> "金額は 0 以上の整数で入力してください。"
        else -> ""
    }
    val next = if (previous == null && error.isEmpty()) item.cycle()?.afterPurchase(date, lastDate) else null
    val newPayment = previous == null || previous.word("budget") == "pending"
    val adjust = previous?.word("budget") == "posted"
    val needsReview = adjust || newPayment && (amount ?: 0) > 0
    BackHandler(commit.busy) { }
    Page {
        Panel(if (previous == null) "購入を記録" else "金額・店を訂正") {
            Text(item.word("name"), style = MaterialTheme.typography.titleMedium)
            if (previous != null) {
                Caption("${date.label()}  ${previous.word("product")}")
            } else {
                when {
                    offer?.yen != null -> Caption("予定価格 ${moneyText(offer.yen)}")
                    last?.yen != null -> Caption("前回 ${moneyText(last.yen)}")
                }
                Caption("購入金額は後から入力できます。")
            }
            MoneyField(input, { input = it }, "購入金額（円・任意）", integer = true)
            Field("購入店（任意）", store, { store = it })
            if (previous == null) {
                Caption("購入日")
                DateBar(date) { if (it.year in 1..9999) manualDate = it }
                Field("製品名（任意）", product, { product = it })
                if (next != null) Highlight { Text(next.label(item.cycle())) }
            }
            FinanceError(error)
            val review = when {
                error.isNotEmpty() -> null
                needsReview -> checkoutOptions(
                    s, rememberCheckout(s, date), MatchMode.PURCHASE, amount,
                    adjustment = if (adjust) previous else null,
                )
                newPayment -> {
                    Caption("金額が空欄か 0 円の間は、家計簿に登録しません。")
                    null
                }
                else -> {
                    Caption("連携開始前の購入です。家計簿は変更しません。")
                    null
                }
            }
            SaveButtons(
                commit, if (previous == null) "購入を記録" else "変更を保存",
                error.isEmpty() && (!needsReview || review != null), nav::back,
            ) {
                val shop = store
                val label = product
                val actionDate = s.actionNow().toLocalDate()
                commit.save(s, {
                    if (previous == null) buy(item, date, actionDate, amount, review, label, shop)
                    else correct(item, previous.refId, amount, shop, review)
                }) {
                    nav.back()
                    val message = buildString {
                        append(if (previous == null) "購入を記録しました。" else "変更を保存しました。")
                        if (newPayment && review != null) append(
                            if (review.ids.isEmpty()) "家計簿に支出を1件登録しました。" else "既存の支出にまとめました。",
                        )
                        if (next != null) append(" " + next.label(item.cycle()))
                    }
                    s.message(message)
                }
            }
        }
    }
}

@Composable
internal fun UndoPurchase(s: Session, nav: ShoppingNavigation, item: JSONObject) {
    val latest = item.purchases.first()
    val date = LocalDate.parse(latest.word("date"))
    val posted = latest.word("budget") == "posted"
    val commit = rememberFormCommit()
    BackHandler(commit.busy) { }
    Page {
        Panel("最新の購入を取り消しますか？") {
            PurchaseLine(latest, true)
            Text(when {
                item.restoresSchedule() -> "購入前の予定に戻します。"
                item.cycle() != null -> "現在の購入予定を維持します。"
                item.optBoolean("done") -> "未購入に戻します。"
                else -> "最新の購入記録を取り消します。"
            })
            val review = if (posted) checkoutOptions(
                s, rememberCheckout(s, date), MatchMode.PURCHASE, null, adjustment = latest,
            ) else {
                Caption(adjustmentMessage(latest, null, null))
                null
            }
            SaveButtons(commit, "取り消す", !posted || review != null, nav::back) {
                commit.save(s, { undo(item, review) }) {
                    nav.back()
                    s.message("最新の購入を取り消しました。")
                }
            }
        }
    }
}
