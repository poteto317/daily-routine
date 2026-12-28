package io.github.poteto317.dailyroutine.finance

import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

internal enum class ShopTab(val label: String, val initial: ShopKind) {
    NOW("買うもの", ShopKind.ONCE), REPEAT("繰り返し", ShopKind.REPEAT),
    WISH("いつか買う", ShopKind.WISH), HISTORY("購入履歴", ShopKind.ONCE),
}

internal enum class ShopTask { NONE, NEW, EDIT, OFFER, BUY, CORRECT, UNDO }

internal class ShoppingNavigation(
    initial: ShopTab = ShopTab.NOW, detail: String? = null, task: ShopTask = ShopTask.NONE,
    item: String? = null, child: String? = null,
) {
    var tab by mutableStateOf(initial)
        private set
    var detailId by mutableStateOf(detail)
        private set
    var task by mutableStateOf(task)
        private set
    var itemId by mutableStateOf(item)
        private set
    var childId by mutableStateOf(child)
        private set

    fun select(next: ShopTab) {
        tab = next
        detailId = null
    }
    fun show(id: String) { detailId = id }
    fun open(next: ShopTask, item: JSONObject? = null, child: JSONObject? = null) {
        task = next
        itemId = item?.refId
        childId = child?.refId
    }
    fun back() {
        if (task == ShopTask.NONE) detailId = null else open(ShopTask.NONE)
    }
    fun savedItem(kind: ShopKind, newId: String? = null) {
        open(ShopTask.NONE)
        tab = ShopTab.entries.first { it.initial == kind }
        if (newId != null) detailId = newId.takeIf { kind == ShopKind.WISH }
    }
}

/** 画面回転時は移動先だけを保存する。買い物・会計の JSON 本体は Bundle に載せない。 */
private val shoppingSaver = listSaver<ShoppingNavigation, String>(
    save = { listOf(it.tab.name, it.detailId.orEmpty(), it.task.name, it.itemId.orEmpty(), it.childId.orEmpty()) },
    restore = {
        ShoppingNavigation(
            ShopTab.valueOf(it[0]), it[1].ifEmpty { null }, ShopTask.valueOf(it[2]),
            it[3].ifEmpty { null }, it[4].ifEmpty { null },
        )
    },
)

@Composable
internal fun rememberShoppingNavigation() = rememberSaveable(saver = shoppingSaver) { ShoppingNavigation() }

@Composable
internal fun MissingItem(back: () -> Unit) {
    Page {
        Panel {
            FinanceError("品目または記録が変更・削除されました。一覧から選び直してください。")
            Secondary("戻る", onClick = back)
        }
    }
}
