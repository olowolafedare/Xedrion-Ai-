package com.xedrion.ai.navigation

import androidx.compose.runtime.*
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

    val authRepository = remember(context) {
        AuthRepository(context.applicationContext)
    }

    var xedruoId by remember { mutableStateOf("") }

    NavHost(
        navController = nav,
        startDestination = "login"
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