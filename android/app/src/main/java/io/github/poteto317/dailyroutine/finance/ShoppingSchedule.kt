package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.copyJson
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.abs
import kotlin.math.sign
import org.json.JSONObject

internal const val MAX_DAYS = 3650

internal enum class ShopKind(val label: String) {
    ONCE("今回だけ"), REPEAT("繰り返し"), WISH("いつか買う");

    val key: String get() = name.lowercase()
}

internal data class Cycle(
    val days: Int,
    val due: LocalDate,
    val automatic: Boolean = true,
    val deferred: Boolean = false,
) {
    init {
        require(days in 1..MAX_DAYS && due.year in 1..9999)
    }

    fun suggested(today: LocalDate): Boolean {
        val lead = if (deferred) 0 else minOf(3, days / 7)
        return due <= today.plusDays(lead.toLong())
    }

    fun defer(today: LocalDate): Cycle {
        val delay = (days + 4) / 5
        return copy(
            days = if (automatic) (days + delay).coerceAtMost(MAX_DAYS) else days,
            due = maxOf(today, due).plusDays(delay.toLong()), deferred = true,
        )
    }

    fun afterPurchase(date: LocalDate, previous: LocalDate?): Cycle {
        var interval = days
        if (automatic && previous != null && date > previous) {
            // 購入実績との差を半分取り込み、一度の変更は従来の間隔の 1/4 まで。
            val difference = ChronoUnit.DAYS.between(previous, date).toInt() - days
            val step = minOf((abs(difference) + 1) / 2, (days + 3) / 4)
            interval = (days + difference.sign * step).coerceIn(1, MAX_DAYS)
        }
        return copy(days = interval, due = date.plusDays(interval.toLong()), deferred = false)
    }

    fun asJson(existing: JSONObject?): JSONObject =
        (existing?.copyJson() ?: JSONObject()).put("days", days).put("due", due.toString())
            .put("automatic", automatic).put("deferred", deferred)

    fun label(previous: Cycle? = null): String {
        val old = if (previous != null && previous.days != days) "${previous.days}日ごと → " else ""
        return "次回 ${due.label()}  ·  $old${days}日ごと"
    }
}

internal fun JSONObject.cycle(field: String = "schedule"): Cycle? {
    val value = optJSONObject(field) ?: return null
    return Cycle(
        value.getInt("days"), LocalDate.parse(value.getString("due")),
        value.getBoolean("automatic"), value.getBoolean("deferred"),
    )
}

internal fun JSONObject.restoresSchedule(): Boolean {
    val current = cycle() ?: return false
    return current == purchases.firstOrNull()?.cycle("after")
}
