package io.github.poteto317.dailyroutine.notifications

import android.content.Context
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import io.github.poteto317.dailyroutine.BuildConfig
import io.github.poteto317.dailyroutine.core.Profile
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.timers.inJapan
import kotlinx.coroutines.*

/** 同じ UID に再ログインした場合も、切替前の応答で配信経路を変更しない。 */
private class Owner(val uid: String) {
    var latest: AlarmPlan? = null
    var busy = false
    fun current() = owner === this && authenticatedUid() == uid
}

@Volatile private var owner: Owner? = null

private fun withDevice(
    context: Context,
    uid: String,
    action: suspend Owner.(NotificationDevice) -> Unit,
) {
    val user = owner?.takeIf { it.uid == uid } ?: return
    val app = context.applicationContext
    notificationQueue.launch {
        if (!user.current()) return@launch
        val device = NotificationDevice(app) { uid.takeIf { user.current() } }
        try {
            user.action(device)
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            user.latest = null
            device.log(uid, System.currentTimeMillis(), "通知設定を反映できませんでした。アプリを開き直してください。")
        } finally {
            if (user.current()) deliveryStatus.value = device.status(uid, user.busy)
        }
    }
}

/** 呼び出し側のプロフィールは読み取り専用。予約計算と端末への書き込みは UI スレッドの外で行う。 */
@Synchronized
fun scheduleNotifications(context: Context, uid: String, profile: Profile) {
    if (owner?.uid != uid) {
        owner = Owner(uid)
        deliveryStatus.value = null
    }
    withDevice(context, uid) { device ->
        val now = System.currentTimeMillis()
        val first = latest == null
        val plan = alarmPlan(profile.data, profile.local, now.inJapan().toLocalDate())
        latest = plan
        device.refresh(uid, plan, now, force = first)
        if (BuildConfig.FCM_ROUTINES_ENABLED && device.route(uid) == Route.FCM) {
            switchSubscription(device, enable = true, force = first)
        }
    }
}

@Synchronized
fun cancelNotifications(context: Context) {
    val app = context.applicationContext
    val previous = owner
    owner = null
    deliveryStatus.value = null
    notificationQueue.launch {
        val device = NotificationDevice(app, ::authenticatedUid)
        try {
            device.clear()
            if (BuildConfig.FCM_ROUTINES_ENABLED && previous != null && !device.route(previous.uid).device) {
                releaseSubscriptionToken()
            }
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            // ログアウトは完了済み。受信時にも予約した利用者の UID を照合する。
        }
    }
}

internal fun refreshPermission(context: Context, s: Session) {
    if (!s.isCurrent()) return
    withDevice(context, s.uid) { device ->
        latest?.let { device.refresh(uid, it, System.currentTimeMillis()) }
    }
}

internal fun testNotification(context: Context, s: Session) {
    if (!s.isCurrent()) return
    withDevice(context, s.uid) { device ->
        val sent = device.postTest(uid, System.currentTimeMillis())
        withContext(Dispatchers.Main.immediate) {
            if (s.isCurrent()) s.message(if (sent) "テスト通知を送りました。" else "端末の通知設定を確認してください。")
        }
    }
}

internal fun clearNotificationLog(context: Context, s: Session) {
    if (!s.isCurrent()) return
    withDevice(context, s.uid) { it.clearLogs(uid) }
}

internal fun requestRoute(context: Context, s: Session, enable: Boolean) {
    if (!s.isCurrent() || !BuildConfig.FCM_ROUTINES_ENABLED || (enable && !context.canPost())) return
    withDevice(context, s.uid) { switchSubscription(it, enable, force = true) }
}

private suspend fun Owner.switchSubscription(device: NotificationDevice, enable: Boolean, force: Boolean) {
    if (busy || latest == null || !current()) return
    busy = true
    try {
        do {
            val plan = latest ?: return
            val rules = if (enable) plan.rules else emptyList()
            val digest = try {
                fingerprint(subscriptionBody("preview", rules).toString())
            } catch (_: IllegalArgumentException) {
                device.log(uid, System.currentTimeMillis(), "配信対象を確認してください。サーバーに登録できるのは100件までです。")
                return
            }
            if (!force && digest == device.lastSync(uid)) return
            val pending = device.route(uid).request(enable)
            device.saveRoute(uid, pending)
            device.refresh(uid, plan, System.currentTimeMillis())
            deliveryStatus.value = device.status(uid, busy)
            val success = try {
                submitSubscription(uid, rules, ::current)
            } catch (error: CancellationException) {
                throw error
            } catch (_: Exception) {
                false
            }
            if (!current()) return
            val now = System.currentTimeMillis()
            if (!success) {
                device.log(uid, now, "切替結果を確認できません。ルーティンの端末予約を保留中です。")
                return
            }
            device.saveRoute(uid, pending.confirm(true), if (enable) digest else null)
            device.refresh(uid, latest ?: return, now)
            device.log(uid, now, if (enable) "サーバーに登録しました。" else "端末での通知に戻しました。")
            // 通信中に予定が変更されたときだけ、確定した新しい内容を続けて送る。
        } while (enable && current() && latest?.rules != rules)
    } finally {
        busy = false
    }
}

class RoutineMessagingService : FirebaseMessagingService() {
    // 既存の syncRoutines は FCM の登録トークンを使用する。
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onNewToken(token: String) {
        if (!BuildConfig.FCM_ROUTINES_ENABLED) return
        val uid = authenticatedUid() ?: return
        // プロセス再作成時は、次にプロフィールを開いた時点で登録する。
        withDevice(this, uid) { device ->
            if (device.route(uid) == Route.FCM) switchSubscription(device, enable = true, force = true)
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        if (!BuildConfig.FCM_ROUTINES_ENABLED) return
        val uid = authenticatedUid() ?: return
        val key = message.messageId ?: return
        withDevice(this, uid) { it.remote(uid, System.currentTimeMillis(), key) }
    }
}
