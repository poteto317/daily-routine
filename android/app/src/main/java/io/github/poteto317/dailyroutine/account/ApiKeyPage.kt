package io.github.poteto317.dailyroutine.account

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.japan
import io.github.poteto317.dailyroutine.ui.*
import java.time.Instant
import java.time.format.DateTimeFormatter

private enum class KeyConfirmation { REISSUE, REVOKE }

@Composable
internal fun ApiKeyPage(
    s: Session,
    load: suspend () -> List<ApiKeyInfo> = s::loadKeys,
    commit: suspend (List<ApiKeyInfo>, ApiKeyInfo?) -> Unit = s::updateKeys,
) {
    val action = rememberAccountAction(s)
    val owner = LocalLifecycleOwner.current
    var keys by remember { mutableStateOf<List<ApiKeyInfo>?>(null) }
    var error by remember { mutableStateOf("") }
    var readOnly by remember { mutableStateOf(false) }
    var confirmation by remember { mutableStateOf<KeyConfirmation?>(null) }
    // 発行した平文は retain、rememberSaveable、Session へ渡さない。
    var issued by remember { mutableStateOf<IssuedKey?>(null) }
    var generation by remember { mutableIntStateOf(0) }

    fun forget() {
        generation++
        issued?.erase()
        issued = null
    }
    DisposableEffect(owner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) forget()
        }
        owner.lifecycle.addObserver(observer)
        onDispose {
            owner.lifecycle.removeObserver(observer)
            forget()
        }
    }

    fun refresh() {
        action.run({
            error = "キーの状態を確認できません。通信状態を確認し、もう一度更新してください。"
            keys = null
        }) {
            error = ""
            val latest = load()
            if (s.isCurrent()) keys = latest
        }
    }
    fun change(revoke: Boolean) {
        val approved = keys ?: return
        val turn = generation
        confirmation = null
        action.run({ failure ->
            keys = null
            error = (failure as? AccountProblem)?.message ?: KEY_UNCONFIRMED
        }) {
            error = ""
            val key = if (revoke) null else IssuedKey.generate(readOnly)
            try {
                val next = key?.info(s.actionNow().atZone(japan).toInstant().toEpochMilli())
                commit(approved, next)
                if (!s.isCurrent()) return@run
                keys = listOfNotNull(next)
                if (turn == generation && owner.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) {
                    issued = key
                } else if (key != null) {
                    error = "画面を離れたためキーを破棄しました。利用するには再発行してください。"
                }
            } finally {
                if (key !== issued) key?.erase()
            }
        }
    }
    LaunchedEffect(s.uid) { refresh() }

    val enabled = keys != null && !action.busy
    val hasKey = !keys.isNullOrEmpty()
    Page {
        Panel("発行状況") {
            KeySummary(keys, s.now.atZone(japan).toInstant().toEpochMilli(), action.busy)
            if (action.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            AccountStatus(error, error = true)
            Secondary("状態を更新", !action.busy) { refresh() }
        }
        Panel("新しいキーの権限") {
            PermissionSwitch("読み取り専用のキーにする", readOnly, enabled) { readOnly = it }
            Caption(
                if (readOnly) "データの取得だけを許可します。"
                else "データの取得、追加、変更、削除を許可します。",
            )
            Caption("有効期間は90日です。現在のキーの権限は、再発行するまで変わりません。")
            if (s.isAnonymous) Text("匿名のままログアウトすると、このキーを失効できません。ログアウト前に失効してください。")
            Actions {
                Action(if (hasKey) "キーを再発行" else "キーを発行", enabled) {
                    if (hasKey) confirmation = KeyConfirmation.REISSUE else change(revoke = false)
                }
                if (hasKey) TextButton(
                    enabled = enabled, onClick = { confirmation = KeyConfirmation.REVOKE },
                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                ) { Text("キーを失効") }
            }
        }
        Panel("API キーの取り扱い") {
            Text("キーを知る人は、あなたの権限で記録にアクセスできます。他の人と共有せず、安全な場所に保管してください。")
            Caption("AI エージェントが家計簿・ジャーナル・Todo・運動記録を扱うためのキーです。書き込みは1キーあたり1分間に60回までです。")
            Caption("API から更新した後は、アプリで同期してクラウドの記録をダウンロードしてください。")
        }
    }
    confirmation?.let { operation ->
        val revoke = operation == KeyConfirmation.REVOKE
        ConfirmChange(
            if (revoke) "キーを失効しますか？" else "キーを再発行しますか？",
            if (revoke) "現在のすべてのキーが無効になり、これらのキーで API を利用できなくなります。"
            else "現在のすべてのキーが無効になります。" +
                (if (readOnly) "読み取り専用" else "読み書き可") + "の新しいキーは一度だけ表示されます。",
            if (revoke) "失効する" else "再発行する", cancel = { confirmation = null },
        ) { change(revoke) }
    }
    issued?.let { key ->
        IssuedKeyDialog(key, s::isCurrent) {
            forget()
            refresh()
        }
    }
}

private val keyTime = DateTimeFormatter.ofPattern("yyyy年M月d日 HH:mm").withZone(japan)

@Composable
private fun KeySummary(keys: List<ApiKeyInfo>?, now: Long, busy: Boolean) {
    val label = when {
        keys == null -> if (busy) "確認中…" else "未確認"
        keys.isEmpty() -> "未発行"
        keys.none { it.active(now) } -> "有効なキーはありません"
        else -> "発行済み"
    }
    Text(
        label, Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleLarge,
        fontWeight = FontWeight.Bold,
    )
    keys.orEmpty().forEach { key ->
        HorizontalDivider()
        Text(
            (if (key.active(now)) "有効" else "失効済み") +
                (if (key.readOnly) " ・ 読み取り専用" else " ・ 読み書き可"),
            fontWeight = FontWeight.SemiBold,
        )
        key.created?.let { Caption("発行　" + keyTime.format(Instant.ofEpochMilli(it))) }
        Caption("期限　" + (key.expires?.let { keyTime.format(Instant.ofEpochMilli(it)) } ?: "確認できません"))
    }
}
