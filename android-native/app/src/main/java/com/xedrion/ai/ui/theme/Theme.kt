package com.xedrion.ai.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

// The web UI is a single white theme, so the app is always light and never uses dynamic colour.
private val XedrionColors = lightColorScheme(
    primary = XInk, onPrimary = XBg,
    secondary = XMuted, onSecondary = XBg,
    background = XBg, onBackground = XInk,
    surface = XBg, onSurface = XInk,
    surfaceVariant = XBubble, onSurfaceVariant = XMuted,
    outline = XLine, outlineVariant = XLineSoft,
    error = XDanger,
)

@Composable
fun XedrionAITheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = XedrionColors, typography = XedrionTypography, content = content)
}
