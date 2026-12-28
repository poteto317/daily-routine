package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.*
import java.io.Serializable
import org.json.JSONArray
import org.json.JSONObject

internal data class RailLine(val id: String, val name: String, val company: String) : Serializable

/** Web 版の src/features/settings/state/constants.ts と共通の路線 ID。 */
internal val railLines = listOf(
    RailLine("yamanote", "山手線", "JR東日本"),
    RailLine("chuo", "中央線", "JR東日本"),
    RailLine("sobu", "総武線", "JR東日本"),
    RailLine("keihin-tohoku", "京浜東北線", "JR東日本"),
    RailLine("shonan-shinjuku", "湘南新宿ライン", "JR東日本"),
    RailLine("ginza", "銀座線", "東京メトロ"),
    RailLine("marunouchi", "丸ノ内線", "東京メトロ"),
    RailLine("hibiya", "日比谷線", "東京メトロ"),
    RailLine("tozai", "東西線", "東京メトロ"),
    RailLine("den-en-toshi", "田園都市線", "東急電鉄"),
    RailLine("toyoko", "東横線", "東急電鉄"),
)

private const val INVALID_LINES = "路線の設定を読み取れません。同期履歴を確認してください。"

private fun JSONObject.trainSettings(): JSONObject {
    val settings = getJSONObject("settings")
    require(!settings.has("trainDelay") || settings.optJSONObject("trainDelay") != null) { INVALID_LINES }
    val train = settings.obj("trainDelay")
    require(!train.has("monitoredLines") || train.optJSONArray("monitoredLines") != null) { INVALID_LINES }
    return train
}

internal fun JSONObject.monitoredLines(): List<RailLine> {
    val lines = trainSettings().arr("monitoredLines")
    return List(lines.length()) { i ->
        val raw = requireNotNull(lines.optJSONObject(i)) { INVALID_LINES }
        fun field(key: String) = requireNotNull((raw.opt(key) as? String)?.takeIf { it.isNotBlank() }) { INVALID_LINES }
        RailLine(field("lineId"), field("lineName"), field("company"))
    }
}

internal fun JSONObject.enableTrainDelay(enabled: Boolean) {
    val train = trainSettings()
    train.put("enabled", enabled)
    if (!train.has("monitoredLines")) train.put("monitoredLines", JSONArray())
    getJSONObject("settings").put("trainDelay", train)
}

internal fun JSONObject.monitorLine(id: String) {
    val train = trainSettings()
    require(train.optBoolean("enabled")) { "遅延通知を有効にしてください。" }
    val line = requireNotNull(railLines.find { it.id == id }) { "路線を選んでください。" }
    require(monitoredLines().none { it.id == id }) { "この路線はすでに登録されています。" }
    val lines = train.arr("monitoredLines")
    lines.put(json("lineId" to line.id, "lineName" to line.name, "company" to line.company))
    train.put("monitoredLines", lines)
}

internal fun JSONObject.removeLine(expected: RailLine) {
    val lines = monitoredLines()
    val index = lines.indices.singleOrNull { lines[it].id == expected.id }
    require(index != null && lines[index] == expected) { "登録路線が変更されました。もう一度確認してください。" }
    trainSettings().getJSONArray("monitoredLines").remove(index)
}
