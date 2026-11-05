package com.xedrion.ai.navigation

import androidx.compose.foundation.layout.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.navigation.compose.*
import com.xedrion.ai.data.auth.AuthRepository
import com.xedrion.ai.ui.auth.IdentityScreen
import com.xedrion.ai.ui.auth.LoginScreen
import com.xedrion.ai.ui.chat.ChatScreen

@Composable
fun AppNavigation() {
    val nav = rememberNavController()
    val context = LocalContext.current

    val authRepository = remember {
        AuthRepository(context.applicationContext)
    }

    var xedruoId by remember { mutableStateOf("") }
    var initialRoute by remember { mutableStateOf<String?>(null) }

    // Restore the saved session when the application opens.
    LaunchedEffect(Unit) {
        val session = authRepository.restoreSession()

        if (session != null) {
            xedruoId = session.xedruoId
            initialRoute = "identity"
        } else {
            initialRoute = "login"
        }
    }

    // Prevent the login screen from appearing before session restoration.
    if (initialRoute == null) {
        Box(
            Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center
        ) {
            CircularProgressIndicator()
        }
        return
    }

    NavHost(
        navController = nav,
        startDestination = initialRoute!!
    ) {
        composable("login") {
            LoginScreen(authRepository) { userId ->
                xedruoId = userId

                nav.navigate("identity") {
                    popUpTo("login") { inclusive = true }
                }
            }
        }

        composable("identity") {
            IdentityScreen(
                email = xedruoId,
                onContinue = {
                    nav.navigate("chat")
                },
                onSignOut = {
                    authRepository.signOut()
                    xedruoId = ""

                    nav.navigate("login") {
                        popUpTo("identity") { inclusive = true }
                    }
                }
            )
        }

        composable("chat") {
            ChatScreen(
                onAccount = {
                    nav.popBackStack("identity", false)
                }
            )
        }
    }
}