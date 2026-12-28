package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class WeatherTest {
    @Test fun roundsCoordinatesBeforeSendingAndSaving() {
        val point = WeatherPoint.of(35.6762, 139.6503)
        assertEquals("35.68,139.65", point.key)
        assertEquals("-0.01,180.00", WeatherPoint.of(-0.006, 180.0).key)
        val url = forecastUrl(point)
        assertTrue(url.startsWith("https://api.open-meteo.com/v1/forecast?latitude=35.68&longitude=139.65"))
        assertTrue(url.contains("forecast_days=7"))
        assertTrue(url.contains("hourly="))
        assertTrue(url.contains("relative_humidity_2m"))
        assertTrue(reverseUrl(point).contains("lat=35.68&lon=139.65"))
        val local = JSONObject()
        val initial = local.weatherSelection()
        assertEquals(tokyo, initial.place)
        assertFalse(initial.accepted)
        local.selectWeather(initial, WeatherPlace(point), true)
        assertFalse(local.toString().contains("35.6762"))
        assertTrue(local.weatherSelection().accepted)
        assertTrue(local.weatherSelection().preload)
        assertEquals(point, local.weatherSelection().place.point)
        assertThrows(IllegalArgumentException::class.java) { WeatherPoint.of(90.001, 0.0) }
        assertThrows(IllegalArgumentException::class.java) { WeatherPoint.of(0.0, Double.NaN) }
    }

    @Test fun denialAndTimeoutDoNotReadOrSaveAPosition() = runTest {
        var reads = 0
        val denied = runCatching { currentPoint(false) { reads++; tokyo.point } }.exceptionOrNull()
        assertTrue(denied?.message.orEmpty().contains("許可"))
        assertEquals(0, reads)
        val timed = runCatching { currentPoint(true) { delay(11_000); tokyo.point } }.exceptionOrNull()
        assertTrue(timed?.message.orEmpty().contains("時間"))
        assertEquals(tokyo.point, currentPoint(true) { tokyo.point })
    }

    @Test fun placeSearchEncodesQueriesAndSkipsMalformedOrDuplicateCandidates() {
        val url = cityUrl(" 神戸&x=1 ")
        assertTrue(url.startsWith("https://geocoding-api.open-meteo.com/v1/search?"))
        assertTrue(url.contains("%E7%A5%9E%E6%88%B8%26x%3D1"))
        assertThrows(IllegalArgumentException::class.java) { cityUrl("  ") }
        val city = json("name" to "神戸市", "admin1" to "兵庫県", "country" to "日本",
            "latitude" to 34.6913, "longitude" to 135.1829)
        val choices = cityResults(json("results" to listOf(
            city, city, city.copyJson().put("latitude", -100.0), json("name" to "不明"),
        )))
        assertEquals("34.69,135.18", choices.single().point.key)
        assertTrue(choices.single().name.orEmpty().contains("兵庫県"))
        assertTrue(cityResults(json()).isEmpty())
        assertEquals("西町", placeName(json("address" to json("town" to "西町", "state" to "県"))))
        assertNull(placeName(json("address" to json("city" to JSONObject.NULL))))
    }

    @Test fun mapsSevenDaysAndTwentyFourHoursAcrossYearBoundary() {
        val data = decodeForecast(forecastBody(8))
        assertEquals(7, data.days.size)
        assertEquals(listOf("晴れ", "曇り", "曇り", "雨", "雪", "晴れ時々曇り", "雨"),
            data.days.map { it.sky.label })
        val first = data.days.first()
        assertEquals(17, first.high)
        assertEquals(-1, first.low)
        assertEquals(25, first.rain)
        assertEquals(first.date, data.selected(first.date.minusDays(1), first.date))
        val tomorrow = first.date.plusDays(1)
        assertEquals(tomorrow, data.selected(tomorrow, first.date))
        val hours = data.hoursFor(first.date, sampleTime)
        assertEquals(24, hours.size)
        assertEquals(first.date.atTime(23, 0), hours.first().time)
        assertEquals(tomorrow.atTime(22, 0), hours.last().time)
        assertEquals(60, hours.first().humidity)
        assertEquals(5, hours.first().wind)
        assertEquals(8, hours.first().temperature)
        assertEquals("雪", hours.first().sky.label)
        assertEquals(24, data.hoursFor(tomorrow, sampleTime).count { it.time.toLocalDate() == tomorrow })
        assertEquals(sampleTime.withMinute(0), data.hoursFor(first.date, sampleTime.withMinute(0)).first().time)
    }

    @Test fun missingValuesDoNotTurnIntoZeroAndNoHoursStillGivesDailyForecasts() {
        val body = forecastBody()
        body.remove("hourly")
        body.obj("daily").arr("precipitation_probability_max").put(0, JSONObject.NULL)
        val result = decodeForecast(body)
        assertNull(result.days.first().rain)
        assertTrue(result.hours.isEmpty())
        assertThrows(Exception::class.java) { decodeForecast(json()) }
        assertThrows(Exception::class.java) { decodeForecast(forecastBody(0)) }
        body.obj("daily").arr("time").put(0, "2026-02-31")
        assertThrows(Exception::class.java) { decodeForecast(body) }
    }

    @Test fun localForecastExpiresAfterTwelveHoursAndDropsYesterdayWithoutDirtyingProfile() {
        val raw = forecastBody()
        val profile = Profile.initial().edit(1) { _, local ->
            local.selectWeather(local.weatherSelection(), tokyo, true)
            local.rememberForecast(local.weatherSelection(), sampleTime, decodeForecast(raw))
        }
        assertFalse(profile.dirty)
        val local = Profile.decode(profile.encode()).local
        val selection = local.weatherSelection()
        fun cached(minutes: Long) = local.storedForecast(selection, sampleTime.plusMinutes(minutes))
        assertNull(cached(-1))
        assertFalse(cached(30)!!.stale)
        assertTrue(cached(31)!!.stale)
        assertEquals(6, cached(720)!!.data.days.size)
        assertEquals(144, cached(720)!!.data.hours.size)
        assertNull(cached(721))
        assertEquals(decodeForecast(raw), cached(0)!!.data)
        assertFalse(profile.data.toString().contains("139.65"))
    }

    @Test fun nameCacheIsBoundedAndResetInvalidatesDelayedUpdatesEvenForTheSamePoint() {
        val local = JSONObject()
        repeat(11) { n ->
            local.selectWeather(local.weatherSelection(), WeatherPlace(WeatherPoint.of(35.0, 139.0 + n)), true)
            local.rememberName(local.weatherSelection(), sampleTime, "地域$n")
        }
        val old = local.weatherSelection()
        val point = old.place.point
        assertNull(local.nameFor(WeatherPoint.of(35.0, 139.0), sampleTime))
        assertEquals("地域10", local.nameFor(point, sampleTime.plusDays(30)))
        assertNull(local.nameFor(point, sampleTime.plusDays(31)))
        assertNull(local.nameFor(point, sampleTime.minusHours(1)))
        local.rememberForecast(old, sampleTime, decodeForecast(forecastBody()))
        local.resetWeather(old)
        assertFalse(local.weatherSelection().accepted)
        assertNull(local.nameFor(point, sampleTime))
        local.selectWeather(local.weatherSelection(), old.place, false)
        local.rememberName(old, sampleTime, "古い地名")
        local.rememberForecast(old, sampleTime, decodeForecast(forecastBody()))
        assertNull(local.storedForecast(local.weatherSelection(), sampleTime))
        assertNull(local.nameFor(point, sampleTime))
        assertThrows(IllegalArgumentException::class.java) { local.resetWeather(old) }
    }
}
