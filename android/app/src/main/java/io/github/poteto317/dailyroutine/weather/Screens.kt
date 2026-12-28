package io.github.poteto317.dailyroutine.weather

import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.obj
import kotlinx.coroutines.delay

@Composable
fun WeatherScreen(s: Session) = ForecastPage(s, WeatherHttp)

@Composable
fun LocationScreen(s: Session) = LocationPage(s, WeatherHttp)

@Composable
fun TrainScreen(s: Session) = TrainPage(s)

@Composable
fun WeatherPreload(s: Session) = Preload(s, WeatherHttp)

/** 起動時は利用者が許可した地域だけを使う。位置情報の権限を求めたり再測位したりしない。 */
@Composable
internal fun Preload(s: Session, service: WeatherService) {
    val choice = s.local.weatherSelection()
    val visible = s.data.obj("settings").obj("visibleFeatures").optBoolean("weather", true)
    val latest by rememberUpdatedState(s)
    var attempted by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(s.uid, choice, visible) {
        if (!visible || !choice.preload || choice.revision == attempted) return@LaunchedEffect
        delay(1_000)
        attempted = choice.revision
        try {
            fetchWeather(latest, service, preload = true, latest = { latest })
        } catch (_: WeatherProblem) {
            // 先読みができなくても、天気画面を開いたときにもう一度取得する。
        }
    }
}
