package io.github.poteto317.dailyroutine.settings

import io.github.poteto317.dailyroutine.core.*
import org.json.JSONArray
import org.json.JSONObject

internal data class Minutes(val key: String, val label: String, val min: Int, val max: Int) {
    fun accepts(text: String) = text.toIntOrNull()?.let { it in min..max } == true
}

internal val numberOptions = listOf(
    Minutes("defaultDurationMinutes", "所要時間", 1, 1440),
    Minutes("defaultNotificationMinutes", "開始後の通知", 0, 120),
    Minutes("pomodoroFocusMinutes", "ポモドーロの集中時間", 1, 90),
    Minutes("pomodoroBreakMinutes", "ポモドーロの休憩時間", 1, 30),
    Minutes("backgroundRefreshIntervalMinutes", "表示の自動更新", 0, 60),
)

internal fun visibleOptions(data: JSONObject, admin: Boolean): List<Pair<String, String>> = buildList {
    menuFor(data, admin, includeHidden = true).forEach { entry ->
        val feature = entry.feature
        if (feature != null && feature != "todoLists") add(feature to entry.label)
        if (entry.id == "todo-list-management") add("todoLists" to "Todoリスト")
    }
}

internal fun moveMenu(data: JSONObject, admin: Boolean, from: String, to: String): JSONObject {
    val visible = menuFor(data, admin).filterNot { it.fixed }.map { it.id }.toMutableList()
    if (from !in visible || to !in visible || from == to) return data
    val old = data.obj("settings").arr("menuOrder")
    val full = menuFor(data, true, includeHidden = true).filterNot { it.fixed }.map { it.id }.toMutableList()
    // 新しい版のみの機能、削除したリストの ID を保存順から消さない。
    val known = full.toSet() + setOf("home", "settings", "account-admin", "todo-lists")
    (0 until old.length()).mapNotNull { old.opt(it) as? String }.distinct().forEachIndexed { index, key ->
        if (key !in known) full.add(minOf(index, full.size), key)
    }
    val target = visible.indexOf(to)
    visible.remove(from)
    visible.add(target, from)
    val sequence = visible.iterator()
    val result = full.map { if (it in visible) sequence.next() else it }
    data.obj("settings").put("menuOrder", JSONArray(result))
    return data
}
