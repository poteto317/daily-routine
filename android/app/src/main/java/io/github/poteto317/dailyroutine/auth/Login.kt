package io.github.poteto317.dailyroutine.auth

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.TextObfuscationMode
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.R
import io.github.poteto317.dailyroutine.ui.*

@Composable
fun LoginScreen(
    available: Boolean,
    busy: Boolean,
    problem: String?,
    onLogin: (Credentials) -> Unit,
    onAnonymous: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf("") }
    val password = remember { TextFieldState() }
    var register by rememberSaveable { mutableStateOf(false) }
    var validation by remember { mutableStateOf<String?>(null) }
    var visible by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    val enabled = available && !busy
    fun submit() {
        if (!enabled) return
        val values = Credentials(email.trim(), password.text.toString(), register)
        validation = values.problem()
        if (validation == null) {
            focus.clearFocus()
            onLogin(values)
        }
    }
    val colors = MaterialTheme.colorScheme
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(colors.primaryContainer, colors.background)))
        .safeDrawingPadding().imePadding()) {
        Page {
            Column(
                Modifier.fillMaxWidth().padding(top = 28.dp, bottom = 10.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Image(painterResource(R.drawable.launcher_foreground), null, Modifier.size(76.dp).clip(MaterialTheme.shapes.large))
                Text("デイリールーティン", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Caption("今日の予定と、日々の記録をひとつに。")
            }
            Panel(if (register) "新規登録" else "アカウントでログイン") {
                OutlinedTextField(
                    value = email, onValueChange = { email = it; validation = null },
                    label = { Text("メールアドレス") }, enabled = enabled, singleLine = true,
                    modifier = Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.small,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                )
                OutlinedSecureTextField(
                    state = password, modifier = Modifier.fillMaxWidth(), enabled = enabled,
                    shape = MaterialTheme.shapes.small, label = { Text("パスワード") },
                    textObfuscationMode = if (visible) TextObfuscationMode.Visible else TextObfuscationMode.Hidden,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                    onKeyboardAction = { submit() },
                    trailingIcon = {
                        TextButton(onClick = { visible = !visible }, enabled = enabled) { Text(if (visible) "隠す" else "表示") }
                    },
                )
                val issue = if (!available) "Firebase の設定が必要です。設定済みの APK をインストールしてください。"
                    else validation ?: problem
                if (issue != null) Text(
                    issue, Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = colors.error, style = MaterialTheme.typography.bodyMedium,
                )
                Button(onClick = ::submit, enabled = enabled, modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp)) {
                    Text(if (busy) "処理中…" else if (register) "アカウント作成" else "ログイン")
                }
                TextButton(
                    onClick = { register = !register; validation = null; visible = false },
                    enabled = enabled, modifier = Modifier.fillMaxWidth(),
                ) { Text(if (register) "ログインに戻る" else "新規アカウントを作成") }
                HorizontalDivider()
                OutlinedButton(onClick = onAnonymous, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
                    Text("匿名でログイン")
                }
                Caption("匿名の記録は別の端末と共有できません。ログアウトすると、同じ匿名アカウントには戻れません。")
            }
            Caption("Web 版の記録を使うには、同じメールアドレスでログインしてください。")
        }
    }
}
