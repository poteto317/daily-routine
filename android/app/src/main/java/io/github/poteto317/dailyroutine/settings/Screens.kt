package io.github.poteto317.dailyroutine.settings

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.BuildConfig
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject

@Composable
fun SettingsScreen(s: Session) {
    var section by rememberSaveable { mutableStateOf("main") }
    BackHandler(section != "main") { section = "main" }
    val title = when (section) {
        "time" -> "時間の設定"
        "visible" -> "機能の表示"
        "order" -> "メニューの並び順"
        "backup" -> "バックアップ"
        "privacy" -> "データについて"
        else -> ""
    }
    @Composable fun header() {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Secondary("設定に戻る") { section = "main" }
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
    }
    if (section == "order") {
        Order(s) { header() }
        return
    }
    key(section) {
        Page {
            if (section != "main") header()
            when (section) {
                "time" -> Times(s)
                "visible" -> Features(s)
                "backup" -> BackupPanel(s)
                "privacy" -> Privacy()
                else -> {
                    VersionPanel()
                    Appearance(s)
                    Panel("よく使う設定") {
                        Link("時間の設定", "所要時間・通知・集中と休憩・表示の更新") { section = "time" }
                        Link("通知設定", "通知の許可・動作テスト・ログ") { s.navigate("notifications") }
                        Link("機能の表示") { section = "visible" }
                        Link("メニューの並び順") { section = "order" }
                    }
                    Panel("記録と地域") {
                        Link("運動種目の管理") { s.navigate("exercises") }
                        Link("天気の地域設定") { s.navigate("location") }
                        Link("電車の遅延設定") { s.navigate("train") }
                    }
                    Panel("データとアカウント") {
                        Link("同期履歴管理", s.email ?: "匿名アカウント") { s.navigate("sync-management") }
                        Link("バックアップ", "JSON の書き出し・取り込み") { section = "backup" }
                        Link("API キー管理") { s.navigate("api-key") }
                        Link("データについて") { section = "privacy" }
                    }
                }
            }
        }
    }
}

@Composable
private fun Link(label: String, detail: String = "", open: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(role = Role.Button, onClick = open)
            .padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(label, fontWeight = FontWeight.Medium)
            if (detail.isNotEmpty()) Caption(detail)
        }
        Text("›", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleLarge)
    }
}

@Composable
private fun VersionPanel() {
    var result by rememberSaveable { mutableStateOf("未確認") }
    var checking by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    Panel("現在のバージョン") {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("v" + BuildConfig.VERSION_NAME, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Caption("Android 版  ·  " + BuildConfig.VERSION_CODE)
            }
            Action(if (checking) "確認中…" else "更新を確認", !checking) {
                checking = true
                scope.launch {
                    val failure = "確認できませんでした。通信状態を確認して、もう一度お試しください。"
                    result = try {
                        withTimeoutOrNull(20_000) { checkRelease(BuildConfig.VERSION_CODE) } ?: failure
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        failure
                    } finally {
                        checking = false
                    }
                }
            }
        }
        if (checking) LinearProgressIndicator(Modifier.fillMaxWidth()) else Caption(result)
    }
}

private fun Session.setting(change: JSONObject.() -> Unit) {
    edit { obj("settings").change() }
}

@Composable
private fun Appearance(s: Session) {
    val settings = s.data.obj("settings")
    Panel("表示と操作") {
        Caption("テーマ")
        Actions {
            for ((key, label) in listOf("light" to "ライト", "dark" to "ダーク", "auto" to "端末に合わせる")) {
                FilterChip(
                    selected = settings.optString("theme", "light") == key,
                    onClick = { s.setting { put("theme", key) } }, label = { Text(label) },
                )
            }
        }
        Caption("ルーティンを左にスワイプしたとき")
        Actions {
            for ((key, label) in listOf("edit" to "編集", "delete" to "削除")) {
                FilterChip(
                    selected = settings.optString("swipeAction", "delete") == key,
                    onClick = { s.setting { put("swipeAction", key) } }, label = { Text(label) },
                )
            }
        }
    }
}

@Composable
private fun Times(s: Session) {
    val settings = s.data.obj("settings")
    val values = remember { mutableStateMapOf<String, String>() }
    var busy by remember { mutableStateOf(false) }
    Panel("時間（分）") {
        Caption("開始後の通知と表示の自動更新は 0 分でオフにできます。復帰時と日付変更時には常に更新します。")
        for (item in numberOptions) {
            val text = values[item.key] ?: settings.optString(item.key)
            Field("${item.label}（${item.min}〜${item.max}）", text, { values[item.key] = it }, numeric = true)
            if (!item.accepts(text)) Text("${item.min}〜${item.max} の整数で入力してください。", color = MaterialTheme.colorScheme.error)
        }
        val valid = numberOptions.all { it.accepts(values[it.key] ?: settings.optString(it.key)) }
        Action("時間を保存", valid && !busy) {
            busy = true
            val edits = values.toMap()
            s.save({
                val current = obj("settings")
                edits.forEach { (key, value) ->
                    require(current.opt(key) == settings.opt(key)) { "設定が変更されました。画面を開き直してください。" }
                    current.put(key, value.toInt())
                }
            }, { busy = false; values.clear(); s.message("時間の設定を保存しました。") }, { busy = false; s.message(it) })
        }
    }
}

@Composable
private fun Features(s: Session) {
    val flags = s.data.obj("settings").obj("visibleFeatures")
    Panel("メニューに表示する機能") {
        for ((key, label) in visibleOptions(s.data, s.isAdmin)) {
            val checked = flags.optBoolean(key, true)
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(checked, role = Role.Switch) { enabled ->
                    s.setting { put("visibleFeatures", obj("visibleFeatures").put(key, enabled)) }
                },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(label, Modifier.weight(1f))
                Switch(checked, onCheckedChange = null)
            }
        }
    }
}

@Composable
private fun Order(s: Session, header: @Composable () -> Unit) {
    val items = menuItems(s).filterNot { it.fixed }
    ReorderList(
        items, key = { it.id }, label = { it.label },
        onMove = { from, to -> s.edit { moveMenu(this, s.isAdmin, items[from].id, items[to].id) } },
        header = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                header()
                Caption("右端をドラッグするか、タップして移動先を選べます。")
                Secondary("既定の順に戻す") { s.setting { remove("menuOrder") } }
            }
        },
    ) { item, handle ->
        Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surface) {
            Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(item.label, Modifier.weight(1f))
                handle()
            }
        }
    }
}
