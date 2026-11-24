package com.xedrion.ai.ui.chat

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.xedrion.ai.data.models.ChatMessage
import com.xedrion.ai.data.remote.XedrionApi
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

    fun send(text: String) {
        val prompt = text.trim()
        if (prompt.isEmpty() || _loading.value) return
        val prior = _messages.value
        _messages.value = prior + ChatMessage("user", prompt)
        _loading.value = true; _error.value = ""
        viewModelScope.launch {
            try {
                val history = prior.takeLast(12).map { it.role to it.content }
                val response = api.ask(prompt, history)
                _messages.value = _messages.value + ChatMessage("assistant", response.answer, response.sources)
            } catch (e: Exception) { _error.value = e.message ?: "Could not reach Xedrion AI." }
            finally { _loading.value = false }
        }
    }

    fun newChat() { _messages.value = emptyList(); _error.value = "" }
}
