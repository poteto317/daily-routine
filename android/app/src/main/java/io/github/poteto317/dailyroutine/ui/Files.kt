package io.github.poteto317.dailyroutine.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.*
import java.io.ByteArrayOutputStream
import java.io.InputStream
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import androidx.compose.ui.platform.LocalContext

/** ファイル提供元が宣言するサイズを信用せず実際の読み込み量に上限を設ける。 */
internal fun InputStream.readLimited(maxBytes: Int): ByteArray {
    val bytes = ByteArrayOutputStream()
    val buffer = ByteArray(8192)
    while (true) {
        val count = read(buffer)
        if (count < 0) break
        require(count > 0 && count <= maxBytes - bytes.size())
        bytes.write(buffer, 0, count)
    }
    require(bytes.size() > 0)
    return bytes.toByteArray()
}

@Composable
fun JsonFiles(
    name: String,
    export: (() -> String)?,
    onImport: ((String) -> Unit)?,
    current: () -> Boolean,
) {
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    var working by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var pending by remember { mutableStateOf<String?>(null) }

    fun execute(action: suspend () -> Unit) {
        if (!current() || working) return
        working = true
        scope.launch {
            message = ""
            try {
                action()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                message = "ファイルを処理できませんでした。形式・容量と保存先を確認してください。"
            } finally {
                working = false
            }
        }
    }

    val create = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) execute {
            resolver.writeJson(uri, current, requireNotNull(export))
            if (current()) message = "JSON を保存しました。"
        }
    }
    val read = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri != null) execute {
            val text = resolver.readJson(uri, 32 * 1024 * 1024, current) { it }
            if (current()) pending = text
        }
    }
    Actions {
        if (export != null) Secondary("JSON を保存", !working) {
            runCatching { create.launch(if (name.endsWith(".json")) name else "$name.json") }
                .onFailure { message = "保存先を開けませんでした。" }
        }
        if (onImport != null) Secondary("JSON を取り込む", !working) {
            runCatching { read.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }
                .onFailure { message = "ファイルを選択できませんでした。" }
        }
    }
    if (working) LinearProgressIndicator()
    if (message.isNotEmpty()) Caption(message)
    pending?.let { text ->
        Confirm("データの取り込み", "選んだファイルで対象の記録を置き換えます。必要な記録は先に書き出してください。", { pending = null }) {
            pending = null
            execute { onImport?.invoke(text) }
        }
    }
}
