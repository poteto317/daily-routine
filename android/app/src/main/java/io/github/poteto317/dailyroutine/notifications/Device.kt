package io.github.poteto317.dailyroutine.notifications

import android.app.NotificationManager
import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import io.github.poteto317.dailyroutine.timers.inJapan
import java.security.MessageDigest
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONArray

private val logTime = DateTimeFormatter.ofPattern("M/d HH:mm:ss", Locale.JAPAN)
internal val reminderTime: DateTimeFormatter = DateTimeFormatter.ofPattern("M月d日（E）HH:mm", Locale.JAPAN)

internal fun fingerprint(text: String): String =
    MessageDigest.getInstance("SHA-256").digest(text.toByteArray()).joinToString("") { "%02x".format(it) }

/** KTX の edit は commit の成否を返さない。失敗時に通知を二重配信しないため、結果を検査する。 */
@android.annotation.SuppressLint("UseKtx")
private inline fun SharedPreferences.commitChecked(change: SharedPreferences.Editor.() -> Unit) {
    val editor = edit()
    editor.change()
    check(editor.commit())
}

internal data class DeliveryStatus(
    val uid: String, val next: Long?, val logs: List<String>, val route: Route, val busy: Boolean,
)

/** 予約の更新・受信・通知は同じ直列ディスパッチャーで行う。プロフィールの書き込みとは分離する。 */
internal class NotificationDevice(private val context: Context, private val currentUid: () -> String?) {
    private val active = context.getSharedPreferences("active-reminders", Context.MODE_PRIVATE)
    private val owner get() = active.getString("uid", null)
    private fun personal(uid: String): SharedPreferences =
        context.getSharedPreferences("reminders-" + fingerprint(uid), Context.MODE_PRIVATE)

    private fun reservation(): Reservation? = active.getString("reservation", null)?.let {
        runCatching { Reservation.decode(it) }.getOrNull()
    }

    fun status(uid: String, busy: Boolean) = DeliveryStatus(
        uid, if (uid == owner) active.getLong("next", 0).takeIf { it > 0 } else null, logs(uid), route(uid), busy,
    )

    fun route(uid: String): Route {
        val name = personal(uid).getString("route", Route.LOCAL.name)
        return Route.entries.firstOrNull { it.name == name } ?: Route.UNSUBSCRIBING
    }

    fun lastSync(uid: String) = personal(uid).getString("synced", null)

    fun saveRoute(uid: String, route: Route, digest: String? = null) {
        check(currentUid() == uid)
        personal(uid).commitChecked {
            putString("route", route.name)
            putString("synced", digest)
        }
    }

    fun logs(uid: String): List<String> {
        if (uid != currentUid()) return emptyList()
        val raw = personal(uid).getString("logs", null) ?: return emptyList()
        val lines = runCatching { JSONArray(raw) }.getOrNull() ?: return emptyList()
        return List(lines.length()) { lines.optString(it) }
    }

    fun clearLogs(uid: String) {
        if (uid == currentUid()) personal(uid).edit { remove("logs") }
    }

    fun log(uid: String, now: Long, message: String) {
        if (currentUid() != uid) return
        val lines = listOf("${logTime.format(now.inJapan())}  $message") + logs(uid).take(19)
        personal(uid).edit { putString("logs", JSONArray(lines).toString()) }
    }

    fun clear() {
        context.getSystemService(NotificationManager::class.java)?.cancelAll()
        context.setReminder(null)
        active.commitChecked { clear() }
    }

    fun restore(now: Long) {
        val uid = owner ?: return
        val saved = reservation()
        if (uid != currentUid() || saved == null) {
            clear()
            return
        }
        refresh(uid, saved.plan, now, force = true)
    }

    fun refresh(uid: String, plan: AlarmPlan, now: Long, force: Boolean = false) {
        if (uid != currentUid()) return
        if (owner != null && owner != uid) clear()
        val before = reservation()
        val exact = context.canTimeExactly()
        val enabled = context.canPost()
        val changed = exact != active.getBoolean("exact", false)
        val local = if (route(uid).device) plan else plan.copy(rules = emptyList())
        if (!force && !changed && before != null && before.plan == local && before.enabled == enabled &&
            before.checked <= now && (before.next == null || before.next > now)
        ) return

        val batch = reconcile(before, local, now, enabled)
        val next = batch.state.next
        if (uid != currentUid()) return
        if (before == null || force) context.ensureChannels()

        // 先に配信済み情報を確定する。再起動や遅れて届く同一アラームで重複させない。
        active.commitChecked {
            putString("uid", uid)
            putString("reservation", batch.state.encode())
            putLong("next", next ?: 0L)
            putBoolean("exact", exact)
        }
        if (force || changed || before?.next != next) {
            context.setReminder(next)
            if (before?.next != next) {
                log(uid, now, if (next != null) "次の通知を予約　${reminderTime.format(next.inJapan())}" else "予約なし")
            }
        }
        batch.due.forEach { event ->
            val label = if (event.kind == Kind.ROUTINE) "ルーティン" else "ポモドーロ"
            post(uid, now, event, label)
        }
    }

    private fun post(uid: String, now: Long, event: Notice, label: String): Boolean {
        if (uid != currentUid()) return false
        val ok = context.deliver(event)
        log(uid, now, if (ok) "$label　通知済み" else "$label　通知できません。通知設定を確認してください。")
        return ok
    }

    fun postTest(uid: String, now: Long): Boolean {
        if (uid != currentUid()) return false
        context.ensureChannels()
        return post(uid, now, Notice("test", now, Kind.TEST, "通知テスト", "この端末で通知を受け取れます。"), "テスト")
    }

    fun remote(uid: String, now: Long, key: String) {
        if (uid != currentUid() || owner != uid || route(uid) != Route.FCM) return
        context.ensureChannels()
        val event = Notice("remote/$key", now, Kind.ROUTINE, "ルーティンのリマインダー", "登録した予定の時間です。")
        post(uid, now, event, "サーバー配信")
    }
}
