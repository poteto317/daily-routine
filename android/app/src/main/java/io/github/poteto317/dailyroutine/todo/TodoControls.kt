package io.github.poteto317.dailyroutine.todo

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.graphics.PathParser

internal enum class TodoIcon(val outline: String) {
    MORE("M12 5V5.2M12 12V12.2M12 19V19.2"),
    UNDO("M9 4L3 10L9 16M3 10H14Q21 10 21 18"),
    REDO("M15 4L21 10L15 16M21 10H10Q3 10 3 18"),
    OPEN("M6 9L12 15L18 9"),
    CLOSED("M9 6L15 12L9 18"),
    LEFT("M20 12H4M10 6L4 12L10 18"),
    RIGHT("M4 12H20M14 6L20 12L14 18"),
}

@Composable
internal fun TodoIconButton(
    label: String, icon: TodoIcon, enabled: Boolean = true, onClick: () -> Unit,
) {
    IconButton(
        enabled = enabled, onClick = onClick,
        modifier = Modifier.size(48.dp).semantics { contentDescription = label },
    ) {
        val path = remember(icon) { PathParser.createPathFromPathData(icon.outline).asComposePath() }
        val tint = LocalContentColor.current
        Canvas(Modifier.size(23.dp)) {
            scale(size.width / 24f, Offset.Zero) {
                val line = if (icon == TodoIcon.MORE) 3.6f else 2f
                drawPath(path, tint, style = Stroke(width = line, cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }
}

internal class TodoOption(
    val label: String,
    val enabled: Boolean = true,
    val danger: Boolean = false,
    val action: () -> Unit,
)

@Composable
internal fun TodoMenu(label: String, options: List<TodoOption>, enabled: Boolean = true) {
    var open by remember { mutableStateOf(false) }
    Box {
        TodoIconButton(label, TodoIcon.MORE, enabled) { open = true }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { option ->
                if (option.danger) HorizontalDivider()
                DropdownMenuItem(
                    text = {
                        Text(option.label, color = if (option.danger) MaterialTheme.colorScheme.error else Color.Unspecified)
                    },
                    enabled = option.enabled,
                    modifier = Modifier.heightIn(min = 48.dp),
                    onClick = { open = false; option.action() },
                )
            }
        }
    }
}
