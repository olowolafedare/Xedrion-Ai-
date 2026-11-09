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
    val authRepository = remember { AuthRepository(context.applicationContext) }
    var accountEmail by remember { mutableStateOf("") }
    var initialRoute by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        val session = authRepository.restoreSession()
        if (session != null) {
            accountEmail = session.email.orEmpty()
            initialRoute = "identity"
        } else {
            initialRoute = "login"
        }
    }

    if (initialRoute == null) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    NavHost(navController = nav, startDestination = initialRoute!!) {
        composable("login") {
            LoginScreen(authRepository) { email ->
                accountEmail = email
                nav.navigate("identity") { popUpTo("login") { inclusive = true } }
            }
        }
        composable("identity") {
            IdentityScreen(
                email = accountEmail,
                onContinue = { nav.navigate("chat") },
                onSignOut = {
                    authRepository.signOut()
                    accountEmail = ""
                    nav.navigate("login") { popUpTo("identity") { inclusive = true } }
                }
            )
        }
        composable("chat") {
            ChatScreen(onAccount = { nav.popBackStack("identity", false) })
        }
    }
}
