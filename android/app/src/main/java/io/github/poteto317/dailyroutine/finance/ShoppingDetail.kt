package io.github.poteto317.dailyroutine.finance

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

@Composable
internal fun ShoppingDetail(s: Session, nav: ShoppingNavigation, item: JSONObject) {
    var deleting by remember { mutableStateOf<JSONObject?>(null) }
    val commit = remember { FinanceCommit() }
    val summary = remember(item) { item.priceSummary() }
    val purchases = item.purchases
    val offers = item.offers
    val best = offers.mapNotNull { it.yen }.minOrNull()
    ShoppingFeed {
        item {
            BackHeading(item.word("name"), "一覧に戻る", nav::back)
            Panel {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (item.optBoolean("done")) "購入済み" else item.shopKind.label,
                        color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { nav.open(ShopTask.EDIT, item) }) { Text("品目を編集") }
                }
                item.cycle()?.let { cycle ->
                    Text(cycle.label(), fontWeight = FontWeight.SemiBold)
                    Caption(cycle.modeLabel())
                }
                if (item.word("note").isNotBlank()) Text(item.word("note"))
                BuyActions(s, nav, item)
            }
        }
        if (item.shopKind == ShopKind.WISH || offers.isNotEmpty()) {
            item {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { SectionLabel("製品候補  ${offers.size}件") }
                    Secondary("＋ 候補を追加") { nav.open(ShopTask.OFFER, item) }
                }
                if (offers.isEmpty()) Caption("候補を追加して購入先や予定価格を比較できます。")
            }
            items(offers, key = { "offer-${it.refId}" }) { offer ->
                Candidate(s, nav, item, offer, offers.size > 1 && best != null && offer.yen == best)
            }
        }
        item { SectionLabel("購入履歴  ${purchases.size}件") }
        if (summary != null) item {
            Highlight {
                MoneyLine("直近", summary.latest, true)
                MoneyLine("最安値", summary.lowest)
                MoneyLine("平均", summary.average)
                Text("金額を記録した購入1回あたり", style = MaterialTheme.typography.bodySmall)
            }
        }
        if (purchases.isEmpty()) item { Caption("購入を記録すると価格の変化を確認できます。") }
        items(purchases, key = { "purchase-${it.refId}" }) { purchase ->
            Panel {
                PurchaseLine(purchase)
                TextButton(onClick = { nav.open(ShopTask.CORRECT, item, purchase) }) { Text("金額・店を訂正") }
            }
        }
        if (purchases.isNotEmpty()) item {
            Secondary("最新の購入を取り消す") { nav.open(ShopTask.UNDO, item) }
        }
        item {
            HorizontalDivider(Modifier.padding(vertical = 6.dp))
            RemoveButton("品目を削除", !commit.busy) { deleting = item }
            FinanceError(commit.error)
        }
    }
    deleting?.let { original ->
        RemoveDialog(
            "品目を削除しますか？",
            "「${original.word("name")}」の製品候補と購入履歴もすべて削除されます。家計簿の支出は残ります。元に戻せません。",
            onDismiss = { deleting = null },
        ) {
            deleting = null
            commit.save(s, { removeItem(original) }) { nav.back(); s.message("品目を削除しました。") }
        }
    }
}

@Composable
private fun Candidate(s: Session, nav: ShoppingNavigation, item: JSONObject, offer: JSONObject, lowest: Boolean) {
    val uri = LocalUriHandler.current
    val link = productLink(offer.word("url"))
    var deleting by remember { mutableStateOf<JSONObject?>(null) }
    val commit = remember { FinanceCommit() }
    Panel(offer.word("product")) {
        if (offer.word("store").isNotEmpty()) Caption(offer.word("store"))
        MoneyLine(if (lowest) "予定価格・最安" else "予定価格", offer.yen, offer.yen != null)
        if (offer.word("note").isNotEmpty()) Text(offer.word("note"))
        Actions {
            if (!link.isNullOrEmpty()) TextButton(onClick = {
                runCatching { uri.openUri(link) }.onFailure { s.message("商品ページを開けませんでした。") }
            }) { Text("商品ページ ↗") }
            TextButton(onClick = { nav.open(ShopTask.OFFER, item, offer) }) { Text("編集") }
            RemoveButton("削除", !commit.busy) { deleting = item }
        }
        if (!item.optBoolean("done")) Secondary("この製品を買った") { nav.open(ShopTask.BUY, item, offer) }
        FinanceError(commit.error)
    }
    deleting?.let { original ->
        RemoveDialog(
            "候補を削除しますか？", "「${offer.word("product")}」を製品候補から削除します。",
            onDismiss = { deleting = null },
        ) {
            deleting = null
            commit.save(s, { removeOffer(original, offer.refId) }) { s.message("製品候補を削除しました。") }
        }
    }
}
