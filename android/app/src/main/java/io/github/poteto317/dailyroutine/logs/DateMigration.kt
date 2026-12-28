package io.github.poteto317.dailyroutine.logs

import io.github.poteto317.dailyroutine.core.japan
import java.time.Instant
import java.time.ZoneOffset
import org.json.JSONArray
import org.json.JSONObject

/** Web 旧版が作成日時の UTC 日付で保存した記録のみ、同期・取り込み時に補正する。 */
fun migrateDateKeys(data: JSONObject) {
    data.optJSONObject("weightHistory")?.let(::moveWeights)
    data.optJSONObject("mealHistory")?.let(::moveMeals)
}

private fun JSONObject.correctedDay(key: String): String? {
    val created = runCatching { Instant.parse(optString("createdAt")) }.getOrNull() ?: return null
    if (created.atZone(ZoneOffset.UTC).toLocalDate().toString() != key) return null
    return created.atZone(japan).toLocalDate().toString().takeUnless { it == key }
}

private fun moveWeights(weights: JSONObject) {
    // 移動先は必ず翌日。新しい日から処理し、連続した記録の先に既存データがあれば全件を残す。
    for (key in weights.keys().asSequence().sortedDescending().toList()) {
        val record = weights.optJSONObject(key) ?: continue
        val target = record.correctedDay(key) ?: continue
        if (weights.has(target) && !weights.isNull(target)) continue
        weights.put(target, record.put("date", target))
        weights.remove(key)
    }
}

private fun moveMeals(meals: JSONObject) {
    for (key in meals.keys().asSequence().sortedDescending().toList()) {
        val records = meals.optJSONArray(key) ?: continue
        if (records.length() == 0) continue
        val moved = mutableListOf<Int>()
        for (i in 0 until records.length()) {
            val meal = records.optJSONObject(i) ?: continue
            val target = meal.correctedDay(key) ?: continue
            val destination = when {
                !meals.has(target) || meals.isNull(target) -> JSONArray().also { meals.put(target, it) }
                else -> meals.optJSONArray(target) ?: continue
            }
            destination.put(meal.put("date", target))
            moved.add(i)
        }
        for (i in moved.asReversed()) records.remove(i)
        if (records.length() == 0) meals.remove(key)
    }
}
