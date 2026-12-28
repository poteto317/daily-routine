package io.github.poteto317.dailyroutine.core

import org.json.JSONObject

data class MenuEntry(val id: String, val label: String, val feature: String? = null, val fixed: Boolean = false)

private val first = listOf(
    MenuEntry("journal", "ジャーナル", "journal"),
    MenuEntry("weekly-log", "業務日誌", "weeklyLog"),
    MenuEntry("weight-tracker", "体重記録", "weightTracker"),
    MenuEntry("workout-tracker", "運動記録", "workoutTracker"),
    MenuEntry("pomodoro", "ポモドーロ", "pomodoro"),
    MenuEntry("worktracker", "作業記録", "worktracker"),
    MenuEntry("meal", "食事記録", "meal"),
    MenuEntry("budget", "家計簿", "budget"),
    MenuEntry("shopping-list", "買い物リスト", "shoppingList"),
    MenuEntry("weather", "天気予報", "weather"),
    MenuEntry("calendar", "達成カレンダー", "calendar"),
    MenuEntry("statistics", "統計・レポート", "statistics"),
    MenuEntry("preset", "プリセット管理", "preset"),
)
private val management = MenuEntry("todo-list-management", "Todoリスト管理")
private val last = listOf(
    management,
    MenuEntry("sync-management", "同期履歴管理", "syncManagement"),
    MenuEntry("bug-report", "報告・問い合わせ"),
    MenuEntry("test-matrix", "テストマトリクス", "testMatrix"),
)
private val admin = MenuEntry("account-admin", "アカウント管理", "accountAdmin", fixed = true)
private val settings = MenuEntry("settings", "設定", fixed = true)
private val home = MenuEntry("home", "ルーティン", fixed = true)

internal fun defaultVisibility() = JSONObject().apply {
    (first + last + admin).mapNotNull { it.feature }.forEach { put(it, true) }
    put("todoLists", true)
}

fun menuItems(s: SessionView, includeHidden: Boolean = false): List<MenuEntry> =
    menuFor(s.data, s.isAdmin, includeHidden)

internal fun menuFor(data: JSONObject, isAdmin: Boolean, includeHidden: Boolean = false): List<MenuEntry> {
    val prefs = data.obj("settings")
    val visible = prefs.obj("visibleFeatures")
    val order = prefs.arr("menuOrder")
    val ids = (0 until order.length()).map { order.optString(it) }
    fun dynamic(id: String) = id.startsWith("todo-list-") && id != management.id
    val anchor = ids.indexOf("todo-lists").takeIf { it >= 0 } ?: ids.indexOfLast(::dynamic)
    val lists = data.objects("todoLists").filter { includeHidden || !it.optBoolean("isHidden") }.map {
        MenuEntry("todo-list-" + it.optString("id"), it.optString("title"), "todoLists")
    }
    val natural = (first + lists + last).distinctBy { it.id }
    fun show(item: MenuEntry) = includeHidden || item.feature == null || visible.optBoolean(item.feature, true)
    val middle = natural.withIndex().filter { (_, item) ->
        (isAdmin || item.id != "test-matrix") && show(item)
    }.sortedBy { (index, item) ->
        val rank = ids.indexOf(item.id)
        when {
            rank >= 0 -> rank.toDouble()
            anchor >= 0 && dynamic(item.id) -> anchor + (index + 1.0) / (natural.size + 1)
            else -> ids.size + index.toDouble()
        }
    }.map { it.value }
    return listOf(home) + middle + settings + listOfNotNull(admin.takeIf { isAdmin && show(it) })
}
