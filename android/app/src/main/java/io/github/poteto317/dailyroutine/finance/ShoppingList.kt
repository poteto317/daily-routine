package io.github.poteto317.dailyroutine.finance

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import org.json.JSONObject

private data class ShopGroup(val label: String, val rows: List<JSONObject>)
private data class HistoryLine(val id: String, val purchase: JSONObject)

@Composable
internal fun ShoppingFeed(content: LazyListScope.() -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            Modifier.widthIn(max = 680.dp).fillMaxWidth(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp), content = content,
        )
    }
}

@Composable
internal fun ShoppingList(s: Session, nav: ShoppingNavigation, items: List<JSONObject>) {
    val tab = nav.tab
    val today = s.today
    val repeated = remember(items) { items.filter { it.has("schedule") && !it.isNull("schedule") }.sortedBy { it.cycle()?.due } }
    val groups = remember(items, tab, today) {
        fun active(kind: ShopKind) = items.filter { it.shopKind == kind && !it.optBoolean("done") }
        when (tab) {
            ShopTab.NOW -> listOf(
                ShopGroup("そろそろ買い時", repeated.filter { it.cycle()?.suggested(today) == true }),
                ShopGroup("今回買うもの", active(ShopKind.ONCE)),
            )
            ShopTab.REPEAT -> listOf(ShopGroup("次回購入日が近い順", repeated))
            ShopTab.WISH -> listOf(ShopGroup("欲しいもの", active(ShopKind.WISH)))
            ShopTab.HISTORY -> emptyList()
        }.filter { it.rows.isNotEmpty() }
    }
    val history = remember(items, tab) {
        if (tab == ShopTab.HISTORY) items.flatMap { item ->
            item.purchases.map { HistoryLine(item.refId, it) }
        }.sortedByDescending { it.purchase.word("date") } else emptyList()
    }
    val count = groups.sumOf { it.rows.size } + history.size
    key(tab) {
        ShoppingFeed {
            item {
                ShoppingTabs(nav)
                Spacer(Modifier.height(8.dp))
                Row(
                    Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        "${tab.label}  $count 件", Modifier.weight(1f).semantics { heading() },
                        style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold,
                    )
                    Action("＋ 追加") { nav.open(ShopTask.NEW) }
                }
            }
            if (count == 0) item { EmptyList(tab, repeated.isNotEmpty()) }
            for (group in groups) {
                if (tab == ShopTab.NOW || tab == ShopTab.REPEAT) item {
                    SectionLabel(group.label + if (tab == ShopTab.NOW) "  ${group.rows.size}件" else "")
                }
                items(group.rows, key = { it.refId }) { row -> ShoppingRow(s, nav, row) }
            }
            items(history, key = { it.purchase.refId }) { line ->
                Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
                    Row(
                        Modifier.fillMaxWidth().clickable(
                            onClickLabel = "品目の詳細を開く", role = Role.Button,
                        ) { nav.show(line.id) }.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) { PurchaseLine(line.purchase, true) }
                        Text("›", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
        }
    }
}

@Composable
private fun ShoppingTabs(nav: ShoppingNavigation) {
    val colors = MaterialTheme.colorScheme
    Surface(color = colors.surfaceContainer, shape = MaterialTheme.shapes.medium) {
        Row(Modifier.fillMaxWidth().padding(4.dp).selectableGroup()) {
            ShopTab.entries.forEach { tab ->
                val active = nav.tab == tab
                Surface(
                    Modifier.weight(1f), shape = MaterialTheme.shapes.small,
                    color = if (active) colors.secondary else colors.surfaceContainer,
                    contentColor = if (active) colors.onSecondary else colors.onSurfaceVariant,
                ) {
                    Box(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp).selectable(
                            selected = active, role = Role.Tab, onClick = { nav.select(tab) },
                        ).padding(horizontal = 2.dp, vertical = 8.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(tab.label, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyList(tab: ShopTab, planned: Boolean) {
    val (title, help) = when (tab) {
        ShopTab.NOW -> "今買うものはありません" to if (planned) "次の予定は「繰り返し」で確認できます。"
            else "品名だけで追加できます。定期的に買うものには次の購入日を設定しましょう。"
        ShopTab.REPEAT -> "繰り返し買うものを登録" to "いつもの洗剤やお米など、買う間隔に合わせてお知らせします。"
        ShopTab.WISH -> "気になるものを残そう" to "製品名、購入先、予定価格を並べて比較できます。"
        ShopTab.HISTORY -> "購入履歴はまだありません" to "「買った」から購入日や実際に払った金額を記録できます。"
    }
    Panel(title) { Caption(help) }
}

@Composable
private fun ShoppingRow(s: Session, nav: ShoppingNavigation, item: JSONObject) {
    val schedule = item.cycle()
    val note = item.word("note")
    val last = item.purchases.firstOrNull()?.yen
    Panel {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 52.dp)
                .clickable(role = Role.Button, onClickLabel = "品目の詳細を開く") { nav.show(item.refId) },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(item.word("name"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                if (schedule != null) {
                    if (schedule.suggested(s.today)) Timing(schedule.due, s.today)
                    Caption(schedule.label())
                    Caption(schedule.modeLabel())
                }
                if (item.shopKind == ShopKind.WISH) {
                    val prices = item.offers.mapNotNull { it.yen }
                    val minimum = prices.minOrNull()?.let { "  ·  " + moneyText(it) + if (prices.size > 1) "〜" else "" }
                    Caption("製品候補 ${item.offers.size}件${minimum.orEmpty()}")
                }
                if (last != null) Caption("前回 ${moneyText(last)}")
                if (note.isNotEmpty()) Text(
                    note, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Text("詳細 ›", color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(start = 12.dp))
        }
        if (item.shopKind != ShopKind.WISH) BuyActions(s, nav, item)
    }
}

internal fun Cycle.modeLabel() = (if (automatic) "間隔を自動調整" else "間隔を固定") +
    if (deferred) "  ·  見送り中" else ""

@Composable
private fun Timing(date: LocalDate, today: LocalDate) {
    val left = ChronoUnit.DAYS.between(today, date)
    val message = when {
        left < 0 -> "${-left}日経過"
        left == 0L -> "今日が目安"
        left == 1L -> "明日が目安"
        else -> "${left}日後"
    }
    Text(message, color = MaterialTheme.colorScheme.tertiary, style = MaterialTheme.typography.labelLarge)
}

@Composable
internal fun BuyActions(s: Session, nav: ShoppingNavigation, item: JSONObject) {
    val commit = remember(item) { FinanceCommit() }
    val schedule = item.cycle()
    val today = s.today
    Actions {
        if (item.optBoolean("done")) {
            Action("もう一度買う", !commit.busy) {
                commit.save(s, { reopenItem(item) }) {
                    nav.savedItem(item.shopKind)
                    s.message("買い物リストに戻しました。")
                }
            }
        } else {
            Action("買った", !commit.busy) { nav.open(ShopTask.BUY, item) }
            if (schedule != null && schedule.suggested(today)) Secondary("まだ必要ない", !commit.busy) {
                val actionDate = s.actionNow().toLocalDate()
                commit.save(s, { deferItem(item, actionDate) }) {
                    s.message("見送りました。${schedule.defer(actionDate).label(schedule)}")
                }
            }
        }
    }
    FinanceError(commit.error)
}

@Composable
internal fun PurchaseLine(entry: JSONObject, showName: Boolean = false) {
    if (showName) Text(entry.word("name"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
    MoneyLine(LocalDate.parse(entry.word("date")).label(), entry.yen)
    val details = listOf(entry.word("product"), entry.word("store")).filter { it.isNotEmpty() }
    if (details.isNotEmpty()) Caption(details.joinToString("  ·  "))
}
