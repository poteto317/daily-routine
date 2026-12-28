package io.github.poteto317.dailyroutine.notifications

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.poteto317.dailyroutine.BuildConfig
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.timers.*
import io.github.poteto317.dailyroutine.ui.*

private data class Permissions(
    val allowed: Boolean, val exact: Boolean, val routine: Boolean, val timer: Boolean, val silent: Boolean,
)

private fun Context.permissions() = Permissions(
    canPost(), canTimeExactly(), channelEnabled(ROUTINE_CHANNEL), channelEnabled(TIMER_CHANNEL),
    channelEnabled(SILENT_CHANNEL),
)

private fun Context.openSettings(s: Session, exact: Boolean = false) {
    val page = Uri.fromParts("package", packageName, null)
    val intent = if (exact && Build.VERSION.SDK_INT >= 31) {
        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, page)
    } else Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
    runCatching { startActivity(intent) }.recoverCatching {
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, page))
    }.onFailure { s.message("端末の設定からデイリールーティンを選んでください。") }
}

@Composable
internal fun NotificationSwitch(s: Session, key: String, label: String, enabled: Boolean = true) {
    val checked = s.local.optBoolean(key, true)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp)
            .toggleable(checked, enabled, Role.Switch) { value -> s.editLocal { put(key, value) } },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(label, Modifier.weight(1f), fontWeight = FontWeight.Medium)
        Switch(checked, onCheckedChange = null, enabled = enabled)
    }
}

@Composable
fun NotificationsScreen(s: Session) {
    val context = LocalContext.current
    var access by remember { mutableStateOf(context.permissions()) }
    val report by deliveryStatus.collectAsStateWithLifecycle()
    val status = report?.takeIf { it.uid == s.uid }
    fun refresh() {
        access = context.permissions()
        refreshPermission(context, s)
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        refresh()
        if (!granted) s.message("通知はオフです。端末の通知設定から変更できます。")
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { refresh() }
    Page {
        AccessPanel(s, access, status?.next) {
            if (Build.VERSION.SDK_INT >= 33) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
            else context.openSettings(s)
        }
        Panel("この端末で受け取る通知") {
            val route = status?.route ?: Route.LOCAL
            NotificationSwitch(s, ROUTINE_ALERTS, "ルーティンの通知", route.device)
            Caption("各予定の開始から設定した分だけ後に通知します。0 分・未設定の予定は対象外です。")
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            NotificationSwitch(s, TIMER_ALERTS, "ポモドーロの通知")
            NotificationSwitch(s, TIMER_SOUND, "終了音")
            val timerChannel = if (s.local.optBoolean(TIMER_SOUND, true)) access.timer else access.silent
            if (access.allowed && (!access.routine || !timerChannel)) {
                Text("端末側で一部の通知がオフになっています。", color = MaterialTheme.colorScheme.error)
            }
            Secondary("端末の通知設定") { context.openSettings(s) }
        }
        if (BuildConfig.FCM_ROUTINES_ENABLED) RoutePanel(s, status, access.allowed)
        Panel("通知ログ") {
            val logs = status?.logs.orEmpty()
            if (logs.isEmpty()) Caption("通知テストや予約の結果を新しい順に20件まで表示します。")
            else {
                Secondary("ログをクリア") { clearNotificationLog(context, s) }
                for (line in logs) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Caption(line)
                }
            }
        }
    }
}

@Composable
private fun AccessPanel(s: Session, access: Permissions, next: Long?, request: () -> Unit) {
    val context = LocalContext.current
    val colors = MaterialTheme.colorScheme
    val accent = if (access.allowed) colors.secondary else colors.tertiary
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            Box(Modifier.size(10.dp).background(accent, CircleShape))
            Text(
                if (access.allowed) "通知を許可済み" else "通知はオフです",
                style = MaterialTheme.typography.titleLarge, color = accent, fontWeight = FontWeight.Bold,
            )
        }
        Caption(when {
            !access.allowed -> "アプリを閉じても、予定やタイマーの終了を通知で受け取れます。"
            next != null -> "次の端末通知　${reminderTime.format(next.inJapan())}"
            else -> "現在、端末に予約された通知はありません。"
        })
        Actions {
            if (!access.allowed) Action("通知を許可", onClick = request)
            Secondary("通知テスト", access.allowed && access.routine) { testNotification(context, s) }
        }
        if (access.allowed && !access.exact) {
            HorizontalDivider(color = colors.outlineVariant)
            Caption("今の設定では通知が遅れることがあります。時刻に合わせるには「アラームとリマインダー」を許可してください。")
            Secondary("アラームの設定") { context.openSettings(s, exact = true) }
        }
    }
}

@Composable
private fun RoutePanel(s: Session, status: DeliveryStatus?, allowed: Boolean) {
    val context = LocalContext.current
    var confirm by remember { mutableStateOf<Boolean?>(null) }
    val route = status?.route ?: Route.LOCAL
    val ready = status != null && !status.busy
    Panel("ルーティンの配信方法") {
        Caption(when {
            status?.busy == true -> "設定を確認中です。"
            route == Route.LOCAL -> "この端末で予約しています。"
            route == Route.FCM -> "Firebase から配信しています。"
            else -> "切替結果を確認できません。二重通知を防ぐため、端末予約を保留しています。配信方法をもう一度選んでください。"
        })
        if (route != Route.FCM) Secondary(
            "サーバーで配信", ready && allowed && s.local.optBoolean(ROUTINE_ALERTS, true),
        ) { confirm = true }
        if (!route.device) Secondary("端末で予約", ready) { confirm = false }
    }
    confirm?.let { enable ->
        Confirm(
            if (enable) "サーバー配信に切り替えますか？" else "端末での予約に戻しますか？",
            if (enable) "予定の識別子・曜日・開始時刻・通知までの分数と端末の通知用トークンを Firebase に送ります。予定名とメモは送らず、通知には「登録した予定」と表示します。"
            else "Firebase に通知用トークンと空の予定一覧を送り、配信の停止が確認できたら端末予約を再開します。",
            { confirm = null },
        ) {
            confirm = null
            requestRoute(context, s, enable)
        }
    }
}
