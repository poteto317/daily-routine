package io.github.poteto317.dailyroutine.notifications

import android.Manifest
import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import io.github.poteto317.dailyroutine.R

internal const val ROUTINE_CHANNEL = "routine"
internal const val TIMER_CHANNEL = "pomodoro"
internal const val SILENT_CHANNEL = "pomodoro_silent"
internal const val ALARM = "io.github.poteto317.dailyroutine.REMINDER"

internal fun Context.canPost(): Boolean =
    (Build.VERSION.SDK_INT < 33 ||
        checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
        getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() == true

internal fun Context.canTimeExactly(): Boolean =
    Build.VERSION.SDK_INT < 31 || getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() == true

internal fun Context.channelEnabled(id: String): Boolean =
    getSystemService(NotificationManager::class.java)?.getNotificationChannel(id)?.importance !=
        NotificationManager.IMPORTANCE_NONE

/** アラームに UID や通知本文を含めない。受信時に現在の登録を読み直す。 */
private fun Context.alarmIntent(): PendingIntent = PendingIntent.getBroadcast(
    this, 1, Intent(this, AlarmReceiver::class.java).setAction(ALARM), PendingIntent.FLAG_IMMUTABLE,
)

internal fun Context.setReminder(time: Long?) {
    val manager = requireNotNull(getSystemService(AlarmManager::class.java))
    val intent = alarmIntent()
    if (time == null) {
        manager.cancel(intent)
        return
    }
    if (Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms()) {
        try {
            manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, intent)
            return
        } catch (_: SecurityException) {
            // 確認と予約の間に取り消された場合も通常の予約へ切り替える。
        }
    }
    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, intent)
}

internal fun Context.ensureChannels() {
    val manager = requireNotNull(getSystemService(NotificationManager::class.java))
    val normal = NotificationManager.IMPORTANCE_DEFAULT
    manager.createNotificationChannels(listOf(
        NotificationChannel(ROUTINE_CHANNEL, "ルーティン", normal),
        NotificationChannel(TIMER_CHANNEL, "ポモドーロの終了", normal),
        NotificationChannel(SILENT_CHANNEL, "ポモドーロの終了（消音）", NotificationManager.IMPORTANCE_LOW).apply {
            setSound(null, null)
            enableVibration(false)
        },
    ))
}

internal fun Context.deliver(event: Notice): Boolean {
    val manager = getSystemService(NotificationManager::class.java) ?: return false
    val channel = when (event.kind) {
        Kind.TIMER -> TIMER_CHANNEL
        Kind.SILENT_TIMER -> SILENT_CHANNEL
        Kind.TEST, Kind.ROUTINE -> ROUTINE_CHANNEL
    }
    if (!canPost() || !channelEnabled(channel)) return false
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val content = launch?.let {
        PendingIntent.getActivity(this, 2, it.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
    }
    val notification = Notification.Builder(this, channel)
        .setSmallIcon(R.drawable.ic_notification)
        .setContentTitle(event.title)
        .setContentText(event.body)
        .setStyle(Notification.BigTextStyle().bigText(event.body))
        .setWhen(event.time)
        .setCategory(Notification.CATEGORY_REMINDER)
        .setVisibility(Notification.VISIBILITY_PRIVATE)
        .setAutoCancel(true)
        .setContentIntent(content)
        .build()
    return try {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return false
        manager.notify(fingerprint(event.key), 1, notification)
        true
    } catch (_: SecurityException) {
        false
    }
}
