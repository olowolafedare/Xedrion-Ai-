package com.xedrion.ai.data.remote

import com.xedrion.ai.BuildConfig
import com.xedrion.ai.data.models.ChatMessage
import com.xedrion.ai.data.models.ChatSummary
import com.xedrion.ai.data.models.Source
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Chat history endpoints of the website (/api/chats). Authenticated with the Xedruo access token as a Bearer token. */
class ChatsApi(private val accessToken: suspend () -> String?) {
    private suspend fun call(method: String, path: String, body: JSONObject? = null): JSONObject = withContext(Dispatchers.IO) {
        val token = accessToken() ?: throw IllegalStateException("Sign in to use chat history.")
        val connection = (URL("${BuildConfig.XEDRION_API_BASE_URL.trimEnd('/')}$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 20_000
            readTimeout = 30_000
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("Accept", "application/json")
            if (body != null) { doOutput = true; setRequestProperty("Content-Type", "application/json") }
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val text = (if (status in 200..299) connection.inputStream else connection.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = if (text.isNotBlank()) JSONObject(text) else JSONObject()
            check(status in 200..299) { json.optString("error").ifBlank { "Chat history request failed ($status)." } }
            json
        } finally { connection.disconnect() }
    }

    suspend fun list(): List<ChatSummary> {
        val arr = call("GET", "/api/chats").optJSONArray("chats") ?: JSONArray()
        return (0 until arr.length()).mapNotNull { i ->
            arr.optJSONObject(i)?.let { o -> o.optString("id").takeIf { it.isNotBlank() }?.let { ChatSummary(it, o.optString("title", "New chat")) } }
        }
    }

    suspend fun create(title: String): String =
        call("POST", "/api/chats", JSONObject().put("title", title.take(80).ifBlank { "New chat" }))
            .optJSONObject("chat")?.optString("id").orEmpty().also { check(it.isNotBlank()) { "Could not create this chat." } }

    suspend fun saveMessage(chatId: String, message: ChatMessage) {
        val sources = JSONArray().apply {
            message.sources.forEach { put(JSONObject().put("title", it.title).put("url", it.url).apply { it.snippet?.let { s -> put("snippet", s) } }) }
        }
        call("POST", "/api/chats/$chatId/messages", JSONObject().put("role", message.role).put("content", message.content).put("sources", sources))
    }

    suspend fun load(chatId: String): List<ChatMessage> {
        val arr = call("GET", "/api/chats/$chatId").optJSONArray("messages") ?: JSONArray()
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val src = o.optJSONArray("sources")
            val sources = if (src == null) emptyList() else (0 until src.length()).mapNotNull { j ->
                src.optJSONObject(j)?.let { s -> s.optString("url").takeIf { it.isNotBlank() }?.let { u -> Source(s.optString("title", u), u, s.optString("snippet").ifBlank { null }) } }
            }
            ChatMessage(o.optString("role", "assistant"), o.optString("content"), sources)
        }
    }

    suspend fun delete(chatId: String) { call("DELETE", "/api/chats/$chatId") }
}
