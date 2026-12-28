package io.github.poteto317.dailyroutine.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow

internal val notificationQueue = CoroutineScope(SupervisorJob() + Dispatchers.IO.limitedParallelism(1))
internal val deliveryStatus = MutableStateFlow<DeliveryStatus?>(null)

internal fun authenticatedUid(): String? = runCatching { FirebaseAuth.getInstance().currentUser?.uid }.getOrNull()

/** 既存の OS アラーム、再起動、アプリ更新、日時・権限の変更。外部アプリには公開しない。 */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            ALARM, Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED,
            "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED" -> Unit
            else -> return
        }
        val result = goAsync()
        val app = context.applicationContext
        notificationQueue.launch {
            try {
                val device = NotificationDevice(app, ::authenticatedUid)
                val now = System.currentTimeMillis()
                runCatching { device.restore(now) }.onFailure {
                    authenticatedUid()?.let { device.log(it, now, "通知の予約を復旧できませんでした。") }
                }
                val uid = authenticatedUid() ?: return@launch
                deliveryStatus.value = device.status(uid, deliveryStatus.value?.busy == true)
            } finally {
                result.finish()
            }
        }
    }
}
