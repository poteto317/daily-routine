package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import kotlinx.coroutines.launch

private fun LocalDate.weekLabel(): String {
    val sunday = plusDays(6)
    return "${label()} 〜 ${sunday.label(short = year == sunday.year)}"
}

@Composable
private fun WeekRange(start: LocalDate) {
    val end = start.plusDays(6)
    val style = MaterialTheme.typography.titleMedium
    FlowRow {
        Text("${start.label()} 〜 ", style = style, fontWeight = FontWeight.Bold)
        Text(end.label(short = start.year == end.year), style = style, fontWeight = FontWeight.Bold)
    }
}

@Composable
internal fun WeeklyLogPage(s: Session, entries: List<LogEntry>) {
    val current = s.today.weekStart()
    var chosen by rememberSaveable { mutableStateOf<LocalDate?>(null) }
    var editor by rememberSaveable { mutableStateOf<EditTarget?>(null) }
    val monday = editor?.day ?: chosen ?: current
    val selected = entries.firstOrNull { it.date == monday }
    val state = rememberLazyListState()
    val scope = rememberCoroutineScope()
    fun show(week: LocalDate) {
        val latest = s.actionNow().toLocalDate().weekStart()
        if (editor != null || week > latest) return
        chosen = week.takeUnless { it == latest }
        scope.launch { state.scrollToItem(0) }
    }
    LogList(state) {
        item {
            Panel {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically) {
                    Secondary("前の週", editor == null && monday.year > 1) { show(monday.minusWeeks(1)) }
                    if (monday == current) Tag("今週")
                    else TextButton(
                        onClick = { show(s.actionNow().toLocalDate().weekStart()) },
                        enabled = editor == null,
                    ) { Text("今週") }
                    Secondary("次の週", editor == null && monday < current) { show(monday.plusWeeks(1)) }
                }
                WeekRange(monday)
                HorizontalDivider()
                fun open() { editor = EditTarget(selected?.ref, monday) }
                if (selected == null) {
                    Caption("この週の業務日誌はまだありません。")
                    Action("業務日誌を書く", editor == null, ::open)
                } else {
                    Text(selected.text("content"))
                    UpdatedAt(selected)
                    EntryActions(s, selected, "${monday.label()}開始の週の業務日誌", ::open)
                }
            }
        }
        item { SectionTitle("これまでの業務日誌", "${entries.size}件") }
        if (entries.isEmpty()) item { Panel { Caption("保存した日誌がここに並びます。") } }
        items(entries) { entry ->
            Panel {
                WeekRange(entry.date)
                Text(entry.text("content"), maxLines = 2, overflow = TextOverflow.Ellipsis)
                Actions {
                    when {
                        entry.date == monday -> Tag("表示中")
                        entry.date > current -> Tag("未来の週")
                        else -> Secondary("開く", editor == null) { show(entry.date) }
                    }
                    DeleteAction(
                        s, "${entry.date.label()}開始の週",
                        "${entry.date.weekLabel()} の業務日誌を削除します。元に戻せません。",
                    ) { deleteLog(entry.ref) }
                }
            }
        }
    }
    editor?.let { target ->
        val original = target.original(entries)?.text("content").orEmpty()
        val (text, setText) = rememberSaveable { mutableStateOf(original) }
        val week = requireNotNull(target.day)
        RecordEditor(
            s, "業務日誌", { editor = null },
            change = { today -> saveWeekly(week, today, text, target.ref) },
            onSaved = { editor = null; show(week) },
            dirty = text != original,
        ) {
            WeekRange(week)
            Field("本文", text, setText, Modifier.heightIn(min = 200.dp), multiline = true)
            Caption("今週の業務内容、成果や課題、来週の予定などを記録できます。")
        }
    }
}
