package io.github.poteto317.dailyroutine.logs

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.core.japan
import io.github.poteto317.dailyroutine.ui.*
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.json.JSONObject

private val fullDay = DateTimeFormatter.ofPattern("yyyy年M月d日（E）", Locale.JAPAN)
private val shortDay = DateTimeFormatter.ofPattern("M月d日（E）", Locale.JAPAN)
private val timestamp = DateTimeFormatter.ofPattern("yyyy/M/d HH:mm", Locale.JAPAN).withZone(japan)

internal fun LocalDate.label(short: Boolean = false): String = format(if (short) shortDay else fullDay)

@Composable
internal fun UpdatedAt(entry: LogEntry) {
    val value = entry.text("updatedAt")
    val time = remember(value) { runCatching { timestamp.format(Instant.parse(value)) }.getOrNull() }
    if (time != null) Caption("最終更新　$time")
}

@Composable
internal fun LogList(
    state: LazyListState = rememberLazyListState(),
    content: LazyListScope.() -> Unit,
) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            modifier = Modifier.widthIn(max = 680.dp).fillMaxWidth(),
            state = state,
            contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 12.dp, bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            content = content,
        )
    }
}

@Composable
internal fun SectionTitle(title: String, detail: String = "") {
    Column(Modifier.fillMaxWidth().padding(top = 6.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold)
        if (detail.isNotEmpty()) Caption(detail)
    }
}

@Composable
internal fun Tag(text: String) {
    Surface(
        color = MaterialTheme.colorScheme.secondaryContainer,
        contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
        shape = MaterialTheme.shapes.small,
    ) {
        Text(text, Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
    }
}

@Composable
internal fun Lead(title: String, detail: String, content: @Composable ColumnScope.() -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = MaterialTheme.colorScheme.primaryContainer,
        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
        shape = MaterialTheme.shapes.large,
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(detail, style = MaterialTheme.typography.labelLarge)
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold)
            content()
        }
    }
}

@Composable
internal fun ChoiceRow(options: Map<String, String>, selected: String, onChoose: (String) -> Unit) {
    Actions {
        for ((value, title) in options) {
            FilterChip(
                selected = selected == value,
                onClick = { if (value != selected) onChoose(value) },
                label = { Text(title, fontWeight = FontWeight.SemiBold) },
                modifier = Modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp),
            )
        }
    }
}

@Composable
internal fun EntryActions(s: Session, entry: LogEntry, description: String, onEdit: () -> Unit) {
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.End,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TextButton(onClick = onEdit, modifier = Modifier.semantics { stateDescription = description }) {
            Text("編集")
        }
        val ref = entry.ref
        DeleteAction(s, description, "${description}を削除します。元に戻せません。") { deleteLog(ref) }
    }
}

private data class Removal(val description: String, val change: JSONObject.() -> Unit)

@Composable
internal fun DeleteAction(
    s: Session,
    target: String,
    description: String,
    change: JSONObject.() -> Unit,
) {
    var deletion by remember { mutableStateOf<Removal?>(null) }
    var saving by remember { mutableStateOf(false) }
    TextButton(
        onClick = { deletion = Removal(description, change) },
        enabled = !saving,
        modifier = Modifier.semantics { stateDescription = target },
    ) { Text("削除", color = MaterialTheme.colorScheme.error) }
    deletion?.let { request ->
        Confirm("削除しますか？", request.description, { deletion = null }) {
            if (saving) return@Confirm
            deletion = null
            saving = true
            s.save(request.change, { saving = false }, {
                saving = false
                s.message(it)
            })
        }
    }
}

@Composable
internal fun FormError(message: String) {
    if (message.isNotBlank()) {
        Text(
            message,
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.error,
        )
    }
}
