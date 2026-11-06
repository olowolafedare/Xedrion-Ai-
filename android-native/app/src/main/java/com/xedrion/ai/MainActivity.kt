package com.xedrion.ai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.xedrion.ai.navigation.AppNavigation
import com.xedrion.ai.ui.theme.XedrionAITheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { XedrionAITheme { AppNavigation() } }
    }
}
