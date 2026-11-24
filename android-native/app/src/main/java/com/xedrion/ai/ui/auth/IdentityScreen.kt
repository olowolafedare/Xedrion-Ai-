package com.xedrion.ai.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xedrion.ai.ui.theme.*

@Composable
fun IdentityScreen(email: String, onContinue: () -> Unit, onSignOut: () -> Unit) {
    Column(Modifier.fillMaxSize().background(XBg).statusBarsPadding().navigationBarsPadding().padding(24.dp), verticalArrangement = Arrangement.Center) {
        Column(Modifier.fillMaxWidth().border(1.dp, XLineSoft, RoundedCornerShape(16.dp)).padding(22.dp)) {
            Text("Your Xedrion account", fontSize = 24.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.6).sp, color = XInk)
            Spacer(Modifier.height(12.dp))
            Text(email, fontSize = 14.sp, color = XInk)
            Spacer(Modifier.height(6.dp))
            Text("You are signed in to Xedrion AI.", fontSize = 14.sp, color = XMuted, lineHeight = 22.sp)
            Spacer(Modifier.height(24.dp))
            Box(Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(24.dp)).background(XInk).clickable(onClick = onContinue), contentAlignment = Alignment.Center) {
                Text("Continue to chat", color = XBg, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().height(44.dp).clip(RoundedCornerShape(22.dp)).border(1.dp, Color(0xFFDDDDDD), RoundedCornerShape(22.dp)).clickable(onClick = onSignOut), contentAlignment = Alignment.Center) {
                Text("Sign out", color = Color(0xFF333333), fontSize = 13.sp)
            }
        }
    }
}
