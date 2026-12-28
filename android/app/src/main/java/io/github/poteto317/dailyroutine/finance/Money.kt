package io.github.poteto317.dailyroutine.finance

import io.github.poteto317.dailyroutine.core.objects
import io.github.poteto317.dailyroutine.core.sameJson
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.Normalizer
import java.text.NumberFormat
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

internal const val MAX_YEN = 9_007_199_254_740_991L
internal const val CHANGED = "表示中に内容が変わりました。戻って最新の内容を確認してください。"
internal const val INVALID_BUDGET = "家計簿の形式が正しくありません。保存内容やバックアップを確認してください。"
internal const val INVALID_SHOPPING = "買い物データを読み込めません。保存内容やバックアップを確認してください。"

internal fun JSONObject.word(key: String): String = opt(key) as? String ?: ""
internal val JSONObject.refId get() = word("id")
internal fun JSONObject.decimal(): BigDecimal = (get("amount") as Number).toString().toBigDecimal()

internal fun List<JSONObject>.originalIndex(old: JSONObject): Int {
    val index = indexOfFirst { it.refId == old.refId }
    check(index >= 0 && old.refId.isNotBlank() && count { it.refId == old.refId } == 1 &&
        sameJson(get(index), old)) { CHANGED }
    return index
}

internal fun JSONArray.checkedRows(message: String): List<JSONObject> =
    objects().also { check(it.size == length()) { message } }

internal fun dateOrNull(value: String): LocalDate? =
    if (value.length != 10 || value.startsWith("0000")) null
    else runCatching { LocalDate.parse(value) }.getOrNull()

private val dateFormat = DateTimeFormatter.ofPattern("yyyy年M月d日（E）", Locale.JAPAN)
internal fun LocalDate.label(): String = dateFormat.format(this)

private val digits = Regex("[0-9]+")
private val decimalPattern = Regex("(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)")
private fun normalized(raw: String) = Normalizer.normalize(raw.trim(), Normalizer.Form.NFKC)

/** 買い物とレシートだけは整数円。Web の Number.isSafeInteger と同じ範囲で受け付ける。 */
internal fun parseYen(raw: String): Long? {
    val text = normalized(raw)
    return text.takeIf(digits::matches)?.toLongOrNull()?.takeIf { it in 0..MAX_YEN }
}

internal fun safeYen(raw: Any?): Long? {
    if (raw !is Number || !raw.toDouble().isFinite()) return null
    val number = raw.toLong()
    return number.takeIf { it in 0..MAX_YEN && it.toDouble() == raw.toDouble() }
}

internal val JSONObject.yen: Long? get() = safeYen(opt("amount"))

/** 通常の家計簿にある小数は切り捨てない。空欄や指数表記を 0 円と誤認しない。 */
internal fun parseMoney(raw: String): Number? {
    val text = normalized(raw)
    if (!decimalPattern.matches(text)) return null
    val decimal = text.toBigDecimalOrNull() ?: return null
    if (decimal > MAX_YEN.toBigDecimal()) return null
    val number = decimal.toDouble()
    if (number.toBigDecimal().compareTo(decimal) != 0) return null
    return if (number.toLong().toDouble() == number) number.toLong() else number
}

internal fun moneyText(amount: Number?): String =
    if (amount == null) "金額未入力"
    else NumberFormat.getIntegerInstance(Locale.JAPAN).apply { roundingMode = RoundingMode.HALF_UP }
        .format(amount) + "円"

internal fun JSONObject.amountInput(): String =
    if (opt("amount") is Number) decimal().stripTrailingZeros().toPlainString() else ""
