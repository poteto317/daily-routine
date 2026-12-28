package io.github.poteto317.dailyroutine.finance

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.YearMonth
import kotlinx.coroutines.*
import org.json.JSONObject

private data class PendingImport(val items: AllowanceItems, val previous: JSONObject)

/** 月別支出は書き出し専用。収支項目は専用 JSON の型と件数を確認してから全件を置き換える。 */
@Composable
internal fun BudgetFiles(s: Session, month: YearMonth? = null, canExport: Boolean = true) {
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    val commit = remember { FinanceCommit() }
    var pending by remember { mutableStateOf<PendingImport?>(null) }
    var error by remember { mutableStateOf("") }
    var working by remember { mutableStateOf(false) }
    val enabled = !working && !commit.busy

    fun perform(failure: String, block: suspend () -> Unit) {
        if (!s.isCurrent() || working) return
        working = true
        error = ""
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                error = failure
            } finally {
                working = false
            }
        }
    }

    val write = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) perform("書き出しに失敗しました。保存先と空き容量を確認してください。") {
            val data = s.data
            resolver.writeJson(uri, s::isCurrent) {
                (month?.let { data.exportMonth(it) } ?: data.exportAllowance()).toString(2)
            }
            if (s.isCurrent()) s.message("JSON を保存しました。")
        }
    }
    val read = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null && month == null) perform("この画面で書き出した収支項目の JSON（1 MB まで）を選んでください。") {
            val previous = s.data
            val items = resolver.readJson(uri, ALLOWANCE_MAX_BYTES, s::isCurrent, ::parseAllowance)
            if (s.isCurrent()) pending = PendingImport(items, previous)
        }
    }
    Actions {
        val label = if (month == null) "JSON を書き出す" else "この月の支出を JSON で保存"
        Secondary(label, canExport && enabled) {
            val file = if (month == null) "$ALLOWANCE_TYPE-${s.today}" else "daily-routine-budget-$month"
            runCatching { write.launch("$file.json") }.onFailure { error = "保存先を開けませんでした。" }
        }
        if (month == null) Secondary("JSON を取り込む", enabled) {
            runCatching { read.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }
                .onFailure { error = "ファイルを選択できませんでした。" }
        }
    }
    if (!enabled) Caption("処理中…")
    FinanceError(error)
    FinanceError(commit.error)
    pending?.let { request ->
        Confirm(
            "収支項目を取り込みますか？",
            "${request.items.counts} を読み込みます。現在の収入・固定費・変動費はすべて置き換わります。",
            onDismiss = { pending = null },
        ) {
            pending = null
            commit.save(s, { request.items.applyTo(this, request.previous) }) {
                s.message("${request.items.counts} を取り込みました。")
            }
        }
    }
}
