package io.github.poteto317.dailyroutine.core

import org.json.JSONArray
import org.json.JSONObject

private val arrayKeys = listOf(
    "routines", "workTemplates", "workoutExercises", "budgetCategories",
    "budgetIncomeItems", "budgetExpenseItems", "presets", "todoLists", "todoCategories", "shoppingItems",
)
private val recordKeys = listOf(
    "dailyHistory", "pomodoroHistory", "workSessionHistory", "weightHistory",
    "workoutRecordHistory", "journalHistory", "weeklyLogHistory", "mealHistory",
)

fun emptyPayload(): JSONObject = json(
    "dailyProgress" to null,
    "budgetData" to json("expenses" to JSONObject()),
    "settings" to json(
        "defaultNotificationMinutes" to 0,
        "defaultDurationMinutes" to 30,
        "theme" to "light",
        "swipeAction" to "delete",
        "pomodoroFocusMinutes" to 25,
        "pomodoroBreakMinutes" to 5,
        "trainDelay" to json("enabled" to false, "monitoredLines" to JSONArray()),
        "visibleFeatures" to defaultVisibility(),
        "backgroundRefreshIntervalMinutes" to 30,
    ),
).apply {
    arrayKeys.forEach { put(it, JSONArray()) }
    recordKeys.forEach { put(it, JSONObject()) }
}

internal fun JSONObject.checkedPayload(): JSONObject = apply {
    arrayKeys.forEach { key ->
        val items = getJSONArray(key)
        for (i in 0 until items.length()) require(items.get(i) is JSONObject)
    }
    recordKeys.forEach { getJSONObject(it) }
    getJSONObject("budgetData").getJSONObject("expenses")
    getJSONObject("settings")
    require(has("dailyProgress") && (isNull("dailyProgress") || get("dailyProgress") is JSONObject))
}

/** 古い版に存在しない項目と null の当日進捗は Web と同じく端末の値を維持する。 */
fun mergePayload(local: JSONObject, remote: JSONObject): JSONObject {
    val merged = local.copyJson()
    val incoming = remote.copyJson()
    incoming.keys().forEach { key ->
        when (key) {
            "dailyProgress" -> if (!incoming.isNull(key)) merged.put(key, incoming.getJSONObject(key))
            "settings" -> {
                val prefs = merged.getJSONObject(key)
                val changes = incoming.getJSONObject(key)
                changes.keys().forEach { field ->
                    if (field == "visibleFeatures" || field == "trainDelay") {
                        val nested = prefs.obj(field)
                        val patch = changes.getJSONObject(field)
                        patch.keys().forEach { nested.put(it, patch.get(it)) }
                        prefs.put(field, nested)
                    } else prefs.put(field, changes.get(field))
                }
            }
            "lastModified", "deviceId", "dailyHistoryMonths", "uploadedAt" -> Unit
            else -> merged.put(key, incoming.get(key))
        }
    }
    return merged.checkedPayload()
}
