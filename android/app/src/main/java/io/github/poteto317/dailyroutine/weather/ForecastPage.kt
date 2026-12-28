package io.github.poteto317.dailyroutine.weather

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.format.DateTimeFormatter
import java.util.Locale

private val updatedLabel = DateTimeFormatter.ofPattern("M/d HH:mm", Locale.JAPAN)

@Composable
internal fun ForecastPage(s: Session, service: WeatherService) {
    val choice = s.local.weatherSelection()
    val latest by rememberUpdatedState(s)
    var pending by rememberSaveable { mutableStateOf<WeatherPlace?>(null) }
    var request by remember(choice) { mutableIntStateOf(0) }
    var cancelled by rememberSaveable(choice.revision) { mutableStateOf(false) }
    var wasFresh by remember(choice) { mutableStateOf(false) }
    var working by remember(choice) { mutableStateOf(false) }
    var error by remember(choice) { mutableStateOf("") }
    var received by remember(choice) { mutableStateOf<StoredForecast?>(null) }
    var name by remember(choice) { mutableStateOf<String?>(null) }
    val now = remember(s.local, s.now, received, request) { s.actionNow() }
    val saved = remember(s.local, choice, now) { s.local.storedForecast(choice, now) }
    val forecast = received?.visibleAt(now) ?: saved
    val place = choice.place
    val label = place.name ?: name ?: s.local.nameFor(place.point, now) ?: place.point.label

    LaunchedEffect(choice, request, cancelled, s.today) {
        working = false
        error = ""
        if (!choice.accepted || cancelled) return@LaunchedEffect
        working = true
        try {
            fetchWeather(
                s, service, force = request > 0, latest = { latest },
                onForecast = { received = it }, onName = { name = it },
            )
        } catch (e: WeatherProblem) {
            error = e.message.orEmpty()
        } finally {
            working = false
        }
    }

    // 開いたままの画面でも、更新間隔や復帰時の日時で期限切れになった瞬間に一度だけ取り直す。
    val fresh = forecast?.stale == false
    LaunchedEffect(choice, fresh) {
        if (wasFresh && !fresh && !cancelled && !working) request++
        wasFresh = fresh
    }

    Page {
        Panel {
            Text(label, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.headlineSmall)
            if (forecast != null) Caption("最終更新  ${forecast.updated.format(updatedLabel)}  ・  日本時間")
            if (!choice.accepted) Caption("東京の予報を見るか、予報を表示する地域を選んでください。")
            if (working) {
                LinearProgressIndicator(Modifier.fillMaxWidth())
                WeatherNotice(when {
                    forecast == null -> "天気予報を取得しています…"
                    forecast.stale -> "前回の予報を表示しています。更新中…"
                    else -> "予報と地名を確認しています…"
                })
            }
            if (cancelled) WeatherNotice("取得を中止しました。")
            if (error.isNotEmpty()) WeatherNotice(
                error + if (forecast != null) " 前回の予報を表示しています。" else "", true,
            )
            Actions {
                when {
                    !choice.accepted -> Action("東京の予報を取得") { pending = tokyo }
                    working -> Secondary("取得を中止") { cancelled = true }
                    else -> Action(if (forecast == null && error.isNotEmpty()) "再試行" else "更新する") {
                        cancelled = false
                        request++
                    }
                }
                Secondary("地域を選ぶ") { s.navigate("location") }
            }
            if (pending == null) CurrentLocation(s) { pending = it }
            Caption("現在地はおおよその位置を1回取得します。送信前に確認できます。")
        }
        if (forecast != null) key(choice.revision) { ForecastSections(forecast.data, s.now) }
        Panel {
            ProviderLink("予報  ·  Open-Meteo", "https://open-meteo.com/")
            if (place.name == null) ProviderLink(
                "地名  ·  © OpenStreetMap contributors", "https://www.openstreetmap.org/copyright",
            )
            if (place.name != null && place != tokyo) ProviderLink("地名検索  ·  GeoNames", "https://www.geonames.org/")
        }
    }
    pending?.let { PlaceDialog(s, it, { pending = null }) }
}

@Composable
internal fun ProviderLink(label: String, url: String) {
    val handler = LocalUriHandler.current
    var failed by remember { mutableStateOf(false) }
    TextButton(
        onClick = { failed = runCatching { handler.openUri(url) }.isFailure },
        contentPadding = PaddingValues(vertical = 8.dp),
    ) {
        Text(label, textDecoration = TextDecoration.Underline, style = MaterialTheme.typography.bodyMedium)
    }
    if (failed) WeatherNotice("リンクを開けませんでした。", true)
}
