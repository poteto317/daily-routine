package io.github.poteto317.dailyroutine.settings

import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.finance.canRestoreShoppingItems
import io.github.poteto317.dailyroutine.logs.migrateDateKeys
import io.github.poteto317.dailyroutine.routine.restoreProgressHistory
import io.github.poteto317.dailyroutine.routine.validSchedule
import io.github.poteto317.dailyroutine.sync.payload
import io.github.poteto317.dailyroutine.sync.toFields
import io.github.poteto317.dailyroutine.sync.toJson
import io.github.poteto317.dailyroutine.todo.validTodoData
import java.time.LocalDate
import org.json.JSONObject

/** Web の dataTransferGroups と同じ選択単位。同期時だけ異なるフィールド名を対応させる。 */
internal enum class Group(val label: String, val fileKey: String, vararg val keys: String) {
    ROUTINES("ルーティン", "routines", "routines"),
    PROGRESS("今日の進捗", "progress", "dailyProgress"),
    HISTORY("達成カレンダー・統計", "history", "dailyHistory"),
    SETTINGS("設定", "settings", "settings"),
    RECORDS("日々の記録・作業・運動種目", "records",
        "journalHistory", "weeklyLogHistory", "weightHistory", "workoutRecordHistory", "workoutExercises",
        "mealHistory", "pomodoroHistory", "workSessionHistory", "workTemplates"),
    TODO("Todoリスト・カテゴリ", "todoLists", "todoLists", "todoCategories"),
    SHOPPING("買い物リスト", "shoppingList", "shoppingItems"),
    BUDGET("家計簿・収支項目", "budget", "budgetData", "budgetCategories", "budgetIncomeItems", "budgetExpenseItems"),
    PRESETS("プリセット", "presets", "presets"),
}

private fun transferKey(key: String) = when (key) {
    "dailyProgress" -> "progress"
    "dailyHistory" -> "history"
    else -> key
}

internal fun exportBackup(data: JSONObject, groups: Set<Group>): String {
    require(groups.isNotEmpty())
    val output = json("exportDate" to isoNow(), "version" to "3.0")
    for (group in groups) for (key in group.keys) {
        if (!data.isNull(key)) output.put(transferKey(key), data.get(key))
    }
    return output.toString(2)
}

internal fun restoreBackup(data: JSONObject, raw: String, groups: Set<Group>, today: LocalDate) {
    val body = readBackupJson(raw)
    val selected = JSONObject()
    for (group in groups) for (key in group.keys) {
        val fileKey = transferKey(key)
        if (!body.has(fileKey) || body.isNull(fileKey) && key != "shoppingItems") continue
        selected.put(key, body.get(fileKey))
    }
    require(selected.length() > 0) { "選択した項目がファイルにありません。" }
    // 全項目を検査し終えるまで元のデータに書き込まない。
    val incoming = selected.toFields().payload().toJson()
    incoming.objects("routines").forEach { routine ->
        require(listOf("id", "title", "startTime").all { routine.opt(it) is String })
        require(routine.optJSONArray("daysOfWeek") != null)
    }
    if (incoming.has("shoppingItems")) {
        require(canRestoreShoppingItems(incoming.getJSONArray("shoppingItems"), today)) {
            "買い物リストの形式や購入日を確認してください。"
        }
    }
    migrateDateKeys(incoming)
    val next = mergePayload(data, incoming)
    if (incoming.has("routines")) require(validSchedule(next))
    if (incoming.has("todoLists") || incoming.has("todoCategories")) require(next.validTodoData())
    val keys = incoming.keys().asSequence().toMutableSet()
    if ("dailyProgress" in keys) {
        val date = LocalDate.parse(incoming.getJSONObject("dailyProgress").getString("date"))
        if ("dailyHistory" !in keys) {
            restoreProgressHistory(next, date, today)
            keys.add("dailyHistory")
        }
    }
    keys.forEach { data.put(it, next.get(it)) }
}
