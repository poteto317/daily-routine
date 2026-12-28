package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.*
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.*
import kotlinx.coroutines.test.runTest
import org.junit.Assert.*
import org.junit.Test

class WeatherRequestTest {
    private val s = TestSession()
    private fun choose() = s.editLocal {
        selectWeather(weatherSelection(), WeatherPlace(WeatherPoint.of(34.69, 135.18)), true)
    }

    @Test fun consentRequiredAndFreshCacheSkipsTheNetwork() = runTest {
        var requests = 0
        val service = WeatherService { url ->
            requests++
            if (url.contains("nominatim")) json("address" to json("city" to "神戸市")) else forecastBody()
        }
        fetchWeather(s, service, force = true)
        assertEquals(0, requests)
        choose()
        fetchWeather(s, service)
        assertEquals(2, requests)
        fetchWeather(s, service)
        assertEquals(2, requests)
        s.now = s.now.plusMinutes(31)
        fetchWeather(s, service)
        assertEquals(3, requests)
        fetchWeather(s, service, force = true)
        assertEquals(4, requests)
    }

    @Test fun forecastShownBeforeNameAndNameDoesNotChangeForecastAge() = runTest {
        choose()
        val selection = s.local.weatherSelection()
        val forecastVisible = CompletableDeferred<Unit>()
        val service = WeatherService { url ->
            if (url.contains("nominatim")) {
                forecastVisible.await()
                s.now = s.now.plusSeconds(1)
                json("address" to json("city" to "神戸市"))
            } else forecastBody()
        }
        fetchWeather(s, service, onForecast = {
            assertNull(s.local.nameFor(selection.place.point, s.now))
            forecastVisible.complete(Unit)
        })
        assertTrue(forecastVisible.isCompleted)
        assertEquals("神戸市", s.local.nameFor(selection.place.point, s.now))
        assertEquals(sampleTime, s.local.storedForecast(selection, s.now)!!.updated)
    }

    @Test fun failureToResolveNameDoesNotHideForecastOrCacheFallbackName() = runTest {
        choose()
        fetchWeather(s, WeatherService { url ->
            if (url.contains("nominatim")) error("bad name") else forecastBody()
        })
        val selection = s.local.weatherSelection()
        assertNotNull(s.local.storedForecast(selection, s.now))
        assertNull(s.local.nameFor(selection.place.point, s.now))
        fetchWeather(s, WeatherService { url ->
            assertTrue(url.contains("nominatim"))
            json("address" to json("city" to "神戸市"))
        })
        assertEquals("神戸市", s.local.nameFor(selection.place.point, s.now))
    }

    @Test fun timeoutDoesNotReplaceStaleCacheOrExposeDetails() = runTest {
        choose()
        val choice = s.local.weatherSelection()
        s.editLocal { rememberForecast(choice, sampleTime, decodeForecast(forecastBody())) }
        s.now = s.now.plusHours(1)
        val error = runCatching {
            fetchWeather(s, WeatherService { delay(31_000); forecastBody() })
        }.exceptionOrNull()
        assertTrue(error?.message.orEmpty().contains("時間"))
        assertEquals(sampleTime, s.local.storedForecast(choice, s.now)!!.updated)
        val invalid = runCatching {
            fetchWeather(s, WeatherService { error("秘密") })
        }.exceptionOrNull()
        assertNotNull(invalid)
        assertFalse(invalid?.message.orEmpty().contains("秘密"))
    }

    @Test fun cancellationAndChangedSessionDiscardLateReplies() = runTest {
        choose()
        val before = s.local.toString()
        val started = CompletableDeferred<Unit>()
        val job = launch {
            fetchWeather(s, WeatherService {
                started.complete(Unit)
                withContext(NonCancellable) { delay(250); forecastBody() }
            })
        }
        started.await()
        job.cancelAndJoin()
        assertEquals(before, s.local.toString())
        var visible = false
        launch {
            fetchWeather(s, WeatherService {
                s.active = false
                forecastBody()
            }, onForecast = { visible = true })
        }.join()
        assertFalse(visible)
        assertEquals(before, s.local.toString())
    }

    @Test fun aDifferentSelectionDiscardsBothPendingResults() = runTest {
        choose()
        var published = false
        val started = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val job = launch {
            fetchWeather(s, WeatherService { url ->
                started.complete(Unit)
                release.await()
                if (url.contains("nominatim")) json("address" to json("city" to "旧地名")) else forecastBody()
            }, onForecast = { published = true }, onName = { published = true })
        }
        started.await()
        s.editLocal { selectWeather(weatherSelection(), tokyo, false) }
        val writes = s.writes
        release.complete(Unit)
        job.join()
        assertFalse(published)
        assertEquals(writes, s.writes)
        assertNull(s.local.storedForecast(s.local.weatherSelection(), s.now))
    }

    @Test fun httpRejectsRedirectsUnexpectedSizesAndMalformedUtf8() {
        class Connection(private val code: Int, val bytes: ByteArray) : HttpURLConnection(URL("https://example.invalid/")) {
            override fun connect() = Unit
            override fun usingProxy() = false
            override fun disconnect() = Unit
            override fun getResponseCode() = code
            override fun getInputStream() = bytes.inputStream()
        }
        val redirect = Connection(302, "{}".toByteArray())
        assertThrows(Exception::class.java) { readWeatherResponse(redirect) }
        assertFalse(redirect.instanceFollowRedirects)
        assertFalse(redirect.useCaches)
        assertTrue(redirect.readTimeout in 1..30_000)
        assertTrue(redirect.connectTimeout in 1..30_000)
        assertThrows(Exception::class.java) { readWeatherResponse(Connection(200, ByteArray(1_000_000))) }
        assertThrows(Exception::class.java) { readWeatherResponse(Connection(200, byteArrayOf(-1))) }
        assertEquals(1, readWeatherResponse(Connection(200, """{"x":1}""".toByteArray())).getInt("x"))
    }
}
