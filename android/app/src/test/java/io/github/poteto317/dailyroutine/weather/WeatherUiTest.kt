package io.github.poteto317.dailyroutine.weather

import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.activity.result.ActivityResultRegistry
import androidx.activity.result.ActivityResultRegistryOwner
import androidx.activity.result.contract.ActivityResultContract
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.core.app.ActivityOptionsCompat
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import kotlinx.coroutines.awaitCancellation
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class WeatherUiTest {
    @get:Rule val ui = createComposeRule()
    private val session = TestSession()

    @Test fun noInitialLocationRequestOrWriteAndCanReachSettings() {
        var requests = 0
        ui.setContent { DailyTheme("light") { ForecastPage(session, WeatherService { requests++; forecastBody() }) } }
        ui.onNodeWithText("東京").assertExists()
        ui.onNodeWithText("現在地を使用").assertExists()
        ui.onNodeWithText("東京の予報を取得").performScrollTo().performClick()
        ui.onNodeWithText("小数第2位までに丸めて Open-Meteo に送信します。", substring = true).assertExists()
        ui.onNodeWithText("キャンセル").performClick()
        ui.onNodeWithText("地域を選ぶ").performScrollTo().performClick()
        assertEquals("location", session.page)
        assertEquals(0, session.writes)
        assertEquals(0, requests)
    }

    @Test fun permissionDeniedKeepsTokyoAvailableAndDoesNotRequestForecast() {
        var prompts = 0
        val owner = object : ActivityResultRegistryOwner {
            override val activityResultRegistry = object : ActivityResultRegistry() {
                override fun <I, O> onLaunch(
                    requestCode: Int, contract: ActivityResultContract<I, O>, input: I, options: ActivityOptionsCompat?,
                ) {
                    prompts++
                    assertEquals(android.Manifest.permission.ACCESS_COARSE_LOCATION, input)
                    dispatchResult(requestCode, false)
                }
            }
        }
        var requests = 0
        ui.setContent {
            CompositionLocalProvider(LocalActivityResultRegistryOwner provides owner) {
                DailyTheme("dark") { ForecastPage(session, WeatherService { requests++; forecastBody() }) }
            }
        }
        assertEquals(0, prompts)
        ui.onNodeWithText("現在地を使用").performScrollTo().performClick()
        ui.onNodeWithText("位置情報の許可がありません", substring = true).assertExists()
        ui.onNodeWithText("位置情報のエラーを閉じる").performScrollTo().performClick()
        ui.onNodeWithText("東京の予報を取得").assertIsEnabled()
        assertEquals(1, prompts)
        assertEquals(0, session.writes)
        assertEquals(0, requests)
    }

    @Test fun preloadRequiresConsentAndVisibleFeature() {
        var requests = 0
        ui.setContent { Preload(session, WeatherService { requests++; forecastBody() }) }
        ui.mainClock.advanceTimeBy(2_000)
        assertEquals(0, requests)
        ui.runOnIdle {
            session.editBoth { data, local ->
                local.selectWeather(local.weatherSelection(), tokyo, true)
                data.obj("settings").obj("visibleFeatures").put("weather", false)
            }
        }
        ui.waitForIdle()
        ui.mainClock.advanceTimeBy(2_000)
        assertEquals(0, requests)
        ui.runOnIdle { session.edit { obj("settings").obj("visibleFeatures").put("weather", true) } }
        ui.waitForIdle()
        ui.mainClock.advanceTimeBy(2_000)
        ui.waitForIdle()
        assertEquals(1, requests)
        assertNotNull(session.local.storedForecast(session.local.weatherSelection(), sampleTime))
    }

    @Test fun anOpenPageRefreshesOnceWhenForecastBecomesStale() {
        session.editLocal {
            selectWeather(weatherSelection(), tokyo, false)
            rememberForecast(weatherSelection(), sampleTime, decodeForecast(forecastBody()))
        }
        var requests = 0
        ui.setContent { DailyTheme("light") { ForecastPage(session, WeatherService { requests++; forecastBody() }) } }
        ui.runOnIdle { session.now = sampleTime.plusMinutes(30) }
        ui.waitForIdle()
        assertEquals(0, requests)
        ui.runOnIdle { session.now = sampleTime.plusMinutes(31) }
        ui.waitForIdle()
        assertEquals(1, requests)
        ui.runOnIdle { session.now = sampleTime.plusMinutes(32) }
        ui.waitForIdle()
        assertEquals(1, requests)
    }

    @Test fun preloadingFreshHoursDoesNotSendCoordinatesForANameAlone() {
        session.editLocal {
            selectWeather(weatherSelection(), WeatherPlace(WeatherPoint.of(35.0, 139.0)), true)
            rememberForecast(weatherSelection(), sampleTime, decodeForecast(forecastBody()))
        }
        var requests = 0
        ui.setContent { Preload(session, WeatherService { requests++; json() }) }
        ui.waitForIdle()
        ui.mainClock.advanceTimeBy(2_000)
        ui.waitForIdle()
        assertEquals(0, requests)
    }

    @Test fun cancelledForecastIsNotRetriedByTheClockOrSaved() {
        session.editLocal { selectWeather(weatherSelection(), tokyo, false) }
        var requests = 0
        var stopped = false
        ui.setContent {
            DailyTheme("dark") {
                ForecastPage(session, WeatherService {
                    requests++
                    try { awaitCancellation() } finally { stopped = true }
                })
            }
        }
        ui.onNodeWithText("取得を中止").performClick()
        ui.onNodeWithText("取得を中止しました。").assertExists()
        ui.runOnIdle { session.now = sampleTime.plusDays(1) }
        ui.waitForIdle()
        assertTrue(stopped)
        assertEquals(1, requests)
        assertNull(session.local.storedForecast(session.local.weatherSelection(), session.now))
    }

    @Test fun searchRequiresAnActionAndSaveFailureRetainsSelectedPlace() {
        var searches = 0
        val service = WeatherService {
            searches++
            json("results" to listOf(json(
                "name" to "神戸市", "latitude" to 34.6913, "longitude" to 135.1829,
            )))
        }
        ui.setContent { DailyTheme("dark") { LocationPage(session, service) } }
        ui.onNodeWithText("地域名").performScrollTo().performTextInput("神戸")
        assertEquals(0, searches)
        ui.onNodeWithText("検索").performScrollTo().performClick()
        ui.onNodeWithText("神戸市").performScrollTo().performClick()
        session.problem = "端末の空き容量が不足しています。"
        ui.onNodeWithText("保存して予報を見る").performClick()
        ui.onNodeWithText(session.problem!!).assertExists()
        assertEquals("", session.page)
        assertFalse(session.local.weatherSelection().accepted)
        session.problem = null
        ui.onNodeWithText("保存して予報を見る").performClick()
        assertEquals("weather", session.page)
        assertEquals("神戸市", session.local.weatherSelection().place.name)
        assertEquals(1, searches)
    }

    @Test fun forecastSwitchesDaysAndKeepsStaleDataAfterFailure() {
        session.editLocal {
            selectWeather(weatherSelection(), tokyo, true)
            rememberForecast(weatherSelection(), sampleTime.minusHours(1), decodeForecast(forecastBody()))
        }
        var requests = 0
        ui.setContent {
            DailyTheme("dark") {
                ForecastPage(session, WeatherService { requests++; error("network") })
            }
        }
        ui.onNodeWithText("前回の予報", substring = true).assertExists()
        ui.onNodeWithText("今日の天気").assertExists()
        ui.onNodeWithText("1/1（金）").performClick()
        ui.onNodeWithText("1/1（金）の時間別予報").performScrollTo().assertIsDisplayed()
        ui.onNodeWithText("更新する").performScrollTo().performClick()
        ui.waitForIdle()
        assertEquals(2, requests)
        ui.onNodeWithText("1/1（金）の時間別予報").assertExists()
    }

    @Test fun locationResetRequiresConfirmation() {
        session.editLocal { selectWeather(weatherSelection(), WeatherPlace(WeatherPoint.of(35.0, 139.0)), true) }
        ui.setContent { DailyTheme("light") { LocationScreen(session) } }
        ui.onNodeWithText("地域をリセット").performScrollTo().performClick()
        ui.onNodeWithText("キャンセル").performClick()
        assertTrue(session.local.weatherSelection().accepted)
        ui.onNodeWithText("地域をリセット").performClick()
        ui.onNodeWithText("リセットする").performClick()
        assertFalse(session.local.weatherSelection().accepted)
        assertEquals(tokyo, session.local.weatherSelection().place)
    }

    @Test fun trainRegistrationAndRemovalRequireSuccessfulWrites() {
        ui.setContent { DailyTheme("light") { TrainScreen(session) } }
        ui.onNodeWithText("未接続", substring = true).assertExists()
        ui.onNodeWithText("遅延通知を有効にする").performClick()
        ui.onNodeWithText("路線を追加").performScrollTo().performClick()
        ui.onNodeWithText("山手線").performClick()
        session.problem = "保存できませんでした。"
        ui.onNodeWithText("追加").performClick()
        ui.onNodeWithText(session.problem!!).assertExists()
        assertTrue(session.data.monitoredLines().isEmpty())
        session.problem = null
        ui.onNodeWithText("追加").performClick()
        assertEquals("yamanote", session.data.monitoredLines().single().id)
        ui.onNodeWithContentDescription("山手線を削除").performScrollTo().performClick()
        ui.onNodeWithText("キャンセル").performClick()
        assertEquals(1, session.data.monitoredLines().size)
        ui.onNodeWithContentDescription("山手線を削除").performClick()
        ui.onNodeWithText("削除する").performClick()
        assertTrue(session.data.monitoredLines().isEmpty())
    }
}
