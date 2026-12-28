package io.github.poteto317.dailyroutine.matrix

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.input.key.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

@Composable
fun MatrixScreen(s: Session) {
    if (!s.isAdmin) {
        Page {
            Panel("アクセス権限がありません") {
                Caption("テストマトリクスは管理者のみ閲覧できます。")
                Secondary("戻る", onClick = s::back)
            }
        }
        return
    }
    val assets = LocalContext.current.assets
    var attempt by remember { mutableIntStateOf(0) }
    val source by produceState<Result<JSONObject>?>(null, assets, attempt) {
        value = null
        value = withContext(Dispatchers.IO) {
            runCatching { assets.open("matrix.json").bufferedReader().use { JSONObject(it.readText()) } }
        }
    }
    val matrix = remember(source, s.local) { source?.mapCatching { Matrix(it, s.local) }?.getOrNull() }
    when {
        source == null -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        matrix == null -> Page {
            Panel("テスト項目を読み込めませんでした") {
                Secondary("再読み込み") { attempt++ }
            }
        }
        else -> key(s.uid) { MatrixList(s, matrix) }
    }
}

@Composable
private fun MatrixList(s: Session, matrix: Matrix) {
    var query by rememberSaveable { mutableStateOf("") }
    var status by rememberSaveable { mutableStateOf<Status?>(null) }
    var collapsed by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var selected by rememberSaveable { mutableStateOf<String?>(null) }
    var resetting by rememberSaveable { mutableStateOf(false) }
    val visible = remember(matrix, query, status) {
        matrix.categories.mapNotNull { category ->
            val rows = category.matching(query, status)
            if (rows.isEmpty()) null else category to rows
        }
    }
    val focus = LocalFocusManager.current
    val scope = rememberCoroutineScope()
    val list = rememberLazyListState()
    val showTop by remember { derivedStateOf { list.firstVisibleItemIndex > 1 } }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            modifier = Modifier.widthIn(max = 680.dp).fillMaxWidth(),
            state = list,
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 92.dp),
        ) {
            item("summary") {
                Panel {
                    MatrixSummary(matrix.stats, "項目")
                    Caption("詳細で PC・SP をタップすると、未確認 → OK → NG → 対象外の順に切り替わります。")
                }
            }
            item("controls") {
                Spacer(Modifier.height(12.dp))
                Field("機能・シナリオ・メモを検索", query, { query = it })
                Row(
                    Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    for (choice in listOf(null, Status.UNCHECKED, Status.NG, Status.OK, Status.NA)) {
                        FilterChip(
                            selected = choice == status,
                            onClick = { focus.clearFocus(); status = choice },
                            label = { Text(choice?.label ?: "すべて") },
                        )
                    }
                }
                Actions {
                    val allClosed = collapsed.size == matrix.categories.size
                    Secondary(if (allClosed) "すべて展開" else "すべて折りたたむ") {
                        focus.clearFocus()
                        collapsed = if (allClosed) emptyList() else matrix.categories.map { it.id }
                    }
                    TextButton(onClick = { focus.clearFocus(); resetting = true }) {
                        Text("結果をリセット", color = MaterialTheme.colorScheme.error)
                    }
                }
                if (query.isNotEmpty() || status != null) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("該当 ${visible.sumOf { it.second.size }} 項目", Modifier.weight(1f))
                        TextButton(onClick = {
                            focus.clearFocus()
                            query = ""
                            status = null
                        }) { Text("絞り込みを解除") }
                    }
                }
                if (visible.isEmpty()) Caption("条件に合うテスト項目がありません。")
            }
            for ((category, rows) in visible) {
                val closed = category.id in collapsed
                item("category/${category.id}") {
                    CategoryHeader(category, closed) {
                        focus.clearFocus()
                        collapsed = if (category.id in collapsed) collapsed - category.id else collapsed + category.id
                    }
                }
                if (!closed) {
                    itemsIndexed(rows, key = { _, row -> "item/${row.id}" }) { index, row ->
                        val last = index == rows.lastIndex
                        val shape = if (last) RoundedCornerShape(bottomStart = 16.dp, bottomEnd = 16.dp) else RectangleShape
                        Surface(shape = shape, color = MaterialTheme.colorScheme.surface) {
                            MatrixEntry(s, row, onOpen = if (row.details.isEmpty()) null else {
                                { focus.clearFocus(); selected = row.id }
                            })
                        }
                        if (!last) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    }
                }
            }
        }
        if (showTop) {
            FloatingActionButton(
                modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
                onClick = { scope.launch { list.scrollToItem(0) } },
            ) { Text("先頭") }
        }
    }
    if (resetting) {
        Confirm(
            "テスト結果をリセット",
            "絞り込みに関係なく、全項目と詳細ケースの判定・メモを初期状態に戻します。元には戻せません。",
            onDismiss = { resetting = false },
            onConfirm = {
                s.editLocal { resetMatrix(this) }
                resetting = false
            },
        )
    }
    matrix.items.firstOrNull { it.id == selected }?.let { item ->
        CaseDialog(s, item, query) { selected = null }
    }
}

@Composable
private fun CategoryHeader(category: MatrixCategory, closed: Boolean, onClick: () -> Unit) {
    val theme = MaterialTheme.colorScheme
    val stats = category.stats
    Surface(
        modifier = Modifier.fillMaxWidth().padding(top = 14.dp),
        color = theme.primaryContainer,
        contentColor = theme.onPrimaryContainer,
        shape = if (closed) MaterialTheme.shapes.medium else RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp),
    ) {
        Row(
            Modifier.clickable(onClick = onClick, role = Role.Button)
                .semantics { heading(); stateDescription = if (closed) "折りたたみ" else "展開中" }
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(category.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Row(
                    Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    category.badge?.let { Text(it, color = theme.primary, style = MaterialTheme.typography.labelMedium) }
                    Text("OK ${stats.ok} / ${stats.total}", style = MaterialTheme.typography.labelMedium)
                    if (stats.ng > 0) {
                        Text("NG ${stats.ng}", color = theme.error, style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
            Text(if (closed) "＋" else "−", color = theme.primary, style = MaterialTheme.typography.titleLarge)
        }
    }
}

@Composable
private fun CaseDialog(s: Session, item: MatrixRow, query: String, onClose: () -> Unit) {
    // 先頭は集計欄。ケースの文面だけに一致したときは該当行を最初に表示する。
    val list = rememberLazyListState(initialFirstVisibleItemIndex = item.matchingCaseIndex(query) + 1)
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.widthIn(max = 680.dp).fillMaxWidth().fillMaxHeight(0.94f)
                .padding(horizontal = 8.dp)
                .onPreviewKeyEvent {
                    if (it.key != Key.Escape || it.type != KeyEventType.KeyUp) return@onPreviewKeyEvent false
                    onClose()
                    true
                },
            shape = MaterialTheme.shapes.large,
        ) {
            Column {
                Row(
                    Modifier.fillMaxWidth().padding(start = 14.dp, end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        "${item.id}  詳細テストケース",
                        Modifier.weight(1f).semantics { heading() },
                        style = MaterialTheme.typography.titleSmall,
                    )
                    TextButton(onClick = onClose) { Text("閉じる") }
                }
                HorizontalDivider()
                LazyColumn(state = list, contentPadding = PaddingValues(bottom = 16.dp)) {
                    item {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(item.label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            MatrixSummary(MatrixStats(item.details), "ケース")
                        }
                    }
                    items(item.details, key = { it.id }) { detail ->
                        HorizontalDivider()
                        MatrixEntry(s, detail)
                    }
                }
            }
        }
    }
}
