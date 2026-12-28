package io.github.poteto317.dailyroutine.account

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.retain.retain
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*

@Composable
internal fun ReportPage(
    s: Session,
    imagesEnabled: Boolean,
    send: suspend (ReportBody, List<ReportImage>) -> Unit,
) {
    if (s.isAnonymous || !s.isCurrent()) {
        Page { Panel("ログインが必要です") { Text(REPORT_LOGIN) } }
        return
    }
    // 下書きと画像は構成変更の間だけメモリに残し、同期ファイルや保存状態に書き込まない。
    var body by retain { mutableStateOf(ReportBody()) }
    var images by retain { mutableStateOf(emptyList<Attachment>()) }
    var unconfirmedImages by retain { mutableStateOf(false) }
    var confirmRetry by remember { mutableStateOf(false) }
    var selecting by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf("") }
    var sent by remember { mutableStateOf(false) }
    val action = rememberAccountAction(s)
    val focus = LocalFocusManager.current
    fun update(next: ReportBody) {
        body = next
        problem = ""
        sent = false
    }
    fun submit() {
        if (action.busy || selecting || !s.isCurrent()) return
        focus.clearFocus()
        val input = body
        val files = images.map { it.image }
        val issue = reportProblem(input, files, imagesEnabled, s.isAnonymous)
        if (issue != null) {
            problem = issue
            sent = false
            return
        }
        action.run({ error ->
            problem = reportError(error, files.isNotEmpty())
        }) {
            problem = ""
            sent = false
            unconfirmedImages = files.isNotEmpty()
            send(input, files)
            if (s.isCurrent()) {
                update(ReportBody())
                images = emptyList()
                unconfirmedImages = false
                sent = true
            }
        }
    }
    Page {
        Panel("開発者に連絡") {
            Caption("不具合や改善のご提案、ご質問をお送りください。")
            ReportField("タイトル（任意）", body.title, 100, 1, !action.busy) { update(body.copy(title = it)) }
            ReportField("報告・問い合わせの内容", body.description, 2000, 4, !action.busy) {
                update(body.copy(description = it))
            }
            ReportField("再現手順（任意）", body.steps, 2000, 3, !action.busy) {
                update(body.copy(steps = it))
            }
            if (imagesEnabled) {
                ReportPicker(images, !action.busy && !selecting, { selecting = it }) {
                    images = it
                    update(body)
                }
            }
        }
        Panel("送信前の確認") {
            val subject = if (imagesEnabled) "報告内容と添付画像" else "報告内容"
            Text("氏名・パスワード・API キーなどの個人情報や機密情報は含めないでください。")
            Caption("利用者 ID とアプリのバージョン、Android のバージョン、画面名、言語、タイムゾーン、送信日時を Firebase に送ります。")
            Caption(
                subject + "はスクラムかんばんに掲載され、プロジェクトの閲覧者が確認できます。" +
                    "起票時に外部の AI サービス（Anthropic の Claude）に送られ、整形される場合があります。",
            )
            if (imagesEnabled) {
                Caption("画像は位置情報などを含む元のファイルを送信し、30日間保管します。画像リンクは発行から15分間、リンクを知る人が閲覧できます。")
            }
            if (action.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            AccountStatus(problem, error = true)
            if (sent) AccountStatus("報告を送信しました。ご協力ありがとうございます。")
            Button(
                onClick = { if (unconfirmedImages) confirmRetry = true else submit() },
                enabled = !action.busy && !selecting,
                modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
            ) { Text(if (action.busy) "送信中…" else "報告を送信") }
        }
    }
    if (confirmRetry) ConfirmChange(
        "もう一度送信しますか？",
        "前回の画像付き報告が届いている場合、同じ報告が二重に登録されます。",
        "送信する", { confirmRetry = false },
    ) { confirmRetry = false; submit() }
}

@Composable
private fun ReportField(
    label: String, value: String, limit: Int, rows: Int, enabled: Boolean, update: (String) -> Unit,
) {
    val count = value.trim().length
    OutlinedTextField(
        value, onValueChange = update, enabled = enabled, modifier = Modifier.fillMaxWidth(),
        label = { Text(label) }, shape = MaterialTheme.shapes.small,
        minLines = rows, maxLines = if (rows == 1) 1 else 8, singleLine = rows == 1,
        supportingText = { Text("$count / $limit 文字") }, isError = count > limit,
    )
}
