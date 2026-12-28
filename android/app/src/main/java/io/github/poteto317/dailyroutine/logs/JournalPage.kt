package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.launch

@Composable
internal fun JournalPage(s: Session, entries: List<LogEntry>) {
    val today = s.today
    val start = today.weekStart()
    val (recent, older) = remember(entries, start) { entries.partition { it.date >= start } }
    val dates = remember(older) { older.map { it.date }.toSet() }
    val latest = recent.firstOrNull { it.date == today }
    var editor by rememberSaveable { mutableStateOf<EditTarget?>(null) }
    var chosenMonth by rememberSaveable { mutableStateOf<YearMonth?>(null) }
    var selected by rememberSaveable { mutableStateOf<LocalDate?>(null) }
    val month = chosenMonth ?: YearMonth.from(today)
    val state = rememberLazyListState()
    val scope = rememberCoroutineScope()
    LaunchedEffect(dates, selected) {
        if (selected !in dates) selected = null
    }
    fun edit(entry: LogEntry) { editor = EditTarget(entry.ref) }
    LogList(state) {
        item {
            Lead(latest?.text("title") ?: "今日の記録", today.label()) {
                if (latest == null) {
                    Text("心に残ったことを書き留めましょう。")
                } else if (latest.text("content").isNotBlank()) {
                    Text(latest.text("content"), maxLines = 3, overflow = TextOverflow.Ellipsis)
                }
                Actions {
                    Action("日記を書く") { editor = EditTarget() }
                    if (latest != null) Secondary("今日の記録を編集") { edit(latest) }
                }
            }
        }
        item {
            SectionTitle("今週の記録", "${start.label(true)} 〜 ${start.plusDays(6).label(true)}　·　${recent.size}件")
        }
        if (recent.isEmpty()) item { Panel { Caption("今週の記録はありません。") } }
        items(recent) { entry -> JournalEntryCard(s, entry) { edit(entry) } }
        item {
            SectionTitle("過去の記録", "印のある日を選ぶと、その日の日記を読めます。")
        }
        item {
            JournalCalendar(
                month = month,
                current = YearMonth.from(today),
                marked = dates,
                selected = selected,
                onMonth = {
                    chosenMonth = it.takeUnless { value -> value == YearMonth.from(today) }
                    selected = null
                },
                onSelect = { selected = it },
            )
        }
        items(older.filter { it.date == selected }) { entry -> JournalEntryCard(s, entry) { edit(entry) } }
    }
    editor?.let { target ->
        JournalEditor(s, target, target.original(entries), onClose = { editor = null }) { date ->
            editor = null
            if (date < s.actionNow().toLocalDate().weekStart()) {
                chosenMonth = YearMonth.from(date)
                selected = date
                scope.launch { state.scrollToItem(recent.size + if (recent.isEmpty()) 3 else 2) }
            } else {
                scope.launch { state.scrollToItem(0) }
            }
        }
    }
}

@Composable
private fun JournalEntryCard(s: Session, entry: LogEntry, edit: () -> Unit) {
    Panel {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Caption(entry.date.label())
            if (entry.date == s.today) Tag("今日")
        }
        Text(entry.text("title").ifBlank { "無題" }, style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.SemiBold)
        if (entry.text("content").isNotBlank()) Text(entry.text("content"))
        UpdatedAt(entry)
        EntryActions(s, entry, "${entry.date.label()}の「${entry.text("title").take(40)}」", edit)
    }
}

@Composable
private fun JournalEditor(
    s: Session,
    target: EditTarget,
    original: LogEntry?,
    onClose: () -> Unit,
    onSaved: (LocalDate) -> Unit,
) {
    val previousTitle = original?.text("title").orEmpty()
    val previousText = original?.text("content").orEmpty()
    val (title, setTitle) = rememberSaveable { mutableStateOf(previousTitle) }
    val (text, setText) = rememberSaveable { mutableStateOf(previousText) }
    var locked by rememberSaveable { mutableStateOf(target.day) }
    val date = locked ?: s.today
    fun lockDay() {
        if (locked == null) locked = s.actionNow().toLocalDate()
    }
    RecordEditor(
        s,
        if (target.ref == null) "日記を書く" else "日記を編集",
        onClose,
        change = { today -> saveJournal(date, today, title, text, target.ref) },
        onSaved = { onSaved(date) },
        dirty = title != previousTitle || text != previousText || (target.day != null && target.day != date),
    ) {
        DateBar(date) { locked = it }
        Field("タイトル", title, { lockDay(); setTitle(it) })
        Field("本文", text, { lockDay(); setText(it) }, Modifier.heightIn(min = 164.dp), multiline = true)
        Caption("タイトルか本文のどちらかを入力してください。")
    }
}
