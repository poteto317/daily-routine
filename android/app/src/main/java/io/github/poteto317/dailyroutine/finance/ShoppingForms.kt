package io.github.poteto317.dailyroutine.finance

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import org.json.JSONObject

@Composable
internal fun ShoppingOperation(s: Session, nav: ShoppingNavigation, item: JSONObject?) {
    val task = nav.task
    val offer = item?.offers?.find { it.refId == nav.childId }
    if (task == ShopTask.NEW) {
        ItemEditor(s, nav, null)
        return
    }
    if (item == null || (task == ShopTask.BUY || task == ShopTask.OFFER) && nav.childId != null && offer == null) {
        MissingItem(nav::back)
        return
    }
    when (task) {
        ShopTask.EDIT -> ItemEditor(s, nav, item)
        ShopTask.OFFER -> OfferEditor(s, nav, item, offer)
        ShopTask.BUY -> PurchaseEditor(s, nav, item, offer = offer)
        ShopTask.CORRECT -> {
            val purchase = item.purchases.find { it.refId == nav.childId }
            if (purchase != null) PurchaseEditor(s, nav, item, previous = purchase)
            else MissingItem(nav::back)
        }
        ShopTask.UNDO -> if (item.purchases.isNotEmpty()) UndoPurchase(s, nav, item) else MissingItem(nav::back)
        else -> MissingItem(nav::back)
    }
}

@Composable
private fun ItemEditor(s: Session, nav: ShoppingNavigation, item: JSONObject?) {
    val commit = rememberFormCommit()
    val old = item?.cycle()
    var name by rememberSaveable { mutableStateOf(item?.word("name").orEmpty()) }
    var note by rememberSaveable { mutableStateOf(item?.word("note").orEmpty()) }
    var kind by rememberSaveable { mutableStateOf(item?.shopKind ?: nav.tab.initial) }
    var interval by rememberSaveable { mutableStateOf((old?.days ?: 7).toString()) }
    var automatic by rememberSaveable { mutableStateOf(old?.automatic ?: true) }
    var manualDue by rememberSaveable { mutableStateOf<LocalDate?>(null) }
    var recalculate by rememberSaveable { mutableStateOf(false) }
    val base = item?.purchases?.firstOrNull()?.let { LocalDate.parse(it.word("date")) } ?: s.today
    val days = parseYen(interval)?.takeIf { it in 1..MAX_DAYS.toLong() }?.toInt()
    val proposed = if (!recalculate && old?.days == days) old?.due else days?.let { base.plusDays(it.toLong()) }
    val due = manualDue ?: proposed
    val error = when {
        name.isNotEmpty() && name.isBlank() -> "品名を入力してください。"
        kind == ShopKind.REPEAT && days == null -> "購入間隔は1〜3650日の整数で入力してください。"
        kind == ShopKind.REPEAT && (due == null || due.year !in 1..9999) -> "次回購入日を指定してください。"
        else -> ""
    }
    BackHandler(commit.busy) { }
    Page {
        Panel(if (item == null) "品目を追加" else "品目を編集") {
            Field("品名", name, { name = it })
            Caption("買い方")
            Actions {
                ShopKind.entries.forEach { option ->
                    FilterChip(selected = option == kind, onClick = { kind = option }, label = { Text(option.label) })
                }
            }
            if (kind == ShopKind.REPEAT) {
                MoneyField(interval, { interval = it }, "購入間隔（日）", integer = true)
                Caption("次回購入日")
                if (due != null && due.year in 1..9999) DateBar(due) {
                    if (it.year in 1..9999) manualDue = it
                }
                Actions {
                    Secondary("今日") { manualDue = s.today }
                    Secondary("間隔から再計算", days != null) {
                        manualDue = null
                        recalculate = true
                    }
                }
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 54.dp)
                        .toggleable(automatic, role = Role.Switch) { automatic = it },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text("購入間隔を自動調整", Modifier.weight(1f))
                    Switch(checked = automatic, onCheckedChange = null)
                }
                Caption(if (automatic) "見送ると間隔が延び、早く買うと短くなります。"
                    else "間隔を固定します。見送ると次回購入日だけが延びます。")
            }
            if (kind == ShopKind.WISH) Caption("保存後、製品ごとに購入先や予定価格を比較できます。")
            Field("メモ（任意）", note, { note = it }, multiline = true)
            FinanceError(error)
            SaveButtons(
                commit, if (item == null) "追加する" else "変更を保存", name.isNotBlank() && error.isEmpty(), nav::back,
            ) {
                val schedule = if (kind == ShopKind.REPEAT && days != null && due != null) {
                    Cycle(days, due, automatic, old?.deferred == true && old.days == days && old.due == due)
                } else null
                val chosen = kind
                val title = name.trim()
                val memo = note
                var savedId: String? = null
                commit.save(s, { savedId = putItem(title, chosen, memo, schedule, item).refId }) {
                    when {
                        item == null -> nav.savedItem(chosen, savedId)
                        item.shopKind != chosen -> nav.savedItem(chosen)
                        else -> nav.back()
                    }
                    s.message(if (item == null) "${title}を追加しました。" else "変更を保存しました。")
                }
            }
        }
    }
}

@Composable
private fun OfferEditor(s: Session, nav: ShoppingNavigation, item: JSONObject, offer: JSONObject?) {
    val commit = rememberFormCommit()
    var product by rememberSaveable { mutableStateOf(offer?.word("product").orEmpty()) }
    var store by rememberSaveable { mutableStateOf(offer?.word("store").orEmpty()) }
    var price by rememberSaveable { mutableStateOf(offer?.amountInput().orEmpty()) }
    var url by rememberSaveable { mutableStateOf(offer?.word("url").orEmpty()) }
    var note by rememberSaveable { mutableStateOf(offer?.word("note").orEmpty()) }
    val amount = parseYen(price)
    val link = productLink(url)
    val error = when {
        product.isNotEmpty() && product.isBlank() -> "製品名を入力してください。"
        price.isNotBlank() && amount == null -> "予定価格は 0 以上の整数で入力してください。"
        link == null -> "認証情報を含まない http または https の商品 URL を入力してください。"
        else -> ""
    }
    BackHandler(commit.busy) { }
    Page {
        Panel(if (offer == null) "製品候補を追加" else "製品候補を編集") {
            Caption(item.word("name"))
            Field("製品名", product, { product = it })
            Field("購入先（任意）", store, { store = it })
            MoneyField(price, { price = it }, "予定価格（円・任意）", integer = true)
            Field("商品 URL（任意）", url, { url = it })
            Field("メモ（任意）", note, { note = it }, multiline = true)
            FinanceError(error)
            SaveButtons(commit, "候補を保存", product.isNotBlank() && error.isEmpty(), nav::back) {
                val label = product
                val destination = store
                val memo = note
                if (link != null) commit.save(s, {
                    putOffer(item, label, destination, amount, link, memo, offer?.refId)
                }) { nav.back(); s.message("製品候補を保存しました。") }
            }
        }
    }
}
