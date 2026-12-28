package io.github.poteto317.dailyroutine.account

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.PersistableBundle
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.SecureFlagPolicy
import io.github.poteto317.dailyroutine.ui.Action
import io.github.poteto317.dailyroutine.ui.Caption

internal fun copyKey(context: Context, key: IssuedKey) {
    val clip = ClipData.newPlainText("API キー", key.reveal())
    // ClipDescription.EXTRA_IS_SENSITIVE と同じ値を API 26 から使う。
    clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
    requireNotNull(context.getSystemService(ClipboardManager::class.java)).setPrimaryClip(clip)
}

@Composable
internal fun IssuedKeyDialog(key: IssuedKey, current: () -> Boolean, close: () -> Unit) {
    val context = LocalContext.current
    var copied by remember(key) { mutableStateOf<Boolean?>(null) }
    AlertDialog(
        properties = DialogProperties(securePolicy = SecureFlagPolicy.SecureOn, dismissOnClickOutside = false),
        onDismissRequest = close,
        title = { Text("発行されたキー") },
        text = {
            Column(
                Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("表示は今だけです。閉じたり画面を回転したりすると再表示できません。安全な場所に控えてください。")
                Text(if (key.readOnly) "読み取り専用" else "読み書き可", color = MaterialTheme.colorScheme.primary)
                Surface(
                    shape = MaterialTheme.shapes.small, color = MaterialTheme.colorScheme.surfaceContainerHighest,
                    modifier = Modifier.fillMaxWidth().clearAndSetSemantics {
                        password()
                        contentDescription = "発行したキー。コピーボタンで取得できます。"
                    },
                ) {
                    Text(key.reveal(), Modifier.padding(12.dp), fontFamily = FontFamily.Monospace)
                }
                Caption("コピーするとクリップボードに残ります。貼り付けた後は履歴から消してください。")
                when (copied) {
                    true -> AccountStatus("コピーしました。")
                    false -> AccountStatus("コピーできませんでした。安全な場所に書き留めてください。", error = true)
                    null -> Unit
                }
            }
        },
        confirmButton = {
            Action("コピー") {
                if (current()) copied = runCatching { copyKey(context, key) }.isSuccess
            }
        },
        dismissButton = { TextButton(onClick = close) { Text("閉じる") } },
    )
}
