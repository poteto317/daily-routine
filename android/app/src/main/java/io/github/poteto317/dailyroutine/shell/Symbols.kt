package io.github.poteto317.dailyroutine.shell

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.unit.dp
import androidx.core.graphics.PathParser

/** 24dp のグリッドに合わせたメニュー用の線画。 */
private fun outline(id: String) = when (id) {
    "menu" -> "M3 6H21M3 12H21M3 18H15"
    "back" -> "M11 4L3 12L11 20M4 12H21"
    "sync" -> "M3 9A9 9 0 0 1 19 6L21 9M21 4V9H16M21 15A9 9 0 0 1 5 18L3 15M3 20V15H8"
    "home" -> "M3 11L12 3L21 11V21H15V14H9V21H3Z"
    "journal" -> "M4 3H19V21H4ZM8 3V21M12 8H16M12 12H16"
    "weekly-log" -> "M3 7H21V20H3ZM8 7V4H16V7M3 12H21M10 12V14H14V12"
    "weight-tracker" -> "M3 4H21V21H3ZM7 10Q12 5 17 10M12 13L15 9"
    "workout-tracker" -> "M2 9V15M5 6V18M19 6V18M22 9V15M2 12H22"
    "pomodoro" -> "M12 6A8 8 0 1 0 12.1 6ZM10 2H14M12 6V2M12 10V14L15 16M18 8L20 6"
    "worktracker" -> "M12 3A9 9 0 1 0 12.1 3ZM12 7V12L16 14"
    "meal" -> "M5 3V9Q8 13 11 9V3M8 3V21M18 21V3Q13 8 15 13H18"
    "budget" -> "M3 6H21V20H3ZM3 6L16 3V6M21 11H15V15H21"
    "shopping-list" -> "M2 3H5L8 16H19L22 7H6M10 20A1 1 0 1 0 10.1 20M18 20A1 1 0 1 0 18.1 20"
    "weather" -> "M7 20A5 5 0 1 1 7 10A6 6 0 0 1 19 12A4 4 0 0 1 18 20ZM2 8A4 4 0 0 1 9 4"
    "calendar" -> "M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M8 15L11 18L16 13"
    "statistics" -> "M3 3V21H21M8 17V12M13 17V6M18 17V9"
    "preset" -> "M12 3L22 8L12 13L2 8ZM2 12L12 17L22 12M2 16L12 21L22 16"
    "bug-report" -> "M3 4H21V17H10L4 21V17H3ZM12 8V11M12 14V14.2"
    "account-admin" -> "M12 3A4 4 0 1 0 12.1 3ZM4 21Q4 14 12 14T20 21"
    "settings" -> "M3 6H9M14 6H21M3 12H14M19 12H21M3 18H6M11 18H21M9 4V8H13V4ZM14 10V14H18V10ZM6 16V20H10V16Z"
    "sync-management" -> "M3 12A9 9 0 1 1 6 19M3 6V12H9M12 7V12L16 14"
    "test-matrix" -> "M3 4H21V20H3ZM3 10H21M3 15H21M10 4V20"
    else -> "M3 4H21V20H3ZM7 12L11 16L17 9"
}

@Composable
internal fun Symbol(id: String, tint: Color = LocalContentColor.current) {
    val path = remember(id) { PathParser.createPathFromPathData(outline(id)).asComposePath() }
    Canvas(Modifier.size(23.dp)) {
        scale(size.width / 24f, pivot = Offset.Zero) {
            drawPath(path, tint, style = Stroke(width = 1.8f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}
