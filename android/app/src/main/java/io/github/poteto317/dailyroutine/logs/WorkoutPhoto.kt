package io.github.poteto317.dailyroutine.logs

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import com.google.firebase.functions.FirebaseFunctionsException
import com.google.firebase.functions.FirebaseFunctionsException.Code
import io.github.poteto317.dailyroutine.core.PhotoUpload
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.callCloud
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.*
import org.json.JSONObject

/** 画像は画面内にだけ保持し、回転・画面遷移時に自動再送しない。 */
internal class PhotoStatus {
    var pending by mutableStateOf<ByteArray?>(null)
    var task by mutableStateOf<Job?>(null)
    var notice by mutableStateOf("")
    var candidates by mutableStateOf<List<String>>(emptyList())
    var pickerKey by mutableIntStateOf(0)
    val busy get() = task != null || pending != null

    fun reset() {
        task?.cancel()
        task = null
        pending = null
        candidates = emptyList()
        notice = ""
        pickerKey++
    }
}

private fun failure(code: Code): String = when (code) {
    Code.RESOURCE_EXHAUSTED -> "今日の判定の上限に達しました。明日また使えます。"
    Code.UNAUTHENTICATED, Code.PERMISSION_DENIED -> "この環境で判定できないか、再ログインが必要です。"
    Code.FAILED_PRECONDITION -> "現在、写真判定は利用できません。"
    Code.DEADLINE_EXCEEDED -> "判定がタイムアウトしました。"
    Code.UNAVAILABLE -> "接続できません。通信状況を確認してください。"
    else -> "写真の判定に失敗しました。時間をおいてお試しください。"
}

@Composable
internal fun WorkoutPhoto(
    s: Session,
    options: List<Exercise>,
    photo: PhotoStatus,
    upload: PhotoUpload = remember { PhotoUpload() },
    call: suspend (String, JSONObject) -> JSONObject? = ::callCloud,
    select: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val latestOptions by rememberUpdatedState(options)
    val latestSelection by rememberUpdatedState(select)
    val choices = photoOptions(options)
    DisposableEffect(s.uid, s.isAnonymous, photo) {
        onDispose { photo.reset() }
    }
    fun start(bytes: ByteArray) {
        if (photo.task != null || photo.pending !== bytes || !s.isCurrent() || s.isAnonymous) return
        photo.pending = null
        val request = scope.launch(start = CoroutineStart.LAZY) {
            try {
                val ids = upload.send(s, bytes) { encoded, current ->
                    identifyPhoto(encoded, choices, current, call)
                }
                val matches = photoMatches(latestOptions, ids)
                photo.candidates = matches.map { it.id }
                matches.singleOrNull()?.let { latestSelection(it.id) }
            } catch (_: TimeoutCancellationException) {
                if (isActive && s.isCurrent()) photo.notice = failure(Code.DEADLINE_EXCEEDED)
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: IllegalStateException) {
                if (isActive && s.isCurrent()) photo.notice = failure(Code.UNAUTHENTICATED)
            } catch (e: Exception) {
                if (isActive && s.isCurrent()) {
                    photo.notice = failure((e as? FirebaseFunctionsException)?.code ?: Code.UNKNOWN)
                }
            } finally {
                if (photo.task === coroutineContext.job) {
                    photo.task = null
                    if (photo.notice.isBlank() && photo.candidates.isEmpty()) {
                        photo.notice = "登録されている種目から判定できませんでした。"
                    }
                }
            }
        }
        photo.task = request
        request.start()
    }

    Text("写真から種目を判定", style = MaterialTheme.typography.titleSmall)
    when {
        // 判定中に同期で候補がなくなっても中止できるようにする。
        photo.task != null -> {
            LinearProgressIndicator(Modifier.fillMaxWidth())
            Actions {
                Caption("判定中…")
                Secondary("中止") {
                    photo.reset()
                    photo.notice = "判定を中止しました。送信後は今日の回数に数えることがあります。"
                }
            }
        }
        s.isAnonymous -> Caption("メールアドレスでログインすると写真判定を使えます。")
        choices.isEmpty() -> Caption("判定するには種目を登録してください。")
        else -> {
            key(photo.pickerKey) {
                PhotoInput { bytes ->
                    if (s.isCurrent() && !photo.busy) {
                        photo.notice = ""
                        photo.candidates = emptyList()
                        photo.pending = bytes
                    }
                }
            }
            Caption("写真と種目名を AI（Anthropic）に送ります。送信前に写真を確認できます。")
        }
    }
    val matches = photoMatches(options, photo.candidates)
    val message = when {
        photo.notice.isNotBlank() -> photo.notice
        photo.candidates.isEmpty() -> ""
        matches.isEmpty() -> "判定結果の種目は削除されています。"
        photo.candidates.size == 1 -> "「${matches.first().name}」を選択しました。"
        else -> "候補から選んでください。"
    }
    if (message.isNotEmpty()) {
        Text(message, Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyMedium)
    }
    if (photo.candidates.size > 1) Actions {
        for (match in matches) {
            Secondary(match.name) {
                if (s.isCurrent() && latestOptions.any { it.id == match.id }) {
                    photo.candidates = listOf(match.id)
                    latestSelection(match.id)
                }
            }
        }
    }
    photo.pending?.let { bytes ->
        ConfirmWorkoutPhoto(bytes, choices.size, { photo.pending = null }) { start(bytes) }
    }
}

@Composable
private fun ConfirmWorkoutPhoto(bytes: ByteArray, count: Int, dismiss: () -> Unit, send: () -> Unit) {
    val preview = remember(bytes) {
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = 4 })
            ?.asImageBitmap()
    }
    AlertDialog(
        onDismissRequest = dismiss,
        title = { Text("この写真で判定しますか？") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (preview != null) {
                    Image(preview, "送信する写真", Modifier.fillMaxWidth().heightIn(max = 220.dp))
                    Text("位置情報などの EXIF を除いた写真と種目 $count 件の ID・名前を Firebase に送信します。" +
                        "写真と種目名は判定のため Anthropic に渡ります。")
                    Text("このアプリには保存しません。送信先には一定期間残ります。")
                } else Text("画像を読み込めませんでした。別の写真を選んでください。")
            }
        },
        confirmButton = { Action("送信して判定", preview != null && count > 0, send) },
        dismissButton = { TextButton(onClick = dismiss) { Text("キャンセル") } },
    )
}
