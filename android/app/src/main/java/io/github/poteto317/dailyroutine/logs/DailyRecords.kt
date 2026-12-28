package io.github.poteto317.dailyroutine.logs

import java.text.Normalizer
import java.time.LocalDate
import java.time.LocalTime
import java.util.Locale
import org.json.JSONObject

internal fun LocalDate.weekStart(): LocalDate = minusDays(dayOfWeek.value - 1L)

internal fun JSONObject.saveJournal(
    date: LocalDate,
    today: LocalDate,
    title: String,
    content: String,
    ref: LogRef? = null,
) {
    require(title.isNotBlank() || content.isNotBlank()) { "タイトルまたは本文を入力してください。" }
    if (ref?.date != date) {
        require(date.year >= 1900) { "1900年1月1日以降の日付を選んでください。" }
        require(date <= today) { "未来の日付は保存できません。今日までの日付を選んでください。" }
    }
    writeLog(Log.Journal, date, ref) {
        put("title", title.trim().ifEmpty { "無題" })
        put("content", content.trim())
    }
}

internal fun JSONObject.saveWeekly(
    monday: LocalDate,
    today: LocalDate,
    content: String,
    ref: LogRef? = null,
) {
    require(monday.weekStart() == monday && monday <= today) { "今週までの週を選んでください。" }
    require(content.isNotBlank()) { "本文を入力してください。" }
    writeLog(Log.Weekly, monday, ref) { put("content", content) }
}

private val decimal = Regex("""(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)""")

internal fun positiveNumber(input: String, field: String): Double {
    val text = Normalizer.normalize(input.trim(), Normalizer.Form.NFKC)
    val value = text.takeIf { decimal.matches(it) }?.toDoubleOrNull()
    require(value != null && value.isFinite() && value > 0) { "${field}は0より大きい数値で入力してください。" }
    return value
}

internal fun Double.compact(): String = if (isFinite()) {
    toBigDecimal().stripTrailingZeros().toPlainString()
} else "—"

private fun JSONObject.setNotes(notes: String) {
    if (notes.isBlank()) remove("notes") else put("notes", notes.trim())
}

internal fun JSONObject.saveWeight(date: LocalDate, weight: String, notes: String, ref: LogRef? = null) {
    val kg = positiveNumber(weight, "体重")
    writeLog(Log.Weight, date, ref) {
        put("weight", kg)
        setNotes(notes)
    }
}

internal data class WeightPoint(val date: LocalDate, val kg: Double, val change: Double?)

/** 降順の記録から、欠測日を飛ばした前回比を求める。 */
internal fun weightPoints(entries: List<LogEntry>): List<WeightPoint> =
    entries.mapIndexed { index, entry ->
        val kg = entry.value.getDouble("weight")
        val previous = entries.getOrNull(index + 1)?.value?.getDouble("weight")
        WeightPoint(entry.date, kg, previous?.let { kg - it })
    }

internal fun changeText(delta: Double): String {
    val amount = String.format(Locale.JAPAN, "%.1f", delta)
    return when {
        amount == "-0.0" || amount == "0.0" -> "0.0 kg"
        delta > 0 -> "+$amount kg"
        else -> "$amount kg"
    }
}

internal val mealTypes = linkedMapOf(
    "breakfast" to "朝食", "lunch" to "昼食", "dinner" to "夕食", "snack" to "間食",
)

internal fun JSONObject.saveMeal(
    date: LocalDate,
    type: String,
    time: String,
    description: String,
    notes: String,
    ref: LogRef? = null,
) {
    require(type in mealTypes) { "食事の種類を選んでください。" }
    require(time.length == 5 && runCatching { LocalTime.parse(time) }.isSuccess) {
        "時刻を 00:00 から 23:59 の範囲で入力してください。"
    }
    require(description.isNotBlank()) { "食事内容を入力してください。" }
    writeLog(Log.Meal, date, ref) {
        put("mealType", type)
        put("time", time)
        put("description", description.trim())
        setNotes(notes)
    }
}
