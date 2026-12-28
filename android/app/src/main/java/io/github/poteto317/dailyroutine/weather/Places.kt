package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.*
import java.io.Serializable
import java.math.BigDecimal
import java.math.RoundingMode
import org.json.JSONObject

/** 単位は 0.01 度。端末から得た元の位置を画面状態、保存先、URL に持ち込まない。 */
internal data class WeatherPoint(private val lat: Int, private val lon: Int) : Serializable {
    init { require(lat in -9000..9000 && lon in -18000..18000) }

    val latitude get() = BigDecimal.valueOf(lat.toLong(), 2).toPlainString()
    val longitude get() = BigDecimal.valueOf(lon.toLong(), 2).toPlainString()
    val key get() = "$latitude,$longitude"
    val label get() = "$latitude, $longitude"

    companion object {
        fun of(latitude: Double, longitude: Double): WeatherPoint {
            require(latitude in -90.0..90.0 && longitude in -180.0..180.0)
            // Web の Number.toFixed(2) と同じく、実際の浮動小数点値を丸める。
            fun scaled(value: Double) = BigDecimal(value).movePointRight(2).setScale(0, RoundingMode.HALF_UP).toInt()
            return WeatherPoint(scaled(latitude), scaled(longitude))
        }

        fun parse(key: String): WeatherPoint? {
            if (key.length !in 9..14) return null
            val lat = key.substringBefore(',').toDoubleOrNull() ?: return null
            val lon = key.substringAfter(',').toDoubleOrNull() ?: return null
            return runCatching { of(lat, lon) }.getOrNull()?.takeIf { it.key == key }
        }
    }
}

internal data class WeatherPlace(val point: WeatherPoint, val name: String? = null) : Serializable

internal val tokyo = WeatherPlace(WeatherPoint.of(35.6762, 139.6503), "東京")

internal data class WeatherSelection(
    val place: WeatherPlace = tokyo,
    val preload: Boolean = false,
    val revision: String = "",
) {
    val accepted get() = revision.isNotEmpty()
}

private const val LOCATION = "weatherLocation"

internal fun JSONObject.weatherSelection(): WeatherSelection {
    val stored = obj(LOCATION)
    val point = WeatherPoint.parse(stored.optString("point")) ?: return WeatherSelection()
    val revision = (stored.opt("revision") as? String)?.takeIf { it.isNotBlank() } ?: return WeatherSelection()
    return WeatherSelection(WeatherPlace(point, stored.placeText("name")), stored.opt("preload") == true, revision)
}

internal fun JSONObject.selectWeather(expected: WeatherSelection, place: WeatherPlace, preload: Boolean) {
    require(weatherSelection() == expected) { "地域が変更されました。もう一度選択してください。" }
    put(LOCATION, json("point" to place.point.key, "name" to place.name, "revision" to id(), "preload" to preload))
    if (place.point != expected.place.point) remove(FORECAST_CACHE)
}

internal fun JSONObject.resetWeather(expected: WeatherSelection) {
    require(weatherSelection() == expected) { "地域が変更されました。設定を確認してください。" }
    remove(LOCATION)
    remove(FORECAST_CACHE)
    remove(NAME_CACHE)
}

private fun JSONObject.placeText(key: String) = (opt(key) as? String)?.trim()?.takeIf {
    it.length in 1..180 && it.none { c -> c.isISOControl() || c in '\u202a'..'\u202e' || c in '\u2066'..'\u2069' }
}

internal fun placeName(response: JSONObject): String? {
    val address = response.obj("address")
    return listOf("city", "town", "village", "county", "state").firstNotNullOfOrNull { address.placeText(it) }
}

internal fun cityResults(response: JSONObject): List<WeatherPlace> {
    require(!response.optBoolean("error"))
    if (!response.has("results")) return emptyList()
    val results = response.getJSONArray("results")
    return (0 until minOf(10, results.length())).mapNotNull { index ->
        val row = results.optJSONObject(index) ?: return@mapNotNull null
        val city = row.placeText("name") ?: return@mapNotNull null
        val lat = row.opt("latitude") as? Number ?: return@mapNotNull null
        val lon = row.opt("longitude") as? Number ?: return@mapNotNull null
        val point = runCatching { WeatherPoint.of(lat.toDouble(), lon.toDouble()) }.getOrNull()
            ?: return@mapNotNull null
        val label = listOfNotNull(city, row.placeText("admin1"), row.placeText("country"))
            .distinct().joinToString(" ・ ")
        WeatherPlace(point, label.takeIf { it.length <= 180 } ?: city)
    }.distinctBy { it.point }
}
