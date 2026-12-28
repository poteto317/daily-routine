package io.github.poteto317.dailyroutine.ui

import android.content.Context
import android.graphics.*
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.FileProvider
import androidx.core.graphics.createBitmap
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayOutputStream
import java.io.File
import kotlinx.coroutines.*
import kotlin.math.roundToInt

internal fun allowedImage(width: Int, height: Int): Boolean =
    width in 1..16384 && height in 1..16384 && width.toLong() * height <= 50_000_000L

/** Web の preparePhoto と同じ上限。回転を適用し、位置情報を含む EXIF は持ち出さない。 */
private fun resizePhoto(bytes: ByteArray): ByteArray {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    require(allowedImage(options.outWidth, options.outHeight))
    options.inJustDecodeBounds = false
    val edge = maxOf(options.outWidth, options.outHeight)
    while (edge / (options.inSampleSize.coerceAtLeast(1) * 2) >= 1568) {
        options.inSampleSize = options.inSampleSize.coerceAtLeast(1) * 2
    }
    val input = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options))
    try {
        val exif = ExifInterface(bytes.inputStream())
        val scale = minOf(1f, 1568f / maxOf(input.width, input.height))
        val rotate = exif.rotationDegrees
        val w = (input.width * scale).roundToInt().coerceAtLeast(1)
        val h = (input.height * scale).roundToInt().coerceAtLeast(1)
        val output = if (rotate % 180 == 0) createBitmap(w, h) else createBitmap(h, w)
        try {
            Canvas(output).apply {
                drawColor(Color.WHITE)
                translate(output.width / 2f, output.height / 2f)
                rotate(rotate.toFloat())
                scale(if (exif.isFlipped) -scale else scale, scale)
                drawBitmap(input, -input.width / 2f, -input.height / 2f, Paint(Paint.FILTER_BITMAP_FLAG))
            }
            val jpeg = ByteArrayOutputStream()
            require(output.compress(Bitmap.CompressFormat.JPEG, 85, jpeg))
            require(jpeg.size() in 1..(2 * 1024 * 1024))
            return jpeg.toByteArray()
        } finally {
            output.recycle()
        }
    } finally {
        input.recycle()
    }
}

private fun cameraUri(context: Context, file: File): Uri =
    FileProvider.getUriForFile(context, context.packageName + ".photos", file)

@Composable
fun PhotoInput(onImage: (ByteArray) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var fileName by rememberSaveable { mutableStateOf<String?>(null) }
    var task by remember { mutableStateOf<Job?>(null) }
    var error by remember { mutableStateOf("") }
    val target = remember { File(context.cacheDir, "camera") }
    val onReady by rememberUpdatedState(onImage)

    fun load(uri: Uri, temporary: File? = null) {
        error = ""
        task = scope.launch {
            try {
                val result = withTimeoutOrNull(30_000) {
                    withContext(Dispatchers.IO) {
                        require(uri.scheme == "content")
                        val bytes = requireNotNull(context.contentResolver.openInputStream(uri))
                            .use { it.readLimited(20 * 1024 * 1024) }
                        ensureActive()
                        resizePhoto(bytes)
                    }
                }
                if (result == null) error = "読み込みがタイムアウトしました。" else onReady(result)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                error = "画像を読み込めません。20 MB 以下の写真を選んでください。"
            } finally {
                temporary?.delete()
                task = null
            }
        }
    }

    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) load(uri)
    }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val file = fileName?.let { File(target, it) }
        fileName = null
        if (ok && file != null) load(cameraUri(context, file), file) else file?.delete()
    }
    Actions {
        Secondary("撮影する", task == null) {
            runCatching {
                target.mkdirs()
                val file = File.createTempFile("capture-", ".jpg", target)
                fileName = file.name
                camera.launch(cameraUri(context, file))
            }.onFailure {
                fileName?.let { File(target, it).delete() }
                fileName = null
                error = "カメラを開けませんでした。写真を選択してください。"
            }
        }
        Secondary("写真を選ぶ", task == null) {
            pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        }
        if (task != null) Secondary("中止") { task?.cancel() }
    }
    if (task != null) LinearProgressIndicator()
    if (error.isNotBlank()) Caption(error)
}
