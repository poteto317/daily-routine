package io.github.poteto317.dailyroutine.todo

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.*
import org.json.JSONObject

/** 分類順での「直前」は保存順と一致しない。階層を変更するときは全件を保存順で表示する。 */
@Composable
internal fun HierarchyEditor(s: Session, list: JSONObject, writer: TodoWriter, close: () -> Unit) {
    val items = remember(list) { list.todos }
    val categories = remember(s.data) { s.data.categories }
    BackHandler { close() }
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        LazyColumn(
            modifier = Modifier.weight(1f).widthIn(max = 680.dp).fillMaxWidth(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                Panel("階層を編集") {
                    Caption("完了済みも含め、保存順で表示中です。右へスワイプで一段深く、左へスワイプで一段浅くします。変更はその都度保存されます。")
                }
            }
            itemsIndexed(items, key = { _, item -> item.todoId }) { index, item ->
                HierarchyRow(
                    item, items.maxDepth(index), item.todoDisplayColor(categories), !writer.saving,
                ) { direction ->
                    writer.edit(s, list.todoId) { todoList(list.todoId).shiftIndent(item.todoId, direction) }
                }
            }
        }
        Surface(Modifier.fillMaxWidth(), shadowElevation = 4.dp) {
            FlowRow(
                Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
            ) {
                TodoIconButton("元に戻す", TodoIcon.UNDO, writer.canUndo) { writer.undo(s) }
                TodoIconButton("やり直す", TodoIcon.REDO, writer.canRedo) { writer.redo(s) }
                Action("階層編集を終了", !writer.saving, close)
            }
        }
    }
}

@Composable
private fun HierarchyRow(
    item: JSONObject, maxDepth: Int, color: String?, enabled: Boolean, shift: (Int) -> Unit,
) {
    val canLeft = item.depth > 0 && enabled
    val canRight = item.depth < maxDepth && enabled
    val threshold = with(LocalDensity.current) { 56.dp.toPx() }
    val onShift by rememberUpdatedState(shift)
    var distance by remember { mutableFloatStateOf(0f) }
    val offset by animateFloatAsState(distance, if (distance == 0f) spring() else snap(), label = "階層変更")
    val swipe = Modifier.pointerInput(item.todoId, canLeft, canRight, threshold) {
        try {
            detectHorizontalDragGestures(
                onDragEnd = {
                    if (distance <= -threshold) onShift(-1)
                    if (distance >= threshold) onShift(1)
                    distance = 0f
                },
                onDragCancel = { distance = 0f },
            ) { change, amount ->
                change.consume()
                distance = (distance + amount).coerceIn(
                    if (canLeft) -threshold * 1.25f else 0f,
                    if (canRight) threshold * 1.25f else 0f,
                )
            }
        } finally {
            distance = 0f
        }
    }
    Surface(
        modifier = Modifier.fillMaxWidth().padding(start = (14 * item.depth).dp).then(swipe)
            .graphicsLayer { translationX = offset },
        color = todoFill(color), shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(
            Modifier.padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(item.todoTitle, modifier = Modifier.fillMaxWidth(), fontWeight = FontWeight.SemiBold)
                Caption("階層 ${item.depth}" + if (item.done) "　完了" else "")
            }
            TodoIconButton("「${item.todoTitle}」を一段浅く", TodoIcon.LEFT, canLeft) { shift(-1) }
            TodoIconButton("「${item.todoTitle}」を一段深く", TodoIcon.RIGHT, canRight) { shift(1) }
        }
    }
}
