package io.github.poteto317.dailyroutine.account

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.TextObfuscationMode
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.SecureFlagPolicy
import io.github.poteto317.dailyroutine.ui.Action
import io.github.poteto317.dailyroutine.ui.Actions
import io.github.poteto317.dailyroutine.ui.Caption

internal class AccountDraft(val original: Account?) {
    var email by mutableStateOf(original?.email.orEmpty())
    var name by mutableStateOf(original?.displayName.orEmpty())
    var admin by mutableStateOf(original?.admin == true)
    var pending by mutableStateOf<AccountChange.Create?>(null)
    var problem by mutableStateOf("")
}

@Composable
internal fun AdminEditor(
    form: AccountDraft, uid: String, busy: Boolean, dismiss: () -> Unit, submit: (String) -> Unit,
) {
    val creating = form.original == null
    val self = form.original?.uid == uid
    val pending = form.pending != null
    // 画面や構成を変更した後にパスワードを復元しない。
    val password = remember(form, pending) { TextFieldState() }
    Dialog(
        properties = DialogProperties(
            securePolicy = SecureFlagPolicy.SecureOn, dismissOnClickOutside = false, usePlatformDefaultWidth = false,
        ),
        onDismissRequest = { if (!busy) dismiss() },
    ) {
        Surface(
            modifier = Modifier.widthIn(max = 520.dp).fillMaxWidth().padding(14.dp).imePadding(),
            shape = MaterialTheme.shapes.large,
        ) {
            Column(
                Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    if (creating) "新規アカウント作成" else "アカウントの編集",
                    Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge,
                )
                when {
                    pending -> {
                        Text(form.email)
                        Caption("ログイン情報は登録済みです。プロフィールの保存が必要です。")
                    }
                    creating -> {
                        OutlinedTextField(
                            value = form.email, onValueChange = { form.email = it; form.problem = "" },
                            label = { Text("メールアドレス") }, enabled = !busy,
                            modifier = Modifier.fillMaxWidth(), singleLine = true, shape = MaterialTheme.shapes.small,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                        )
                        OutlinedSecureTextField(
                            state = password, label = { Text("パスワード") }, enabled = !busy,
                            modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.small,
                            textObfuscationMode = TextObfuscationMode.Hidden,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next),
                            supportingText = { Text("6文字以上") },
                        )
                    }
                    else -> Text(form.email.ifBlank { "UID  " + form.original.uid })
                }
                OutlinedTextField(
                    value = form.name, onValueChange = { form.name = it; form.problem = "" },
                    label = { Text("ユーザー名") }, enabled = !busy && !pending, singleLine = true,
                    modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.small,
                )
                if (creating && !pending) Caption("空欄の場合はメールアドレスの @ より前を使います。")
                PermissionSwitch("管理者権限", form.admin, !self && !busy && !pending) { form.admin = it }
                when {
                    self -> Caption("自分自身の権限は変更できません。")
                    form.admin -> Caption("ほかのユーザーの一覧表示、編集、削除、権限変更が可能になります。")
                }
                AccountStatus(form.problem, error = true)
                val label = when {
                    busy -> "保存中…"
                    pending -> "プロフィールを再保存"
                    creating -> "作成"
                    else -> "保存"
                }
                Actions {
                    Action(label, !busy) { submit(password.text.toString()) }
                    TextButton(onClick = dismiss, enabled = !busy) { Text("キャンセル") }
                }
            }
        }
    }
}
