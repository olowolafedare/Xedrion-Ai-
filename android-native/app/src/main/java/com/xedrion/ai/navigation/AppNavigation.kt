package com.xedrion.ai.navigation

import android.net.Uri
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
fun AppNavigation(callbackUri: Uri? = null, onCallbackHandled: () -> Unit = {}) {
    val nav = rememberNavController()
    val context = LocalContext.current
    val authRepository = remember { AuthRepository(context.applicationContext) }
    var accountEmail by remember { mutableStateOf("") }
    var initialRoute by remember { mutableStateOf<String?>(null) }
    var authNotice by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        val session = authRepository.restoreSession()
        if (session != null) {
            accountEmail = session.email.orEmpty()
            initialRoute = "identity"
        } else {
            initialRoute = "login"
        }
    }

    LaunchedEffect(callbackUri, initialRoute) {
        val uri = callbackUri ?: return@LaunchedEffect
        if (initialRoute == null) return@LaunchedEffect
        try {
            val session = authRepository.completeSignIn(uri)
            accountEmail = session.email.orEmpty()
            authNotice = ""
            nav.navigate("identity") { popUpTo(nav.graph.id) { inclusive = true } }
        } catch (e: Exception) {
            authNotice = e.message ?: "Could not complete sign-in."
        } finally {
            onCallbackHandled()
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
            LoginScreen(
                repository = authRepository,
                notice = authNotice,
                onGuestContinue = {
                    accountEmail = ""
                    nav.navigate("chat") { popUpTo("login") { inclusive = true } }
                },
            )
        }
        composable("identity") {
            IdentityScreen(
                email = accountEmail,
                onContinue = { nav.navigate("chat") },
                onSignOut = {
                    authRepository.signOut()
                    accountEmail = ""
                    nav.navigate("login") { popUpTo("identity") { inclusive = true } }
                },
            )
        }
        composable("chat") {
            ChatScreen(
                email = accountEmail,
                onAccount = {
                    if (accountEmail.isBlank()) nav.navigate("login")
                    else nav.popBackStack("identity", false)
                },
                onSignOut = {
                    authRepository.signOut()
                    accountEmail = ""
                    nav.navigate("login") { popUpTo(nav.graph.id) { inclusive = true } }
                },
            )
        }
    }
}
