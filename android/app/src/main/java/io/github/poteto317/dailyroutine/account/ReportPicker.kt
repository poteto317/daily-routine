package io.github.poteto317.dailyroutine.account

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.ui.Caption
import io.github.poteto317.dailyroutine.ui.Secondary
import io.github.poteto317.dailyroutine.ui.readLimited
import kotlinx.coroutines.*

internal class Attachment(val image: ReportImage, val thumbnail: Bitmap)

private fun ContentResolver.readAttachment(uri: Uri): Attachment {
    if (uri.scheme != "content") throw AccountProblem(BAD_IMAGE)
    val mime = getType(uri)?.takeIf { it in reportImageTypes } ?: throw AccountProblem(BAD_IMAGE)
    val bytes = requireNotNull(openInputStream(uri)).buffered().use { input ->
        input.mark(1)
        if (input.read() < 0) throw AccountProblem(BAD_IMAGE)
        input.reset()
        try {
            input.readLimited(REPORT_MAX_BYTES)
        } catch (_: IllegalArgumentException) {
            throw AccountProblem(TOO_LARGE)
        }
    }
    val image = ReportImage(mime, bytes)
    image.problem()?.let { throw AccountProblem(it) }
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    if (options.outWidth < 1 || options.outHeight < 1) throw AccountProblem(BAD_IMAGE)
    options.inJustDecodeBounds = false
    options.inSampleSize = 1
    while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 384) options.inSampleSize *= 2
    val preview = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) ?: throw AccountProblem(BAD_IMAGE)
    return Attachment(image, preview)
}

private suspend fun pickImages(resolver: ContentResolver, current: List<Attachment>, uris: List<Uri>) =
    withContext(Dispatchers.IO) {
        val next = current.toMutableList()
        val errors = linkedSetOf<String>()
        for (uri in uris) {
            ensureActive()
            if (next.size >= REPORT_MAX_IMAGES) {
                errors.add(TOO_MANY)
                break
            }
            try {
                next.add(resolver.readAttachment(uri))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                errors.add((e as? AccountProblem)?.message ?: "画像を読み込めません。ファイルを確認してください。")
            }
        }
        next.toList() to errors.joinToString("\n")
    }

@Composable
internal fun ReportPicker(
    selected: List<Attachment>, enabled: Boolean,
    reading: (Boolean) -> Unit, onChange: (List<Attachment>) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val resolver = LocalContext.current.contentResolver
    var task by remember { mutableStateOf<Job?>(null) }
    var error by remember { mutableStateOf("") }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { files ->
        if (files.isNotEmpty() && enabled && task == null) {
            reading(true)
            error = ""
            task = scope.launch {
                try {
                    val result = withTimeoutOrNull(30_000L) { pickImages(resolver, selected, files) }
                    if (result == null) {
                        error = "読み込みがタイムアウトしました。"
                    } else {
                        onChange(result.first)
                        error = result.second
                    }
                } finally {
                    task = null
                    reading(false)
                }
            }
        }
    }
    HorizontalDivider()
    Text("スクリーンショット（任意）", style = MaterialTheme.typography.titleSmall)
    Caption("PNG・JPEG・WebP・GIF、1枚5 MiB以下、最大3枚。")
    selected.forEachIndexed { index, file ->
        Row(
            Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Image(
                file.thumbnail.asImageBitmap(), contentDescription = "添付画像 " + (index + 1),
                modifier = Modifier.weight(1f).height(120.dp).clip(MaterialTheme.shapes.small),
            )
            TextButton(
                onClick = { onChange(selected - file); error = "" },
                enabled = enabled,
            ) { Text((index + 1).toString() + "枚目を外す") }
        }
    }
    if (task == null) {
        Secondary("画像を選ぶ", enabled && selected.size < REPORT_MAX_IMAGES) {
            try {
                picker.launch(reportImageTypes.toTypedArray())
            } catch (_: Exception) {
                error = "ファイル選択画面を開けませんでした。"
            }
        }
    } else {
        LinearProgressIndicator(Modifier.fillMaxWidth())
        Secondary("読み込みを中止") { task?.cancel() }
    }
    AccountStatus(error, error = true)
}
