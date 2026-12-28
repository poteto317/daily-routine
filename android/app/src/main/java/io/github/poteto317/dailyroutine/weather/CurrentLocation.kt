package io.github.poteto317.dailyroutine.weather

import android.Manifest.permission.ACCESS_COARSE_LOCATION
import android.content.Context
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import android.os.SystemClock
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.Secondary
import kotlin.coroutines.resume
import kotlinx.coroutines.*

private const val NO_PERMISSION = "位置情報の許可がありません。地域を検索するか、端末の設定でおおよその位置情報を許可してください。"
private const val NO_FIX = "現在地を取得できません。端末の位置情報をオンにするか、地域を検索してください。"

internal suspend fun currentPoint(granted: Boolean, read: suspend () -> WeatherPoint?): WeatherPoint {
    if (!granted) throw WeatherProblem(NO_PERMISSION)
    return try {
        withTimeoutOrNull(10_000) { read() ?: throw WeatherProblem(NO_FIX) }
    } catch (e: CancellationException) {
        throw e
    } catch (_: SecurityException) {
        throw WeatherProblem(NO_PERMISSION)
    } catch (_: Exception) {
        throw WeatherProblem(NO_FIX)
    } ?: throw WeatherProblem("時間内に現在地を取得できませんでした。地域を検索することもできます。")
}

private suspend fun readPosition(context: Context): WeatherPoint? {
    if (ContextCompat.checkSelfPermission(context, ACCESS_COARSE_LOCATION) != PERMISSION_GRANTED) {
        throw SecurityException()
    }
    val manager = context.getSystemService(LocationManager::class.java) ?: return null
    if (!LocationManagerCompat.isLocationEnabled(manager)) return null
    val provider = when {
        Build.VERSION.SDK_INT >= 31 && manager.isProviderEnabled(LocationManager.FUSED_PROVIDER) ->
            LocationManager.FUSED_PROVIDER
        manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
        else -> return null
    }
    return suspendCancellableCoroutine { result ->
        val signal = CancellationSignal()
        result.invokeOnCancellation { signal.cancel() }
        LocationManagerCompat.getCurrentLocation(
            manager, provider, signal, ContextCompat.getMainExecutor(context),
        ) { location ->
            if (result.isActive) {
                val point = location?.takeIf {
                    SystemClock.elapsedRealtimeNanos() - it.elapsedRealtimeNanos in 0L..600_000_000_000L
                }?.let { runCatching { WeatherPoint.of(it.latitude, it.longitude) }.getOrNull() }
                result.resume(point)
            }
        }
    }
}

@Composable
internal fun CurrentLocation(s: Session, select: (WeatherPlace) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val choose by rememberUpdatedState(select)
    var awaitingPermission by rememberSaveable { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var task by remember { mutableStateOf<Job?>(null) }

    fun locate(granted: Boolean) {
        task = scope.launch(start = CoroutineStart.LAZY) {
            try {
                if (!s.isCurrent()) return@launch
                val point = currentPoint(granted) { readPosition(context) }
                ensureActive()
                if (s.isCurrent()) choose(WeatherPlace(point))
            } catch (e: WeatherProblem) {
                error = e.message.orEmpty()
            } finally {
                task = null
            }
        }
        task?.start()
    }
    val request = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (awaitingPermission && s.isCurrent()) locate(granted)
        awaitingPermission = false
    }
    if (task != null) {
        LinearProgressIndicator()
        Secondary("位置の取得を中止") { task?.cancel() }
    } else Secondary("現在地を使用", !awaitingPermission) {
        error = ""
        if (ContextCompat.checkSelfPermission(context, ACCESS_COARSE_LOCATION) == PERMISSION_GRANTED) locate(true)
        else {
            awaitingPermission = true
            runCatching { request.launch(ACCESS_COARSE_LOCATION) }.onFailure {
                awaitingPermission = false
                error = NO_PERMISSION
            }
        }
    }
    if (error.isNotEmpty()) {
        WeatherNotice(error, true)
        Secondary("位置情報のエラーを閉じる") { error = "" }
    }
}
