package com.xedrion.ai.ui.chat

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.xedrion.ai.data.models.ChatMessage
import com.xedrion.ai.data.remote.XedrionApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class ChatViewModel : ViewModel() {
    private val api = XedrionApi()
    private val _messages = MutableStateFlow<List<ChatMessage>>(emptyList())
    val messages: StateFlow<List<ChatMessage>> = _messages.asStateFlow()
    private val _loading = MutableStateFlow(false)
    val loading: StateFlow<Boolean> = _loading.asStateFlow()
    private val _error = MutableStateFlow("")
    val error: StateFlow<String> = _error.asStateFlow()

    private var requestJob: Job? = null
    private var activeRequestId = 0L

    fun send(text: String) {
        val prompt = text.trim()
        if (prompt.isEmpty() || _loading.value) return

        val requestId = ++activeRequestId
        val prior = _messages.value
        _messages.value = prior + ChatMessage("user", prompt)
        _loading.value = true
        _error.value = ""

        requestJob = viewModelScope.launch {
            try {
                val history = prior.takeLast(12).map { it.role to it.content }
                val response = api.ask(prompt, history)
                // A response from a cancelled/previous chat must never enter the new conversation.
                if (requestId == activeRequestId) {
                    _messages.value = _messages.value + ChatMessage("assistant", response.answer, response.sources)
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (e: Exception) {
                if (requestId == activeRequestId) {
                    _error.value = e.message?.takeIf(String::isNotBlank) ?: "Could not reach Xedrion AI."
                }
            } finally {
                if (requestId == activeRequestId) {
                    _loading.value = false
                    requestJob = null
                }
            }
        }
    }

    fun newChat() {
        // Invalidate first so even a late network completion cannot repopulate this chat.
        activeRequestId++
        requestJob?.cancel()
        requestJob = null
        _messages.value = emptyList()
        _error.value = ""
        _loading.value = false
    }
}
