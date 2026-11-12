package com.xedrion.ai.ui.auth

import android.content.Intent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.xedrion.ai.data.auth.AuthRepository

@Composable
fun LoginScreen(
    repository: AuthRepository,
    notice: String = ""
) {
    val context = LocalContext.current
    var error by remember { mutableStateOf("") }

    Column(
        Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("Welcome to Xedrion AI", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(8.dp))
        Text(
            "Sign in securely with your Google account. Your Xedruo identity is managed centrally and you return to Xedrion AI.",
            style = MaterialTheme.typography.bodyMedium
        )
        val message = error.ifBlank { notice }
        if (message.isNotBlank()) {
            Text(message, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 12.dp))
        }
        Spacer(Modifier.height(24.dp))
        Button(
            onClick = {
                error = ""
                try {
                    context.startActivity(Intent(Intent.ACTION_VIEW, repository.buildSignInUri()))
                } catch (e: Exception) {
                    error = e.message ?: "Could not open sign-in."
                }
            },
            modifier = Modifier.fillMaxWidth()
        ) { Text("Continue with Google") }
    }
}
