package io.github.poteto317.dailyroutine.settings

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*

@Composable
internal fun BackupPanel(s: Session) {
    var loading by rememberSaveable { mutableStateOf(false) }
    var toExport by rememberSaveable { mutableStateOf(Group.entries.map { it.name }) }
    var toImport by rememberSaveable { mutableStateOf(Group.entries.map { it.name }) }
    var busy by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    val selected = if (loading) toImport else toExport
    fun select(keys: List<String>) { if (loading) toImport = keys else toExport = keys }
    Panel {
        Actions {
            FilterChip(!loading, { loading = false; note = "" }, { Text("書き出し") })
            FilterChip(loading, { loading = true; note = "" }, { Text("取り込み") })
        }
        Caption(if (loading) "選択した項目のうち、ファイルに含まれるデータだけを置き換えます。" else
            "ファイルは暗号化されません。保存先に気を付けてください。")
        Actions {
            Secondary("すべて選択") { select(Group.entries.map { it.name }) }
            Secondary("すべて解除") { select(emptyList()) }
        }
        for (group in Group.entries) {
            val checked = group.name in selected
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(checked, role = Role.Checkbox) {
                    select(if (checked) selected - group.name else selected + group.name)
                },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Checkbox(checked, null)
                Spacer(Modifier.width(12.dp))
                Text(group.label)
            }
        }
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        else if (selected.isEmpty()) Caption("項目を選んでください。")
        else key(loading) {
            val groups = Group.entries.filter { it.name in selected }.toSet()
            val names = groups.joinToString("-") { it.fileKey }
            JsonFiles(
                "daily-routine-$names-${s.today}.json",
                if (loading) null else ({ exportBackup(s.data, groups) }),
                if (!loading) null else ({ text ->
                    busy = true
                    note = ""
                    s.save(
                        { restoreBackup(this, text, groups, s.today) },
                        { busy = false; note = "取り込みました。" },
                        { busy = false; note = "取り込めませんでした。形式と容量を確認してください。記録は変更していません。" },
                    )
                }),
                current = s::isCurrent,
            )
        }
        if (note.isNotBlank()) Text(note)
    }
}

@Composable
internal fun Privacy() {
    Panel("端末とクラウド") {
        Caption("記録はこの端末のアプリ内にアカウント別に保存します。ログイン情報は Google の Firebase で管理し、メールアドレスなどは管理者が確認できます。アップロードした記録も Firebase に保存されます。")
        Caption("不正利用を防ぐため、Google Play Integrity で端末とアプリを確認します。通知は端末で予約します。")
        Caption("アプリを削除すると端末の記録も消えます。大切な記録は同期し、定期的にバックアップしてください。")
    }
    Panel("外部サービスに送る情報") {
        Caption("天気予報では位置情報を小数点以下2桁に丸め、Open-Meteo と OpenStreetMap の Nominatim に送ります。")
        Caption("レシートと運動写真の判定は Anthropic の Claude を利用します。選んだ画像と支出カテゴリ名または種目名を送り、画像は記録に保存しません。送信先には一定期間残る場合があります。")
        Caption("報告・問い合わせは Firebase に保存し、開発者のかんばんに掲載します。整理のため Claude に送る場合があります。")
        Caption("API キーを渡した相手は、許可した範囲でクラウド上の記録を利用できます。")
    }
}
