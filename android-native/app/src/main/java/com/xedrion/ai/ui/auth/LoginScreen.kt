package com.xedrion.ai.ui.auth

import androidx.browser.customtabs.CustomTabsIntent
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.xedrion.ai.BuildConfig
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xedrion.ai.data.auth.AuthRepository
import com.xedrion.ai.data.auth.AuthSession
import com.xedrion.ai.ui.theme.*
import kotlinx.coroutines.launch

private val LOGIN_PATTERN = Regex("^(?:[A-Za-z]{2}-)?\\d{10}$|^\\+[1-9][0-9]{7,14}$|^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

@Composable
fun LoginScreen(repository: AuthRepository, notice: String = "", onSignedIn: (AuthSession) -> Unit = {}) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val keyboard = LocalSoftwareKeyboardController.current
    var login by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }

    fun submit() {
        if (busy) return
        val id = login.trim()
        error = when {
            !LOGIN_PATTERN.matches(id) -> "Enter your email, Xedruo ID or phone number (with country code, like +234…)."
            password.isEmpty() -> "Enter your password."
            password.length > 128 -> "That password is too long."
            else -> ""
        }
        if (error.isNotEmpty()) return
        keyboard?.hide()
        busy = true
        scope.launch {
            try { onSignedIn(repository.signInWithPassword(id, password)) }
            catch (e: Exception) { error = e.message ?: "Could not sign in. Check your connection and try again." }
            finally { busy = false }
        }
    }

    fun openBrowserSignIn() {
        error = ""
        try {
            CustomTabsIntent.Builder().setShowTitle(true).setUrlBarHidingEnabled(true)
                .setShareState(CustomTabsIntent.SHARE_STATE_OFF).setInstantAppsEnabled(false).build()
                .launchUrl(context, repository.buildSignInUri())
        } catch (e: Exception) { error = e.message ?: "Could not open sign-in." }
    }

    // Native Google account picker (Credential Manager). Falls back to the browser flow only if no Web client ID is configured.
    fun googleSignIn() {
        if (busy) return
        if (BuildConfig.GOOGLE_WEB_CLIENT_ID.isBlank()) { openBrowserSignIn(); return }
        error = ""; busy = true
        scope.launch {
            try {
                val nonce = repository.nativeGoogleNonce()
                val option = GetGoogleIdOption.Builder()
                    .setFilterByAuthorizedAccounts(false)
                    .setServerClientId(BuildConfig.GOOGLE_WEB_CLIENT_ID)
                    .setNonce(nonce)
                    .build()
                val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                val credential = CredentialManager.create(context).getCredential(context, request).credential
                if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val idToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                    onSignedIn(repository.signInWithGoogleIdToken(idToken, nonce))
                } else error = "Google sign-in returned an unsupported credential."
            } catch (_: GetCredentialCancellationException) {
                // The user closed the account picker: nothing to show.
            } catch (_: NoCredentialException) {
                error = "No Google account was found on this phone. Add one in Settings, or use the password form above."
            } catch (e: GetCredentialException) {
                error = "Google sign-in could not start (${e.type.substringAfterLast('.')}). Try again, or use the password form."
            } catch (e: Exception) {
                error = e.message ?: "Could not sign in with Google."
            } finally { busy = false }
        }
    }

    Column(
        Modifier.fillMaxSize().background(XBg).statusBarsPadding().navigationBarsPadding().imePadding()
            .verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Xedrion", fontSize = 22.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp, color = XInk)
            Spacer(Modifier.width(6.dp))
            Text("AI", fontSize = 11.sp, color = Color(0xFF555555), modifier = Modifier.border(1.dp, Color(0xFFDDDDDD), RoundedCornerShape(5.dp)).padding(horizontal = 6.dp, vertical = 3.dp))
        }
        Spacer(Modifier.height(24.dp))
        Text("Welcome to Xedrion AI", fontSize = 27.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-1.1).sp, color = XInk, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        Text("Sign in with your Xedruo account.", fontSize = 13.sp, color = XMuted, textAlign = TextAlign.Center)
        Spacer(Modifier.height(22.dp))

        AuthField("Email, Xedruo ID or phone", login, { login = it }, KeyboardType.Email, ImeAction.Next, enabled = !busy)
        Spacer(Modifier.height(12.dp))
        AuthField(
            "Password", password, { password = it }, KeyboardType.Password, ImeAction.Done, enabled = !busy,
            transformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
            trailing = { Text(if (showPassword) "Hide" else "Show", fontSize = 12.sp, color = XMuted, modifier = Modifier.clip(RoundedCornerShape(7.dp)).clickable { showPassword = !showPassword }.padding(8.dp)) },
            onDone = ::submit,
        )

        val message = error.ifBlank { notice }
        if (message.isNotBlank()) {
            Text(message, fontSize = 13.sp, color = XErrorInk, lineHeight = 20.sp, modifier = Modifier.padding(top = 14.dp).fillMaxWidth().background(XErrorBg, RoundedCornerShape(14.dp)).border(1.dp, XErrorLine, RoundedCornerShape(14.dp)).padding(14.dp))
        }
        Spacer(Modifier.height(18.dp))
        Box(
            Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(24.dp)).background(XInk).clickable(enabled = !busy, onClick = ::submit),
            contentAlignment = Alignment.Center,
        ) {
            if (busy) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = XBg, trackColor = Color(0x55FFFFFF))
            else Text("Sign in", color = XBg, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }

        Row(Modifier.fillMaxWidth().padding(vertical = 18.dp), verticalAlignment = Alignment.CenterVertically) {
            HorizontalDivider(Modifier.weight(1f), color = XLineSoft)
            Text("or", fontSize = 11.sp, color = XMuted2, modifier = Modifier.padding(horizontal = 12.dp))
            HorizontalDivider(Modifier.weight(1f), color = XLineSoft)
        }
        Box(
            Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(24.dp)).border(1.dp, XComposerLine, RoundedCornerShape(24.dp)).clickable(enabled = !busy, onClick = ::googleSignIn),
            contentAlignment = Alignment.Center,
        ) { Text("Continue with Google", color = XInk, fontSize = 14.sp, fontWeight = FontWeight.SemiBold) }
        Spacer(Modifier.height(22.dp))
        Text("Xedrion can make mistakes. Check important information.", fontSize = 10.sp, color = XMuted2)
    }
}

@Composable
private fun AuthField(
    placeholder: String, value: String, onChange: (String) -> Unit, keyboard: KeyboardType, ime: ImeAction, enabled: Boolean,
    transformation: VisualTransformation = VisualTransformation.None, trailing: @Composable (() -> Unit)? = null, onDone: () -> Unit = {},
) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).background(XBg, RoundedCornerShape(16.dp)).border(1.dp, XComposerLine, RoundedCornerShape(16.dp)).padding(start = 16.dp, end = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.weight(1f)) {
            if (value.isEmpty()) Text(placeholder, fontSize = 14.sp, color = Color(0xFF858585))
            BasicTextField(
                value, onChange, enabled = enabled, singleLine = true, visualTransformation = transformation,
                textStyle = TextStyle(fontSize = 14.sp, color = XInk), cursorBrush = SolidColor(XInk),
                keyboardOptions = KeyboardOptions(keyboardType = keyboard, imeAction = ime, autoCorrectEnabled = false),
                keyboardActions = KeyboardActions(onDone = { onDone() }),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        trailing?.invoke()
    }
}
