package io.github.poteto317.dailyroutine.weather

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.*

@Composable
internal fun LocationPage(s: Session, service: WeatherService) {
    val choice = s.local.weatherSelection()
    val place = choice.place
    val label = place.name ?: s.local.nameFor(place.point, s.actionNow()) ?: "保存した現在地"
    var pending by rememberSaveable { mutableStateOf<WeatherPlace?>(null) }
    var reset by rememberSaveable { mutableStateOf(false) }
    var notice by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }

    Page {
        Panel("予報を表示する地域") {
            Text(label, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Caption(place.point.label + if (choice.accepted) "  ・  この端末に保存済み" else "  ・  初期設定")
            if (choice.accepted) {
                SettingSwitch("起動時にも更新する", choice.preload, !saving) { value ->
                    if (!saving) {
                        saving = true
                        s.saveLocal(
                            { selectWeather(choice, place, value) }, { saving = false },
                            { saving = false; s.message(it) },
                        )
                    }
                }
                Caption("保存した座標を使って予報を先読みします。端末の現在地は取り直しません。")
                Actions {
                    Action("予報を見る", !saving) { s.navigate("weather") }
                    Secondary("地域をリセット", !saving) { reset = true }
                }
            } else {
                Caption("保存済みの地域はありません。東京の予報を表示できます。")
                Action("東京の予報を取得") { pending = tokyo }
            }
            WeatherNotice(notice)
        }
        key(choice.place, choice.accepted) {
            Panel("現在地から選ぶ") {
                Caption("おおよその位置情報を1回取得します。保存・送信する前に、丸めた座標を確認できます。")
                if (pending == null && !reset) CurrentLocation(s) { pending = it }
            }
            CitySearch(s, service) { pending = it }
        }
        Panel("データの扱い") {
            Caption("予報には Open-Meteo、現在地の地名には OpenStreetMap の Nominatim を使います。送信する緯度・経度は小数第2位までです。")
            Caption("地域、予報、地名はこの端末だけに保存されます。リセットすると保存した情報を削除し、起動時の更新も停止します。")
        }
    }
    pending?.let { place ->
        PlaceDialog(s, place, { pending = null }) { s.navigate("weather") }
    }
    if (reset) SaveDialog(
        title = "地域をリセットしますか？", action = "リセットする", dismiss = { reset = false },
        save = { ok, fail -> s.saveLocal({ resetWeather(choice) }, ok, fail) },
        onSaved = { reset = false; notice = "地域をリセットしました。" },
    ) {
        Text("「$label」の設定、保存した予報と地名をこの端末から削除し、初期設定の東京に戻します。起動時の更新も停止します。")
    }
}

@Composable
internal fun PlaceDialog(s: Session, place: WeatherPlace, close: () -> Unit, afterSave: () -> Unit = {}) {
    val choice = remember { s.local.weatherSelection() }
    var preload by rememberSaveable { mutableStateOf(choice.preload) }
    SaveDialog(
        title = if (place.name == null) "現在地の天気" else "予報を表示する地域",
        action = "保存して予報を見る", dismiss = close,
        save = { ok, fail ->
            val enabled = preload
            s.saveLocal({ selectWeather(choice, place, enabled) }, ok, fail)
        },
        onSaved = { close(); afterSave() },
    ) { editable ->
        place.name?.let { Text(it, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        Text(place.point.label)
        Text("この地点を端末に保存します。天気画面を開いたときや表示中に予報を更新するため、緯度・経度を小数第2位までに丸めて Open-Meteo に送信します。")
        if (place.name == null) Text("地名を調べるために、同じ座標を OpenStreetMap の Nominatim にも送信します。")
        SettingSwitch("起動時にも更新する", preload, editable) { preload = it }
        Caption("オンにすると、アプリの起動時も同じ送信先に保存済みの座標を送ります。地域設定で解除できます。")
    }
}

@Composable
private fun CitySearch(s: Session, service: WeatherService, select: (WeatherPlace) -> Unit) {
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    var query by rememberSaveable { mutableStateOf("") }
    var results by rememberSaveable { mutableStateOf<List<WeatherPlace>>(emptyList()) }
    var task by remember { mutableStateOf<Job?>(null) }
    var error by remember { mutableStateOf("") }

    Panel("地域を検索") {
        Caption("「検索」を押すと、入力した地域名だけを Open-Meteo の地名検索に送信します。住所や個人名は入力しないでください。")
        Field("地域名", query, {
            if (it.length <= 80) {
                query = it
                task?.cancel()
                error = ""
                results = emptyList()
            }
        })
        if (task != null) {
            LinearProgressIndicator(Modifier.fillMaxWidth())
            Secondary("検索を中止") { task?.cancel() }
        } else Action("検索", query.isNotBlank()) {
            focus.clearFocus()
            val name = query.trim()
            results = emptyList()
            error = ""
            if (name.length < 2) error = "地域名を2文字以上で入力してください。"
            else task = scope.launch(start = CoroutineStart.LAZY) {
                try {
                    val found = searchCities(service, name)
                    ensureActive()
                    if (!s.isCurrent()) return@launch
                    results = found
                    if (results.isEmpty()) error = "候補が見つかりません。市区町村名などで検索してください。"
                } catch (e: WeatherProblem) {
                    ensureActive()
                    error = e.message.orEmpty()
                } finally {
                    task = null
                }
            }
            task?.start()
        }
        WeatherNotice(error, true)
        results.forEach { result ->
            HorizontalDivider()
            Row(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(role = Role.Button) { select(result) },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(result.name.orEmpty(), fontWeight = FontWeight.SemiBold)
                    Caption(result.point.label)
                }
                Text("選択", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
            }
        }
        if (results.isNotEmpty()) ProviderLink("地名検索  ·  GeoNames", "https://www.geonames.org/")
    }
}
