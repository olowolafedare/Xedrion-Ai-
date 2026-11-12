package com.xedrion.ai

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.xedrion.ai.navigation.AppNavigation
import com.xedrion.ai.ui.theme.XedrionAITheme

class MainActivity : ComponentActivity() {
    private var callbackUri by mutableStateOf<Uri?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        callbackUri = authCallback(intent)
        setContent {
            XedrionAITheme {
                AppNavigation(callbackUri = callbackUri, onCallbackHandled = { callbackUri = null })
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        callbackUri = authCallback(intent)
    }

    private fun authCallback(intent: Intent?): Uri? =
        intent?.data?.takeIf { it.scheme == "xedrion" && it.host == "auth" }
}
