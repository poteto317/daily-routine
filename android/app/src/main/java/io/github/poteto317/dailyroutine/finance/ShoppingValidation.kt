package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.*
import java.net.IDN
import java.net.URI
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

/** URL を登録時と表示時に検査する。カスタムスキームや認証情報を外部アプリに渡さない。 */
internal fun productLink(raw: String): String? {
    if (raw.isBlank()) return ""
    if (raw.any { it.isISOControl() || it == '\\' }) return null
    return runCatching {
        val uri = URI(raw.trim().replace(" ", "%20"))
        val scheme = uri.scheme?.lowercase()
        require(scheme == "http" || scheme == "https")
        val authority = requireNotNull(uri.rawAuthority)
        require(authority.isNotBlank() && '@' !in authority && '%' !in authority && uri.rawUserInfo == null)
        val server = if (uri.host != null) uri else {
            val host = IDN.toASCII(authority.substringBefore(':'), IDN.USE_STD3_ASCII_RULES)
            URI("$scheme://$host${authority.removePrefix(authority.substringBefore(':'))}")
        }
        val host = requireNotNull(server.host)
        require(server.port in -1..65535)
        val port = if (server.port == -1) "" else ":${server.port}"
        val path = uri.rawPath.orEmpty().ifEmpty { "/" }
        val query = uri.rawQuery?.let { "?$it" }.orEmpty()
        val fragment = uri.rawFragment?.let { "#$it" }.orEmpty()
        URI("$scheme://${host.lowercase()}$port$path$query$fragment").toASCIIString()
    }.getOrNull()
}

internal val JSONObject.purchases get() = objects("purchases")
internal val JSONObject.offers get() = objects("offers")
internal val JSONObject.shopKind get() = ShopKind.entries.first { it.key == word("kind") }

private fun JSONObject.validSchedule(field: String): Boolean {
    val kind = word("kind")
    if (kind == "once" || kind == "wish") return opt(field) === JSONObject.NULL
    val schedule = optJSONObject(field) ?: return false
    return kind == "repeat" && (safeYen(schedule.opt("days")) ?: 0) in 1L..MAX_DAYS.toLong() &&
        dateOrNull(schedule.word("due")) != null &&
        schedule.opt("automatic") is Boolean && schedule.opt("deferred") is Boolean
}

private fun JSONObject.validProduct(ids: MutableSet<String>): Boolean =
    refId.isNotBlank() && ids.add(refId) && opt("product") is String && opt("store") is String &&
        (opt("amount") === JSONObject.NULL || yen != null)

private fun JSONObject.validOffers(): Boolean {
    val ids = mutableSetOf<String>()
    val values = optJSONArray("offers") ?: return false
    return (0 until values.length()).all {
        val offer = values.optJSONObject(it) ?: return false
        offer.validProduct(ids) && offer.word("product").isNotBlank() && offer.opt("note") is String &&
            offer.opt("url") is String && productLink(offer.word("url")) != null
    }
}

private fun JSONObject.validPurchases(ids: MutableSet<String>, today: LocalDate?): Boolean {
    val values = optJSONArray("purchases") ?: return false
    var last = today
    for (index in 0 until values.length()) {
        val purchase = values.optJSONObject(index) ?: return false
        val date = dateOrNull(purchase.word("date")) ?: return false
        if (last != null && date > last) return false
        if (!purchase.validProduct(ids) || purchase.word("name").isBlank() ||
            purchase.has("budget") && purchase.word("budget") !in setOf("pending", "posted") ||
            !purchase.validSchedule("before") || !purchase.validSchedule("after")) return false
        last = date
    }
    return true
}

/** 通常表示では時計を戻した端末の実績も開ける。復元時だけ未来日の購入を拒否する。 */
internal fun validShoppingItems(items: JSONArray, today: LocalDate? = null): Boolean {
    val ids = mutableSetOf<String>()
    val purchases = mutableSetOf<String>()
    return (0 until items.length()).all {
        val item = items.optJSONObject(it) ?: return false
        item.refId.isNotBlank() && ids.add(item.refId) && item.word("name").isNotBlank() &&
            item.opt("note") is String && item.validSchedule("schedule") && safeYen(item.opt("updatedAt")) != null &&
            item.validOffers() && item.validPurchases(purchases, today) && item.opt("done") is Boolean &&
            (!item.optBoolean("done") || item.word("kind") != "repeat" && item.arr("purchases").length() > 0)
    }
}

fun canRestoreShoppingItems(items: JSONArray, today: LocalDate): Boolean = validShoppingItems(items, today)
