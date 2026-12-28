package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.callCloud
import io.github.poteto317.dailyroutine.core.json
import java.time.LocalDate
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import org.json.JSONObject

internal data class ReceiptDraft(val date: LocalDate?, val amount: String, val categoryId: String)

internal fun decodeReceipt(response: JSONObject?, sent: Map<String, String>): ReceiptDraft? {
    if (response == null) return null
    require(response.has("date") && response.has("amount") && response.has("categoryIndex"))
    val choice = safeYen(response.opt("categoryIndex"))?.takeIf { it in 1..sent.size.toLong() }
    return ReceiptDraft(
        dateOrNull(response.word("date"))?.takeIf { it.year in 1000..9999 },
        response.yen?.takeIf { it > 0 }?.toString().orEmpty(),
        choice?.let { sent.keys.elementAt(it.toInt() - 1) }.orEmpty(),
    )
}

/** 送信時の並びを固定する。外部へ送るのは JPEG とカテゴリ名だけで、ID は端末に残す。 */
internal suspend fun scanReceipt(
    image: String,
    categories: Map<String, String>,
    isCurrent: () -> Boolean,
    send: suspend (String, JSONObject) -> JSONObject? = ::callCloud,
): ReceiptDraft? {
    val sent = categories.entries.filter { it.value.isNotBlank() }.take(100).associate { (id, name) ->
        id to name.trim().take(100).dropLastWhile { it.isHighSurrogate() }
    }
    currentCoroutineContext().ensureActive()
    check(isCurrent())
    val response = send("scanBudgetReceipt", json("image" to image, "categories" to sent.values))
    currentCoroutineContext().ensureActive()
    check(isCurrent())
    return decodeReceipt(response, sent)
}
