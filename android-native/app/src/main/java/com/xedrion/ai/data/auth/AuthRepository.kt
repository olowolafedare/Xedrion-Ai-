package com.xedrion.ai.data.auth

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class AuthSession(
    val accessToken: String,
    val refreshToken: String,
    val expiresAt: Long,
    val email: String?,
    val userId: String?
)

class AuthRepository(context: Context) {
    private val sessionStore = SessionStore(context.applicationContext)

    suspend fun signInWithEmailPassword(email: String, password: String): AuthSession = withContext(Dispatchers.IO) {
        check(SupabaseClient.isConfigured) { "Xedrion AI authentication is not configured. Check the company's Supabase settings." }
        val body = JSONObject().put("email", email.trim()).put("password", password)
        val json = post("${SupabaseClient.url}/auth/v1/token?grant_type=password", body)
        val session = parseSession(json)
        sessionStore.save(session)
        session
    }

    suspend fun restoreSession(): AuthSession? = withContext(Dispatchers.IO) {
        val session = sessionStore.read() ?: return@withContext null
        val now = System.currentTimeMillis() / 1000
        if (session.expiresAt > now + 60) return@withContext session
        if (session.refreshToken.isBlank()) { sessionStore.clear(); return@withContext null }
        try {
            val json = post(
                "${SupabaseClient.url}/auth/v1/token?grant_type=refresh_token",
                JSONObject().put("refresh_token", session.refreshToken)
            )
            val refreshed = parseSession(json)
            sessionStore.save(refreshed)
            refreshed
        } catch (_: Exception) {
            sessionStore.clear()
            null
        }
    }

    fun signOut() { sessionStore.clear() }
    fun currentSession(): AuthSession? = sessionStore.read()

    private fun post(endpoint: String, body: JSONObject): JSONObject {
        val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20_000
            readTimeout = 30_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("apikey", SupabaseClient.anonKey)
            setRequestProperty("Authorization", "Bearer ${SupabaseClient.anonKey}")
        }
        try {
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = if (response.isNotBlank()) JSONObject(response) else JSONObject()
            check(status in 200..299) {
                json.optString("msg").takeIf { it.isNotBlank() }
                    ?: json.optString("message").takeIf { it.isNotBlank() }
                    ?: "Sign-in failed ($status)."
            }
            return json
        } finally { connection.disconnect() }
    }

    private fun parseSession(json: JSONObject): AuthSession {
        val accessToken = json.optString("access_token")
        val refreshToken = json.optString("refresh_token")
        check(accessToken.isNotBlank() && refreshToken.isNotBlank()) { "The company authentication service returned an incomplete session." }
        val user = json.optJSONObject("user")
        val expiresIn = json.optLong("expires_in", 3600)
        val expiresAt = json.optLong("expires_at").takeIf { it > 0 }
            ?: (System.currentTimeMillis() / 1000) + expiresIn
        return AuthSession(
            accessToken = accessToken,
            refreshToken = refreshToken,
            expiresAt = expiresAt,
            email = user?.optString("email")?.takeIf { it.isNotBlank() },
            userId = user?.optString("id")?.takeIf { it.isNotBlank() }
        )
    }
}
