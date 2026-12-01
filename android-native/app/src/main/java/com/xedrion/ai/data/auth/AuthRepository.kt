package com.xedrion.ai.data.auth

import android.content.Context
import android.net.Uri
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom

data class AuthSession(
    val accessToken: String,
    val refreshToken: String,
    val expiresAt: Long,
    /** Display label for the account (for example "Xedruo ID 123"). */
    val email: String?,
    /** Stable Xedruo account id. */
    val userId: String?
)

private data class TokenPair(val accessToken: String, val refreshToken: String, val expiresAt: Long)

/**
 * Signs in through the central Xedruo gateway with Google in the system browser (PKCE),
 * the same flow the website uses. Tokens are stored encrypted by [SessionStore].
 */
class AuthRepository(context: Context) {
    private val sessionStore = SessionStore(context.applicationContext)
    private val pkceStore = context.applicationContext.getSharedPreferences("xedrion_pkce", Context.MODE_PRIVATE)

    /** Creates the PKCE verifier and state, and returns the gateway URL to open in the browser. */
    fun buildSignInUri(): Uri {
        check(AuthGateway.isConfigured) { "Xedrion AI authentication is not configured." }
        val verifier = randomToken()
        val state = randomToken()
        pkceStore.edit().putString("verifier", verifier).putString("state", state).apply()
        return Uri.parse("${AuthGateway.origin}/customer-auth").buildUpon()
            .appendQueryParameter("companySlug", AuthGateway.COMPANY_SLUG)
            .appendQueryParameter("callbackUrl", AuthGateway.CALLBACK_URL)
            .appendQueryParameter("state", state)
            .appendQueryParameter("codeChallenge", sha256Base64Url(verifier))
            .build()
    }

    /** Finishes sign-in from the xedrion://auth/finish callback the browser returned to the app. */
    suspend fun completeSignIn(callback: Uri): AuthSession = withContext(Dispatchers.IO) {
        if (callback.getQueryParameter("error") != null || callback.getQueryParameter("error_description") != null) {
            pkceStore.edit().clear().apply()
            error("Sign-in was cancelled or could not be completed.")
        }
        val code = callback.getQueryParameter("code")?.takeIf { it.isNotBlank() }
            ?: error("The sign-in response was incomplete.")
        val state = callback.getQueryParameter("state")?.takeIf { it.isNotBlank() }
            ?: error("The sign-in response was incomplete.")
        val verifier = pkceStore.getString("verifier", null)
        val expectedState = pkceStore.getString("state", null)
        if (verifier == null || expectedState == null) error("This sign-in session expired. Please start again.")
        pkceStore.edit().clear().apply()
        if (!MessageDigest.isEqual(state.toByteArray(Charsets.UTF_8), expectedState.toByteArray(Charsets.UTF_8))) {
            error("The sign-in response could not be verified.")
        }

        val exchanged = post(
            "/oauth/exchange",
            JSONObject().put("code", code).put("codeVerifier", verifier).put("callbackUrl", AuthGateway.CALLBACK_URL)
        )
        val tokens = parseTokens(exchanged.optJSONObject("session"))
        val id = fetchAccountId(tokens.accessToken)
        val session = AuthSession(
            accessToken = tokens.accessToken,
            refreshToken = tokens.refreshToken,
            expiresAt = tokens.expiresAt,
            email = id?.let { "Xedruo ID $it" } ?: "Xedruo account",
            userId = id
        )
        sessionStore.save(session)
        session
    }

    /** Native sign-in with an email, Xedruo ID or phone number and a Xedruo password (gateway id/login, no browser). */
    suspend fun signInWithPassword(login: String, password: String): AuthSession = withContext(Dispatchers.IO) {
        sessionFromGateway(post("/id/login", JSONObject().put("login", login.trim()).put("password", password)))
    }

    /** One-time, server-signed nonce that binds a native Google ID token to this sign-in attempt. */
    suspend fun nativeGoogleNonce(): String = withContext(Dispatchers.IO) {
        post("/google/native-nonce", JSONObject()).optString("nonce").ifBlank { throw IllegalStateException("Could not start Google sign-in.") }
    }

    /** Exchanges a Google ID token from Credential Manager for a Xedruo session (existing Xedruo accounts only). */
    suspend fun signInWithGoogleIdToken(idToken: String, nonce: String): AuthSession = withContext(Dispatchers.IO) {
        sessionFromGateway(post("/google/id-token", JSONObject().put("idToken", idToken).put("nonce", nonce)))
    }

    private fun sessionFromGateway(response: JSONObject): AuthSession {
        val tokens = parseTokens(response.optJSONObject("session"))
        val id = fetchAccountId(tokens.accessToken)
        val session = AuthSession(
            accessToken = tokens.accessToken,
            refreshToken = tokens.refreshToken,
            expiresAt = tokens.expiresAt,
            email = id?.let { "Xedruo ID $it" } ?: "Xedruo account",
            userId = id
        )
        sessionStore.save(session)
        return session
    }

    suspend fun restoreSession(): AuthSession? = withContext(Dispatchers.IO) {
        val session = sessionStore.read() ?: return@withContext null
        val now = System.currentTimeMillis() / 1000
        if (session.expiresAt > now + 60) return@withContext session
        if (session.refreshToken.isBlank()) { sessionStore.clear(); return@withContext null }
        try {
            val json = post("/session/refresh", JSONObject().put("refreshToken", session.refreshToken))
            val tokens = parseTokens(json.optJSONObject("session"))
            val refreshed = session.copy(
                accessToken = tokens.accessToken,
                refreshToken = tokens.refreshToken,
                expiresAt = tokens.expiresAt
            )
            sessionStore.save(refreshed)
            refreshed
        } catch (_: Exception) {
            sessionStore.clear()
            null
        }
    }

    /** Clears the local session immediately and revokes it on the gateway in the background. */
    fun signOut() {
        val session = sessionStore.read()
        sessionStore.clear()
        if (session != null) {
            Thread {
                try { post("/session/logout", JSONObject(), session.accessToken) } catch (_: Exception) { }
            }.start()
        }
    }

    fun currentSession(): AuthSession? = sessionStore.read()

    private fun fetchAccountId(accessToken: String): String? {
        val json = post("/session/validate", JSONObject(), accessToken)
        return json.optJSONObject("identity")?.opt("xedruo_id")?.toString()?.takeIf { it.isNotBlank() }
    }

    private fun parseTokens(session: JSONObject?): TokenPair {
        val accessToken = session?.optString("access_token").orEmpty()
        val refreshToken = session?.optString("refresh_token").orEmpty()
        check(accessToken.isNotBlank() && refreshToken.isNotBlank()) { "The authentication service returned an incomplete session." }
        val expiresIn = session?.optLong("expires_in", 900) ?: 900
        return TokenPair(accessToken, refreshToken, System.currentTimeMillis() / 1000 + expiresIn)
    }

    private fun post(path: String, body: JSONObject, bearer: String? = null): JSONObject {
        check(AuthGateway.isConfigured) { "Xedrion AI authentication is not configured." }
        body.put("companySlug", AuthGateway.COMPANY_SLUG)
        val connection = (URL("${AuthGateway.origin}/api/auth$path").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20_000
            readTimeout = 30_000
            doOutput = true
            setRequestProperty("Content-Type", "text/plain;charset=UTF-8")
            // The gateway only serves a company from its registered app origin, and a native app sends no Origin by itself.
            setRequestProperty("Origin", AuthGateway.APP_ORIGIN)
            if (bearer != null) setRequestProperty("Authorization", "Bearer $bearer")
        }
        try {
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = if (response.isNotBlank()) JSONObject(response) else JSONObject()
            check(status in 200..299) {
                json.optString("message").takeIf { it.isNotBlank() } ?: "Sign-in failed ($status)."
            }
            return json
        } finally { connection.disconnect() }
    }

    private fun randomToken(): String {
        val bytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    }

    private fun sha256Base64Url(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    }
}
