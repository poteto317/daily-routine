package io.github.poteto317.dailyroutine.sync

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.poteto317.dailyroutine.core.Direction
import io.github.poteto317.dailyroutine.core.Profile
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.japan
import io.github.poteto317.dailyroutine.ui.*
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.Locale

internal data class SyncBinding(val engine: SyncCoordinator, val profile: Profile)
internal val LocalSync = compositionLocalOf<SyncBinding?> { null }
private val stamp = DateTimeFormatter.ofPattern("yyyy/M/d HH:mm:ss", Locale.JAPAN).withZone(japan)
private fun whenText(millis: Long?) = if (millis != null && millis > 0) stamp.format(Instant.ofEpochMilli(millis)) else "なし"

internal fun SyncState.changedSince(profile: Profile) = checked &&
    (profile.syncedVersion != remote || remoteTag != null && remoteTag != profile.remoteTag)

internal val Profile.syncedVersion: RemoteVersion?
    get() = if (remoteTime != null && remoteDevice != null) RemoteVersion(remoteTime, remoteDevice) else null

@Composable
fun SyncScreen(s: Session) {
    val binding = LocalSync.current
    if (binding == null) {
        Page { Panel("同期") { Caption("ログイン後に利用できます。") } }
        return
    }
    val (engine, profile) = binding
    val state by engine.state.collectAsStateWithLifecycle()
    val changed = state.changedSince(profile)
    LaunchedEffect(engine, state.listed, state.busy, state.issue) {
        if (!state.listed && !state.busy && state.issue == null) engine.list()
    }
    Page {
        Panel("端末とクラウド") {
            Text(
                when {
                    state.busy -> "通信中…"
                    changed && profile.dirty -> "両方に変更があります"
                    profile.dirty -> "この端末に未送信の変更があります"
                    changed -> "クラウドに変更があります"
                    !state.checked -> "クラウドを確認中"
                    state.remote == null -> "クラウドに記録はありません"
                    else -> "同期済みです"
                },
                color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold,
            )
            if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            Caption("この端末　" + whenText(profile.editedAt))
            Caption("クラウド　" + if (state.checked) whenText(state.remote?.lastModified) else "未確認")
            Caption("最終同期　" + whenText(profile.syncedAt))
            state.issue?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            Actions {
                Action("最新に同期", !state.busy) { engine.request(Mode.SMART) }
                Secondary("アップロード", !state.busy) { engine.request(Mode.UPLOAD) }
                Secondary("ダウンロード", !state.busy) { engine.request(Mode.DOWNLOAD) }
            }
            if (s.isAnonymous) Caption("匿名アカウントの記録は他の端末と共有できません。")
        }
        Panel("同期履歴") {
            Caption("新しい順に5件まで表示します。復元すると、この端末の記録が置き換わります。")
            Secondary("一覧を更新", !state.busy) { engine.list() }
            if (state.listed && state.history.isEmpty()) Caption("アップロードした履歴はありません。")
            for ((index, entry) in state.history.withIndex()) {
                HorizontalDivider()
                Text(whenText(entry.uploadedAt), fontWeight = FontWeight.SemiBold)
                val device = if (entry.deviceId == profile.device) "この端末" else "別の端末"
                Caption(if (index == 0) "最新  ·  $device" else device)
                Actions {
                    Secondary("復元", !state.busy) { engine.askHistory(entry, false) }
                    TextButton(onClick = { engine.askHistory(entry, true) }, enabled = !state.busy) {
                        Text("削除", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
    if (state.pending != null) SyncConfirmation(binding, state)
}

@Composable
private fun SyncConfirmation(binding: SyncBinding, state: SyncState) {
    val (engine, profile) = binding
    when (val pending = state.pending) {
        null -> Unit
        is HistoryAction -> {
            val explanation = when {
                pending.deletion == null -> "この端末の記録を置き換えます。端末の未送信の編集は失われます。"
                !pending.deletion.latest -> "クラウドの履歴を削除します。元には戻せません。"
                pending.deletion.successor != null -> "最新の履歴を削除し、次の履歴をクラウドの最新データにします。"
                else -> "最後の履歴とクラウドの最新データを削除します。端末の記録は残ります。"
            }
            Confirm(
                if (pending.deletion != null) "この履歴を削除しますか？" else "この履歴を復元しますか？",
                whenText(pending.entry.uploadedAt) + "\n" + explanation, engine::cancel,
            ) { engine.confirm() }
        }
        is Transfer -> AlertDialog(
            onDismissRequest = engine::cancel,
            title = {
                Text(when {
                    pending.large -> "データが上限の約75%以上です"
                    pending.bothEdited -> "変更を確認してください"
                    pending.direction == Direction.DOWNLOAD -> "ダウンロードしますか？"
                    else -> "アップロードしますか？"
                })
            },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Caption("この端末　" + whenText(profile.editedAt))
                    Caption("クラウド　" + whenText(pending.revision?.version?.lastModified))
                    if (pending.large) Text("容量によってはアップロードが失敗する場合があります。")
                    if (pending.direction != Direction.DOWNLOAD) Text("アップロードでクラウドの記録を置き換えます。")
                    if (pending.direction != Direction.UPLOAD && pending.revision != null) Text("ダウンロードでこの端末の記録を置き換えます。")
                    if (pending.bothEdited) Text("どちらを残すか迷ったら、キャンセルして先に記録を書き出してください。")
                }
            },
            dismissButton = { TextButton(onClick = engine::cancel) { Text("キャンセル") } },
            confirmButton = {
                Column {
                    if (pending.direction != Direction.DOWNLOAD) Action("アップロード") { engine.confirm(Direction.UPLOAD) }
                    if (pending.direction != Direction.UPLOAD && pending.revision != null) Action("ダウンロード") { engine.confirm(Direction.DOWNLOAD) }
                }
            },
        )
    }
}
