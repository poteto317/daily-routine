package io.github.poteto317.dailyroutine.account

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.retain.retain
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.auth.FirebaseAuthException
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.japan
import io.github.poteto317.dailyroutine.ui.*
import java.time.Instant
import java.time.format.DateTimeFormatter

@Composable
internal fun AdminPage(
    s: Session,
    load: suspend () -> List<Account> = s::loadAccounts,
    register: suspend (Registration, (AccountChange.Create) -> Unit) -> Unit = s::registerAccount,
    commit: suspend (AccountChange) -> Unit = s::saveAccount,
) {
    if (!s.isAdmin || !s.isCurrent()) {
        Page { Panel("アクセス権限がありません") { Text("アカウント管理は管理者のみ利用できます。") } }
        return
    }
    val action = rememberAccountAction(s)
    var list by remember { mutableStateOf<List<Account>?>(null) }
    var refresh by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf("") }
    var draft by retain { mutableStateOf<AccountDraft?>(null) }
    var removing by remember { mutableStateOf<Account?>(null) }
    LaunchedEffect(s.uid, refresh) {
        action.run({ error = (it as? AccountProblem)?.message ?: "一覧を取得できません。通信状態を確認して更新してください。" }) {
            error = ""
            val next = load()
            if (s.isCurrent()) list = next
        }
    }

    AccountList(
        list, s.uid, action.busy, error,
        reload = { refresh++ },
        edit = { draft = AccountDraft(it) },
        remove = { removing = it },
    )
    draft?.let { form ->
        AdminEditor(form, s.uid, action.busy, dismiss = { draft = null }) { password ->
            action.run({ e -> form.problem = accountError(e, form.pending != null) }) {
                form.problem = ""
                val target = form.original
                val pending = form.pending
                when {
                    pending != null -> commit(pending)
                    target != null -> commit(AccountChange.Edit(target, form.name.trim(), form.admin))
                    else -> {
                        val values = Registration(form.email.trim(), password, form.name.trim(), form.admin)
                        values.problem()?.let { throw AccountProblem(it) }
                        register(values) { if (s.isCurrent()) form.pending = it }
                    }
                }
                if (s.isCurrent()) {
                    draft = null
                    refresh++
                }
            }
        }
    }
    removing?.let { target ->
        ConfirmChange(
            "プロフィールを削除しますか？",
            target.displayName + "\n" + target.email + "\nUID  " + target.uid +
                "\n\nプロフィールと管理者権限を削除します。取り消せません。ログイン情報と日々の記録は残ります。",
            "削除する", cancel = { removing = null },
        ) {
            removing = null
            if (s.uid != target.uid) action.run({ e ->
                error = accountError(e, false)
                s.message(error)
            }) {
                commit(AccountChange.Delete(target))
                if (s.isCurrent()) refresh++
            }
        }
    }
}

private fun accountError(error: Exception, registered: Boolean): String = when {
    error is AccountProblem -> error.message.orEmpty()
    registered -> "ログイン情報は登録済みです。通信状態を確認してプロフィールを再保存してください。"
    error is FirebaseAuthException -> when (error.errorCode) {
        "ERROR_EMAIL_ALREADY_IN_USE" -> "このメールアドレスは既に使用されています。"
        "ERROR_INVALID_EMAIL" -> "メールアドレスの形式を確認してください。"
        "ERROR_WEAK_PASSWORD" -> "パスワードは6文字以上で、推測されにくいものにしてください。"
        "ERROR_TOO_MANY_REQUESTS" -> "時間をおいてからもう一度お試しください。"
        else -> "アカウントを作成できませんでした。入力内容と通信状態を確認してください。"
    }
    else -> "変更を確認できません。通信状態と一覧を確認してから再度お試しください。"
}

@Composable
private fun AccountList(
    list: List<Account>?, uid: String, busy: Boolean, error: String,
    reload: () -> Unit, edit: (Account?) -> Unit, remove: (Account) -> Unit,
) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            modifier = Modifier.widthIn(max = 680.dp).fillMaxWidth(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Panel("登録済みアカウント" + (list?.let { "（" + it.size + "件）" } ?: "")) {
                    Actions {
                        Action("新規作成", !busy && list != null) { edit(null) }
                        Secondary(if (busy) "処理中…" else "一覧を更新", !busy, reload)
                    }
                    if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                    AccountStatus(error, error = true)
                    if (list?.isEmpty() == true) Caption("登録済みのアカウントはありません。")
                    Caption("自分のプロフィールは名前だけ変更できます。削除してもログイン情報と日々の記録は残ります。")
                }
            }
            items(list.orEmpty(), key = { it.uid }) { user ->
                AccountRow(user, user.uid == uid, busy, edit, remove)
            }
        }
    }
}

private val date = DateTimeFormatter.ofPattern("yyyy年M月d日").withZone(japan)

@Composable
private fun AccountRow(
    user: Account, self: Boolean, busy: Boolean,
    edit: (Account) -> Unit, remove: (Account) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Panel {
        Text(
            if (user.admin) "管理者" else "一般",
            color = if (user.admin) colors.primary else colors.secondary,
            style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold,
        )
        Text(
            user.displayName.ifBlank { "名前未設定" } + if (self) "（自分）" else "",
            fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium,
        )
        Text(user.email.ifBlank { "メールなし・UID  " + user.uid })
        val created = remember(user.created) {
            runCatching { date.format(Instant.parse(user.created)) }.getOrNull() ?: "不明"
        }
        Caption(user.type + "　・　登録日 " + created)
        Actions {
            Secondary("編集", !busy) { edit(user) }
            TextButton(
                onClick = { remove(user) }, enabled = !busy && !self,
                colors = ButtonDefaults.textButtonColors(contentColor = colors.error),
            ) { Text("削除") }
        }
    }
}
