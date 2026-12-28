package io.github.poteto317.dailyroutine.todo

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

private data class Tone(val key: String?, val name: String, val tint: Color)

private val tones = listOf(
    Tone(null, "デフォルト", Color.Transparent),
    Tone("bg-red-50", "赤", Color(0xffef4444)),
    Tone("bg-orange-50", "オレンジ", Color(0xfff97316)),
    Tone("bg-yellow-50", "黄", Color(0xffeab308)),
    Tone("bg-green-50", "緑", Color(0xff22c55e)),
    Tone("bg-blue-50", "青", Color(0xff3b82f6)),
    Tone("bg-purple-50", "紫", Color(0xffa855f7)),
    Tone("bg-pink-50", "ピンク", Color(0xffec4899)),
)

@Composable
internal fun todoFill(key: String?): Color {
    val surface = MaterialTheme.colorScheme.surface
    val tone = tones.find { it.key == key }?.takeIf { it.key != null } ?: return surface
    return androidx.compose.ui.graphics.lerp(surface, tone.tint, if (surface.luminance() < .5f) .22f else .12f)
}

@Composable
internal fun ColorMark(key: String?, modifier: Modifier = Modifier) {
    val tint = tones.find { it.key == key }?.tint ?: Color.Transparent
    Box(modifier.size(14.dp).background(tint, CircleShape)
        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = .6f), CircleShape))
}

@Composable
internal fun ColorChoices(color: String?, enabled: Boolean, onChange: (String?) -> Unit) {
    val colors = MaterialTheme.colorScheme
    val selected = tones.find { it.key == color }
    Text("背景色　${selected?.name ?: "未選択"}", style = MaterialTheme.typography.labelLarge)
    FlowRow(Modifier.fillMaxWidth().selectableGroup()) {
        tones.forEach { tone ->
            val chosen = tone == selected
            Box(
                Modifier.size(48.dp)
                    .selectable(chosen, enabled = enabled, role = Role.RadioButton, onClick = { onChange(tone.key) })
                    .semantics { contentDescription = tone.name },
                contentAlignment = Alignment.Center,
            ) {
                val border = if (chosen) colors.primary else colors.outlineVariant
                Box(
                    Modifier.size(39.dp).background(todoFill(tone.key), CircleShape)
                        .border(if (chosen) 2.dp else 1.dp, border, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    if (chosen) Text("✓", fontWeight = FontWeight.Bold, color = colors.onSurface)
                    else if (tone.key != null) ColorMark(tone.key) else Text("−", color = colors.onSurfaceVariant)
                }
            }
        }
    }
}
