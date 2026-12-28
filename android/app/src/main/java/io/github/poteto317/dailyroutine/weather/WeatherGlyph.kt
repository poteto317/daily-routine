package io.github.poteto317.dailyroutine.weather

import androidx.compose.foundation.Canvas
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.luminance

private val cloud = Path().apply {
    moveTo(12f, 32f)
    cubicTo(1f, 32f, 1f, 16f, 12f, 16f)
    cubicTo(15f, 2f, 36f, 4f, 36f, 19f)
    cubicTo(46f, 19f, 46f, 32f, 36f, 32f)
    close()
}

/** 天気の読み上げには隣のラベルを使う。 */
@Composable
internal fun WeatherGlyph(sky: Sky, modifier: Modifier) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5
    val outline = if (dark) Color(0xFFB6CEFF) else Color(0xFF5D719F)
    val fill = if (dark) Color(0xFF5877AF) else Color.White
    val drops = if (dark) Color(0xFF90DCFF) else Color(0xFF1366BC)
    val sun = if (dark) Color(0xFFFFD673) else Color(0xFFF69C23)
    Canvas(modifier) {
        scale(size.minDimension / 48f, pivot = Offset.Zero) {
            if (sky == Sky.Clear || sky == Sky.Fair) {
                val full = sky == Sky.Clear
                val center = if (full) Offset(24f, 24f) else Offset(31f, 15f)
                val radius = if (full) 12f else 7.5f
                drawCircle(sun, radius, center)
                repeat(8) { index ->
                    rotate(45f * index, center) {
                        drawLine(
                            sun, center + Offset(radius * 1.35f, 0f), center + Offset(radius * 1.7f, 0f),
                            strokeWidth = if (full) 3.5f else 2.6f, cap = StrokeCap.Round,
                        )
                    }
                }
            }
            if (sky == Sky.Unknown) {
                drawLine(outline, Offset(12f, 24f), Offset(36f, 24f), strokeWidth = 4f, cap = StrokeCap.Round)
            }
            if (sky != Sky.Clear && sky != Sky.Unknown) {
                val y = if (sky == Sky.Overcast || sky == Sky.Fair) 7f else 0f
                val x = if (sky == Sky.Fair) -2f else 0f
                drawContext.transform.translate(x, y)
                drawPath(cloud, fill)
                drawPath(cloud, outline, style = Stroke(width = 2.5f))
                drawContext.transform.translate(-x, -y)
            }
            when (sky) {
                Sky.Rain -> repeat(3) {
                    val base = 14f + it * 11f
                    drawLine(drops, Offset(base, 37f), Offset(base - 3f, 43f), 3f, StrokeCap.Round)
                }
                Sky.Snow -> repeat(3) {
                    val center = Offset(12f + it * 12f, 40f)
                    repeat(3) { index ->
                        rotate(60f * index, center) {
                            drawLine(drops, center - Offset(0f, 4f), center + Offset(0f, 4f), 2f, StrokeCap.Round)
                        }
                    }
                }
                Sky.Fog -> {
                    drawLine(outline, Offset(9f, 38f), Offset(34f, 38f), 2.5f, StrokeCap.Round)
                    drawLine(outline, Offset(17f, 43f), Offset(39f, 43f), 2.5f, StrokeCap.Round)
                }
                else -> Unit
            }
        }
    }
}
