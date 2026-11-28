package com.xedrion.ai.ui.auth

import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xedrion.ai.data.auth.AuthRepository
import com.xedrion.ai.ui.theme.*

@Composable
fun LoginScreen(repository: AuthRepository, notice: String = "") {
    val context = LocalContext.current
    var error by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().background(XBg).statusBarsPadding().navigationBarsPadding().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Xedrion", fontSize = 22.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp, color = XInk)
            Spacer(Modifier.width(6.dp))
            Text("AI", fontSize = 11.sp, color = Color(0xFF555555), modifier = Modifier.border(1.dp, Color(0xFFDDDDDD), RoundedCornerShape(5.dp)).padding(horizontal = 6.dp, vertical = 3.dp))
        }
        Spacer(Modifier.height(28.dp))
        Text("Welcome to Xedrion AI", fontSize = 27.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-1.1).sp, color = XInk, textAlign = TextAlign.Center)
        Spacer(Modifier.height(12.dp))
        Text("Sign in securely with your Google account. Your Xedruo identity is managed centrally and you return to Xedrion AI.", fontSize = 13.sp, lineHeight = 21.sp, color = XMuted, textAlign = TextAlign.Center)
        val message = error.ifBlank { notice }
        if (message.isNotBlank()) {
            Text(message, fontSize = 13.sp, color = XErrorInk, lineHeight = 20.sp, modifier = Modifier.padding(top = 16.dp).fillMaxWidth().background(XErrorBg, RoundedCornerShape(14.dp)).border(1.dp, XErrorLine, RoundedCornerShape(14.dp)).padding(14.dp))
        }
        Spacer(Modifier.height(28.dp))
        Box(
            Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(24.dp)).background(XInk).clickable {
                error = ""
                try {
                    // Opens Google sign-in in an in-app Custom Tab (same window stack, app-coloured toolbar) instead of leaving for the browser app.
                    CustomTabsIntent.Builder()
                        .setShowTitle(true)
                        .setUrlBarHidingEnabled(true)
                        .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                        .setInstantAppsEnabled(false)
                        .build()
                        .launchUrl(context, repository.buildSignInUri())
                }
                catch (e: Exception) { error = e.message ?: "Could not open sign-in." }
            },
            contentAlignment = Alignment.Center,
        ) { Text("Continue with Google", color = XBg, fontSize = 14.sp, fontWeight = FontWeight.SemiBold) }
        Spacer(Modifier.height(24.dp))
        Text("Xedrion can make mistakes. Check important information.", fontSize = 10.sp, color = XMuted2)
    }
}
