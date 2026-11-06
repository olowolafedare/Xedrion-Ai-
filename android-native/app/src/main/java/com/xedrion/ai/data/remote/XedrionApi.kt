package com.xedrion.ai.data.remote

import com.xedrion.ai.BuildConfig
import com.xedrion.ai.data.models.SearchResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class XedrionApi {
    suspend fun ask(query: String, history: List<Pair<String, String>> = emptyList()): SearchResponse = withContext(Dispatchers.IO) {
        val connection = (URL("${BuildConfig.XEDRION_API_BASE_URL.trimEnd('/')}/api/search").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20_000
            readTimeout = 120_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
        }
        try {
            val conversation = org.json.JSONArray().apply { history.forEach { (role, content) -> put(JSONObject().put("role", role).put("content", content)) } }
            connection.outputStream.use { it.write(JSONObject().put("query", query).put("conversation", conversation).toString().toByteArray()) }
            val stream = if (connection.responseCode in 200..299) connection.inputStream else connection.errorStream
            val body = stream.bufferedReader().use { it.readText() }
            val json = JSONObject(body)
            check(connection.responseCode in 200..299) { json.optString("error", "The request failed (${connection.responseCode}).") }
            SearchResponse(json.optString("answer", ""))
        } finally { connection.disconnect() }
    }
}
