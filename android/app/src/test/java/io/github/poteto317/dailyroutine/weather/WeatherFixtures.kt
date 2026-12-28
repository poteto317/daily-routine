package io.github.poteto317.dailyroutine.weather

import androidx.compose.runtime.*
import io.github.poteto317.dailyroutine.core.*
import org.json.JSONObject
import java.time.LocalDateTime

internal val sampleTime: LocalDateTime = LocalDateTime.of(2026, 12, 31, 22, 45)

internal fun forecastBody(days: Int = 7, start: LocalDateTime = sampleTime): JSONObject {
    val date = start.toLocalDate()
    val hours = days * 24
    return json(
        "daily" to json(
            "time" to List(days) { date.plusDays(it.toLong()).toString() },
            "temperature_2m_max" to List(days) { 16.5 + it },
            "temperature_2m_min" to List(days) { -1.5 },
            "precipitation_probability_max" to List(days) { 25 },
            "weather_code" to List(days) { listOf(0, 2, 3, 61, 75, 1, 99)[it % 7] },
        ),
        "hourly" to json(
            "time" to List(hours) { date.atStartOfDay().plusHours(it.toLong()).toString() },
            "temperature_2m" to List(hours) { 8.3 },
            "precipitation_probability" to List(hours) { 10 },
            "relative_humidity_2m" to List(hours) { 59.8 },
            "wind_speed_10m" to List(hours) { 4.6 },
            "weather_code" to List(hours) { 71 },
        ),
    )
}

internal class TestSession : Session {
    override var data by mutableStateOf(emptyPayload())
    override var local by mutableStateOf(JSONObject())
    override var now by mutableStateOf(sampleTime)
    var active = true
    var problem: String? = null
    var page = ""
    var message = ""
    var writes = 0
    override val uid = "weather-test"
    override val email: String? = null
    override val isAdmin = false
    override val isAnonymous = true
    override fun isCurrent() = active
    override fun navigate(page: String) { this.page = page }
    override fun back() { page = "back" }
    override fun message(text: String) { message = text }

    override fun editBoth(change: (data: JSONObject, local: JSONObject) -> Unit) {
        val next = data.copyJson()
        val prefs = local.copyJson()
        change(next, prefs)
        data = next
        local = prefs
        writes++
    }

    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        problem?.let { return onFailed(it) }
        edit(change)
        onSaved()
    }

    override fun saveLocal(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        problem?.let { return onFailed(it) }
        editLocal(change)
        onSaved()
    }
}
