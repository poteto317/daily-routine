package io.github.poteto317.dailyroutine.timers

import io.github.poteto317.dailyroutine.core.*
import java.time.Instant
import java.time.LocalDateTime
import org.json.JSONObject

internal fun JSONObject.workText(key: String): String = opt(key) as? String ?: ""
internal fun JSONObject.workDuration() = optLong("duration").coerceAtLeast(0)
internal fun JSONObject.workDate(key: String): LocalDateTime? =
    runCatching { LocalDateTime.ofInstant(Instant.parse(workText(key)), japan) }.getOrNull()

internal fun clockText(seconds: Long): String =
    (seconds / 3600).toString().padStart(2, '0') + ":" + minuteText(seconds % 3600)

internal fun minuteText(seconds: Long): String =
    (seconds / 60).toString().padStart(2, '0') + ":" + (seconds % 60).toString().padStart(2, '0')

internal enum class Trend { FIRST, IMPROVING, DECLINING, STABLE }

/** 新しい順。Web の calculateSessionStats と同じく、0 秒は件数だけに含める。 */
internal class WorkStats(rows: List<JSONObject>) {
    val count = rows.size
    val recent = rows.take(3)
    val best: Long
    val average: Double
    val trend: Trend
    private val improved = mutableSetOf<String>()

    init {
        val valid = rows.map { it.workDuration() }.filter { it > 0 }
        best = valid.minOrNull() ?: 0L
        average = if (valid.isEmpty()) 0.0 else valid.average()
        val recentAverage = valid.take(3).average()
        trend = when {
            valid.size < 2 -> Trend.FIRST
            recentAverage < best * 1.1 -> Trend.IMPROVING
            recentAverage > average * 1.1 -> Trend.DECLINING
            else -> Trend.STABLE
        }
        for (index in 1 until rows.size) {
            val row = rows[index - 1]
            val previous = rows[index]
            if (row.workDuration() < (previous.workDuration().takeIf { it > 0 } ?: Long.MAX_VALUE)) {
                improved.add(row.workText("id"))
            }
        }
    }

    fun badge(row: JSONObject): String? = when {
        count > 1 && row.workDuration() == best -> "新記録"
        row.workText("id") in improved -> "改善"
        else -> null
    }

    fun hint(seconds: Long): String? = when {
        trend == Trend.IMPROVING -> "最近はベストに近い時間で完了しています。"
        trend == Trend.DECLINING && seconds > average -> "今回は平均より時間がかかっています。"
        seconds < best -> "ベストを更新しました！"
        else -> null
    }
}

/** 履歴を一度だけ走査し、日・テンプレートごとに参照する。壊れた行は元データに残す。 */
internal class WorkBook(data: JSONObject) {
    private val history = data.obj("workSessionHistory")
    private val days = history.keys().asSequence().associateWith { day ->
        history.objects(day).sortedByDescending { it.workText("createdAt") }
    }
    val stats = days.values.flatten().groupBy { it.workText("workTemplateId") }.mapValues { (_, group) ->
        WorkStats(group.sortedByDescending { it.workText("createdAt") })
    }
    private val templates = data.objects("workTemplates")
        .filter { it.workText("name").isNotBlank() && it.workText("id").isNotBlank() }
    private val recent = templates.sortedByDescending { it.workText("lastUsedAt") }

    fun on(date: String) = days[date].orEmpty()

    fun find(name: String) = templates.firstOrNull { it.workText("name") == name.trim() }

    fun suggestions(name: String) = recent.asSequence()
        .filter { it.workText("name").contains(name.trim(), ignoreCase = true) }.take(5).toList()
}
