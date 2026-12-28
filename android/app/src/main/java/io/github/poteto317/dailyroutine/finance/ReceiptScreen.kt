package io.github.poteto317.dailyroutine.finance

import android.app.DatePickerDialog
import android.graphics.BitmapFactory
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.retain.retain
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.google.firebase.functions.FirebaseFunctionsException
import io.github.poteto317.dailyroutine.core.PhotoUpload
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import kotlinx.coroutines.*

private const val UNAVAILABLE = "現在レシートを読み取れません。ログインや端末の認証を確認するか、手入力してください。"
private const val NOT_RECEIPT = "日本円のレシート1枚を、日付と合計が見えるように撮り直してください。"

private fun scanError(error: Exception) = when ((error as? FirebaseFunctionsException)?.code) {
    FirebaseFunctionsException.Code.RESOURCE_EXHAUSTED ->
        "本日の上限に達しました。手入力するか、明日もう一度お試しください。"
    FirebaseFunctionsException.Code.FAILED_PRECONDITION,
    FirebaseFunctionsException.Code.UNAUTHENTICATED,
    FirebaseFunctionsException.Code.PERMISSION_DENIED -> UNAVAILABLE
    else -> if (error is IllegalStateException) UNAVAILABLE
        else "読み取りに失敗しました。通信を確認して再試行するか、手入力してください。"
}

@Composable
internal fun ReceiptScreen(
    s: Session, onCancel: () -> Unit, onSaved: (LocalDate) -> Unit, onManual: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val latest by rememberUpdatedState(s)
    val upload = remember { PhotoUpload() }
    // 写真は構成変更をまたいでメモリだけに保持し、端末保存・再送はしない。
    var image by retain { mutableStateOf<ByteArray?>(null) }
    var request by remember { mutableStateOf<Job?>(null) }
    var response by retain { mutableStateOf<ReceiptDraft?>(null) }
    var error by remember { mutableStateOf("") }
    fun clear() {
        request?.cancel()
        request = null
        image = null
        response = null
        error = ""
    }
    fun send(bytes: ByteArray) {
        if (request != null || !s.isCurrent() || s.isAnonymous) return
        val sent = s.data.checkoutCategories()
        error = ""
        val job = scope.launch(start = CoroutineStart.LAZY) {
            try {
                val draft = upload.send(s, bytes) { encoded, current ->
                    scanReceipt(encoded, sent, current)
                }
                ensureActive()
                if (!s.isCurrent()) return@launch
                if (draft == null) {
                    error = NOT_RECEIPT
                    image = null
                } else {
                    val current = latest.data.checkoutCategories()
                    val id = draft.categoryId
                    response = if (sent[id] == current[id]) draft else draft.copy(categoryId = "")
                }
            } catch (_: TimeoutCancellationException) {
                error = "読み取りがタイムアウトしました。通信状態を確認してください。"
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (s.isCurrent()) error = scanError(e)
            } finally {
                if (request === coroutineContext[Job]) request = null
            }
        }
        request = job
        job.start()
    }
    BackHandler(request != null) { clear() }
    val bytes = image
    val draft = response
    if (draft != null && bytes != null && !s.isAnonymous) {
        ReceiptReview(s, draft, bytes, onCancel = { clear(); onCancel() }, onSaved = { clear(); onSaved(it) })
        return
    }
    Page {
        Panel("レシートから登録") {
            if (s.isAnonymous) {
                Caption("読み取りにはメールアドレスでのログインが必要です。手入力はそのまま使えます。")
            } else if (request != null) {
                Text("レシートを読み取っています…")
                LinearProgressIndicator(Modifier.fillMaxWidth())
                Secondary("中止") { clear() }
            } else {
                Caption("個人情報を隠し、日本円のレシートを1枚ずつ撮影してください。1日20回まで。")
                if (bytes == null) {
                    PhotoInput { if (s.isCurrent()) { image = it; error = "" } }
                } else {
                    ReceiptPhoto(bytes, true)
                    Text(
                        "この写真と支出カテゴリ名を Firebase 経由で Claude（Anthropic）に送信します。",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Caption("位置情報を除いた写真を使用します。写真は家計簿に保存されません。")
                    Action("送信して読み取る") { send(bytes) }
                    Secondary("写真を選び直す") { clear() }
                }
            }
            FinanceError(error)
            Actions {
                Secondary("手入力に切り替える") { clear(); onManual() }
                TextButton(onClick = { clear(); onCancel() }) { Text("キャンセル") }
            }
        }
    }
}

@Composable
private fun ReceiptPhoto(bytes: ByteArray, preview: Boolean) {
    val bitmap = remember(bytes) { BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap() }
    var expanded by remember { mutableStateOf(false) }
    if (bitmap != null) {
        if (preview || expanded) Image(
            bitmap, "レシートの写真",
            modifier = Modifier.fillMaxWidth().then(if (expanded) Modifier else Modifier.heightIn(max = 300.dp)),
            contentScale = if (expanded) ContentScale.FillWidth else ContentScale.Fit,
        )
        TextButton(onClick = { expanded = !expanded }) {
            Text(if (expanded) "写真を閉じる" else if (preview) "写真を拡大" else "写真を確認する")
        }
    }
}

@Composable
private fun ReceiptReview(
    s: Session, draft: ReceiptDraft, bytes: ByteArray, onCancel: () -> Unit, onSaved: (LocalDate) -> Unit,
) {
    val context = LocalContext.current
    val commit = rememberFormCommit()
    var input by rememberSaveable { mutableStateOf(draft.amount) }
    var date by rememberSaveable { mutableStateOf(draft.date) }
    val amount = parseYen(input)?.takeIf { it > 0 }
    val selected = date
    val day = rememberCheckout(s, selected ?: s.today)
    BackHandler(commit.busy) { }
    Page {
        Panel("読み取り内容を確認") {
            Caption("写真と照らし合わせ、購入日・支払合計・カテゴリを修正できます。")
            ReceiptPhoto(bytes, false)
            Caption("購入日")
            if (selected == null) {
                Secondary("購入日を選ぶ") {
                    val t = s.today
                    DatePickerDialog(
                        context, { _, y, m, d -> date = LocalDate.of(y, m + 1, d) },
                        t.year, t.monthValue - 1, t.dayOfMonth,
                    ).show()
                }
                Caption("購入日を読み取れませんでした。日付を選択してください。")
            } else DateBar(selected) { if (it.year in 1000..9999) date = it }
            MoneyField(input, { input = it }, "支払合計（円）", integer = true)
            if (amount == null) FinanceError("1 円以上の整数を入力してください。")
            val review = checkoutOptions(s, day, MatchMode.RECEIPT, if (selected == null) null else amount, draft.categoryId)
            SaveButtons(commit, "この内容で登録", review != null && amount != null && selected != null, onCancel) {
                if (review != null && amount != null && selected != null) {
                    commit.save(s, { postReceipt(amount, review) }) {
                        s.message(if (review.ids.isEmpty()) "支出を1件登録しました。" else "レシートにまとめました。支出は1件です。")
                        onSaved(selected)
                    }
                }
            }
        }
    }
}
