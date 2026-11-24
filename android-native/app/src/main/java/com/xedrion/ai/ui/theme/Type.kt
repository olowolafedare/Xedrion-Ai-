package com.xedrion.ai.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

// Web uses Inter. Drop Inter .ttf files in res/font and swap this to FontFamily(Font(R.font.inter_*)) for an exact match.
val XFont: FontFamily = FontFamily.SansSerif

val XedrionTypography = Typography(
    headlineMedium = TextStyle(fontFamily = XFont, fontWeight = FontWeight.SemiBold, fontSize = 30.sp, lineHeight = 36.sp, letterSpacing = (-1).sp),
    headlineSmall = TextStyle(fontFamily = XFont, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, lineHeight = 30.sp, letterSpacing = (-0.6).sp),
    titleLarge = TextStyle(fontFamily = XFont, fontWeight = FontWeight.Bold, fontSize = 17.sp, letterSpacing = (-0.5).sp),
    bodyLarge = TextStyle(fontFamily = XFont, fontWeight = FontWeight.Normal, fontSize = 15.sp, lineHeight = 26.sp),
    bodyMedium = TextStyle(fontFamily = XFont, fontWeight = FontWeight.Normal, fontSize = 14.sp, lineHeight = 22.sp),
    bodySmall = TextStyle(fontFamily = XFont, fontWeight = FontWeight.Normal, fontSize = 12.sp, lineHeight = 18.sp),
    labelMedium = TextStyle(fontFamily = XFont, fontWeight = FontWeight.SemiBold, fontSize = 12.sp),
)
