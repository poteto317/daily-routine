package io.github.poteto317.dailyroutine.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import kotlinx.coroutines.isActive

/** ドラッグ中だけ表示を仮に並べ替え、指を離した時に開始時点のリストで一度だけ保存する。 */
private class DragState(val list: LazyListState) {
    var key by mutableStateOf<String?>(null)
    var from by mutableIntStateOf(-1)
    var to by mutableIntStateOf(-1)
    var center by mutableFloatStateOf(0f)
    var range: IntRange = IntRange.EMPTY
        private set
    private var commit: ((Int, Int) -> Unit)? = null

    private val item get() = list.layoutInfo.visibleItemsInfo.firstOrNull { it.key == key }

    fun start(itemKey: String, index: Int, allowed: IntRange, onMove: (Int, Int) -> Unit) {
        if (index !in allowed) return
        val info = list.layoutInfo.visibleItemsInfo.firstOrNull { it.key == itemKey } ?: return
        range = allowed
        center = info.offset + info.size / 2f
        from = index
        to = index
        key = itemKey
        commit = onMove
    }

    fun drag(amount: Float) {
        val info = list.layoutInfo
        val current = item ?: return
        // 先頭には共通のヘッダーがあるので、表示上のインデックスから 1 を引く。
        fun midpoint(index: Int) = info.visibleItemsInfo.firstOrNull { it.index - 1 == index }
            ?.let { it.offset + it.size / 2f }
        val first = if (range.first > 0) midpoint(range.first) else null
        val last = if (range.last < info.totalItemsCount - 2) midpoint(range.last) else null
        center = (center + amount)
            .coerceIn(first ?: Float.NEGATIVE_INFINITY, last ?: Float.POSITIVE_INFINITY)
            .coerceIn(info.viewportStartOffset.toFloat(), info.viewportEndOffset.toFloat())
        val crossed = info.visibleItemsInfo.filter { other ->
            val middle = other.offset + other.size / 2f
            other.index - 1 in range && ((other.index > current.index && middle <= center) ||
                (other.index < current.index && middle >= center))
        }
        crossed.minByOrNull { kotlin.math.abs(it.offset + it.size / 2f - center) }?.let { to = it.index - 1 }
    }

    fun translation() = item?.let { center - it.offset - it.size / 2f } ?: 0f

    fun finish(save: Boolean) {
        if (save && key != null && from != to && to in range) commit?.invoke(from, to)
        key = null
        commit = null
    }
}

/**
 * 固有のキーを持つリストをドラッグまたは移動メニューで並べ替える。
 * [moveRange] を指定すると、行ごとに移動先を制限する。範囲はヘッダーを除く [values] の添字。
 */
@Composable
internal fun <T> ReorderList(
    values: List<T>,
    key: (T) -> String,
    label: (T) -> String,
    onMove: (Int, Int) -> Unit,
    header: @Composable () -> Unit = {},
    moveRange: ((T) -> IntRange)? = null,
    content: @Composable (T, @Composable () -> Unit) -> Unit,
) {
    val state = rememberLazyListState()
    val ranges = moveRange?.let { allowed ->
        values.associate { value ->
            val range = allowed(value)
            key(value) to (maxOf(0, range.first)..minOf(values.lastIndex, range.last))
        }
    }
    val drag = remember(values.map(key), ranges) { DragState(state) }
    val preview = if (drag.key == null) values else values.toMutableList().apply {
        add(drag.to, removeAt(drag.from))
    }
    val margin = with(LocalDensity.current) { 72.dp.toPx() }
    LaunchedEffect(drag, drag.key) {
        if (drag.key == null) return@LaunchedEffect
        while (isActive && drag.key != null) {
            withFrameNanos { }
            val layout = state.layoutInfo
            val top = layout.viewportStartOffset + margin
            val bottom = layout.viewportEndOffset - margin
            val scroll = when {
                drag.center < top && drag.to > drag.range.first -> (drag.center - top) / 6f
                drag.center > bottom && drag.to < drag.range.last -> (drag.center - bottom) / 6f
                else -> 0f
            }
            if (scroll != 0f && state.scrollBy(scroll) != 0f) drag.drag(0f)
        }
    }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            modifier = Modifier.widthIn(max = 680.dp).fillMaxWidth(),
            state = state,
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item(key = "header") { header() }
            itemsIndexed(preview, key = { _, value -> "row/" + key(value) }) { index, value ->
                val itemKey = "row/" + key(value)
                val active = drag.key == itemKey
                val shape = MaterialTheme.shapes.large
                val modifier = if (active) Modifier.zIndex(2f).graphicsLayer {
                    translationY = drag.translation()
                    shadowElevation = 10.dp.toPx()
                    this.shape = shape
                } else Modifier.animateItem(fadeInSpec = null, fadeOutSpec = null)
                Box(modifier.fillMaxWidth()) {
                    content(value) {
                        val range = ranges?.get(key(value)) ?: values.indices
                        DragHandle(drag, itemKey, index, range, label(value), onMove)
                    }
                }
            }
        }
    }
}

@Composable
private fun DragHandle(
    drag: DragState, itemKey: String, index: Int, range: IntRange, title: String, onMove: (Int, Int) -> Unit,
) {
    var menu by remember { mutableStateOf(false) }
    val currentMove by rememberUpdatedState(onMove)
    val currentIndex by rememberUpdatedState(index)
    val color = MaterialTheme.colorScheme.outline
    if (index !in range || range.first == range.last) {
        Spacer(Modifier.width(12.dp))
        return
    }
    Box {
        IconButton(
            onClick = { menu = true },
            modifier = Modifier.size(48.dp).semantics { contentDescription = "「$title」を並べ替え" }
                .pointerInput(itemKey, drag) {
                    detectVerticalDragGestures(
                        onDragStart = { drag.start(itemKey, currentIndex, range, currentMove) },
                        onDragEnd = { drag.finish(true) },
                        onDragCancel = { drag.finish(false) },
                    ) { change, amount ->
                        change.consume()
                        drag.drag(amount)
                    }
                },
        ) {
            Canvas(Modifier.size(22.dp)) {
                for (x in listOf(-1, 1)) for (y in -1..1) {
                    drawCircle(color, 1.7.dp.toPx(), center + Offset(x * 3.4.dp.toPx(), y * 6.6.dp.toPx()))
                }
            }
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            val options = listOf(
                "1つ上へ" to index - 1, "1つ下へ" to index + 1,
                "先頭へ" to range.first, "末尾へ" to range.last,
            )
            for ((text, target) in options.distinctBy { it.second }) {
                if (target in range && target != index) {
                    DropdownMenuItem(text = { Text(text) }, onClick = {
                        menu = false
                        onMove(index, target)
                    })
                }
            }
        }
    }
}
