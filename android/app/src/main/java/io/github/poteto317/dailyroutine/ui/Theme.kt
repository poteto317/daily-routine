package io.github.poteto317.dailyroutine.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val light = lightColorScheme(
    primary = Color(0xFF3455C4),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE3EBFF),
    onPrimaryContainer = Color(0xFF173681),
    secondary = Color(0xFF006E66),
    secondaryContainer = Color(0xFFCAF4EB),
    onSecondaryContainer = Color(0xFF004D45),
    tertiary = Color(0xFF915005),
    background = Color(0xFFF4F6FD),
    onBackground = Color(0xFF17233D),
    surface = Color.White,
    onSurface = Color(0xFF18233C),
    surfaceVariant = Color(0xFFE8EDF9),
    onSurfaceVariant = Color(0xFF495771),
    surfaceContainer = Color(0xFFEEF2FC),
    surfaceContainerLow = Color(0xFFF6F8FF),
    surfaceContainerHighest = Color(0xFFE0E6F5),
    outline = Color(0xFF72809F),
    outlineVariant = Color(0xFFDAE2F3),
)
private val dark = darkColorScheme(
    primary = Color(0xFFB6C8FF),
    onPrimary = Color(0xFF0C2F83),
    primaryContainer = Color(0xFF234394),
    onPrimaryContainer = Color(0xFFE0E9FF),
    secondary = Color(0xFF77DDCF),
    secondaryContainer = Color(0xFF00524B),
    onSecondaryContainer = Color(0xFFB5F8EF),
    tertiary = Color(0xFFFFBF78),
    background = Color(0xFF0E1422),
    onBackground = Color(0xFFE8EDFF),
    surface = Color(0xFF192235),
    onSurface = Color(0xFFE7EEFF),
    surfaceVariant = Color(0xFF28344E),
    onSurfaceVariant = Color(0xFFBECAE2),
    surfaceContainer = Color(0xFF202B41),
    surfaceContainerLow = Color(0xFF141D2F),
    surfaceContainerHighest = Color(0xFF30405A),
    outlineVariant = Color(0xFF33405C),
)
private val corners = Shapes(
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(26.dp),
)

@Composable
fun DailyTheme(theme: String, content: @Composable () -> Unit) {
    val useDark = when (theme) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    MaterialTheme(colorScheme = if (useDark) dark else light, shapes = corners, content = content)
}
