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
    val userId: String?,
    val xedruoId: String
)

class AuthRepository(context: Context) {

    private val sessionStore = SessionStore(context.applicationContext)

    suspend fun signInWithXedruoId(
        xedruoId: String,
        password: String
    ): AuthSession = withContext(Dispatchers.IO) {

        check(SupabaseClient.isConfigured) {
            "Supabase is not configured. Check your Gradle properties."
        }

        val body = JSONObject()
            .put("company_slug", "xedrion-ai")
            .put("xedruo_id", xedruoId.trim().uppercase())
            .put("password", password)

        val json = post(
            "${SupabaseClient.url}/functions/v1/xedruo-id-login",
            body,
            nativeClient = true
        )

        val session = parseSession(json, xedruoId.trim().uppercase())
        sessionStore.save(session)
        session
    }

    suspend fun restoreSession(): AuthSession? = withContext(Dispatchers.IO) {
        val session = sessionStore.read() ?: return@withContext null

        val now = System.currentTimeMillis() / 1000

        if (session.expiresAt > now + 60) {
            return@withContext session
        }

        if (session.refreshToken.isBlank()) {
            sessionStore.clear()
            return@withContext null
        }

        try {
            val json = post(
                "${SupabaseClient.url}/auth/v1/token?grant_type=refresh_token",
                JSONObject().put("refresh_token", session.refreshToken)
            )

            val refreshed = parseSession(json, session.xedruoId)
            sessionStore.save(refreshed)
            refreshed
        } catch (_: Exception) {
            sessionStore.clear()
            null
        }
    }

    fun signOut() {
        sessionStore.clear()
    }

    fun currentSession(): AuthSession? = sessionStore.read()

    private fun post(
        endpoint: String,
        body: JSONObject,
        nativeClient: Boolean = false
    ): JSONObject {

        val connection =
            (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 20_000
                readTimeout = 30_000
                doOutput = true

                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("apikey", SupabaseClient.anonKey)
                setRequestProperty(
                    "Authorization",
                    "Bearer ${SupabaseClient.anonKey}"
                )

                if (nativeClient) {
                    setRequestProperty("X-Xedruo-Client", "android")
                }
            }

        try {
            connection.outputStream.use {
                it.write(body.toString().toByteArray(Charsets.UTF_8))
            }

            val status = connection.responseCode

            val stream = if (status in 200..299) {
                connection.inputStream
            } else {
                connection.errorStream
            }

            val response = stream?.bufferedReader()?.use {
                it.readText()
            }.orEmpty()

            val json = if (response.isNotBlank()) {
                JSONObject(response)
            } else {
                JSONObject()
            }

            check(status in 200..299) {
                json.optString("error")
                    .takeIf { it.isNotBlank() }
                    ?: json.optString("message")
                        .takeIf { it.isNotBlank() }
                    ?: "Authentication request failed ($status)."
            }

            return json
        } finally {
            connection.disconnect()
        }
    }

    private fun parseSession(
        json: JSONObject,
        xedruoId: String
    ): AuthSession {

        val accessToken = json.optString("access_token")
        val refreshToken = json.optString("refresh_token")

        check(accessToken.isNotBlank() && refreshToken.isNotBlank()) {
            "The authentication service returned an incomplete session."
        }

        val user = json.optJSONObject("user")
        val expiresIn = json.optLong("expires_in", 3600)

        val expiresAt = json.optLong("expires_at").takeIf {
            it > 0
        } ?: (System.currentTimeMillis() / 1000) + expiresIn

        return AuthSession(
            accessToken = accessToken,
            refreshToken = refreshToken,
            expiresAt = expiresAt,
            email = user?.optString("email")?.takeIf {
                it.isNotBlank()
            },
            userId = user?.optString("id")?.takeIf {
                it.isNotBlank()
            },
            xedruoId = xedruoId
        )
    }
}
