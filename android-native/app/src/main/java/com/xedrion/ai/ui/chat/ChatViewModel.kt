package com.xedrion.ai.ui.chat

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.xedrion.ai.data.auth.AuthRepository
import com.xedrion.ai.data.models.ChatMessage
import com.xedrion.ai.data.models.ChatSummary
import com.xedrion.ai.data.remote.ChatsApi
import com.xedrion.ai.data.remote.XedrionApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class ChatViewModel(application: Application) : AndroidViewModel(application) {
    private val api = XedrionApi()
    private val auth = AuthRepository(application.applicationContext)
    private val chats = ChatsApi { auth.restoreSession()?.accessToken }

    private val _messages = MutableStateFlow<List<ChatMessage>>(emptyList())
    val messages: StateFlow<List<ChatMessage>> = _messages.asStateFlow()
    private val _loading = MutableStateFlow(false)
    val loading: StateFlow<Boolean> = _loading.asStateFlow()
    private val _error = MutableStateFlow("")
    val error: StateFlow<String> = _error.asStateFlow()
    private val _history = MutableStateFlow<List<ChatSummary>>(emptyList())
    val history: StateFlow<List<ChatSummary>> = _history.asStateFlow()
    private val _historyNote = MutableStateFlow("")
    val historyNote: StateFlow<String> = _historyNote.asStateFlow()
    private val _activeChatId = MutableStateFlow<String?>(null)
    val activeChatId: StateFlow<String?> = _activeChatId.asStateFlow()

    init { refreshHistory() }

    fun refreshHistory() {
        viewModelScope.launch {
            try { _history.value = chats.list(); _historyNote.value = "" }
            catch (e: Exception) { _historyNote.value = e.message ?: "Could not load chat history." }
        }
    }

    fun send(text: String) {
        val prompt = text.trim()
        if (prompt.isEmpty() || _loading.value) return
        val prior = _messages.value
        val userMessage = ChatMessage("user", prompt)
        _messages.value = prior + userMessage
        _loading.value = true; _error.value = ""
        viewModelScope.launch {
            // Saving is best-effort: a history failure must never block the answer.
            var chatId = _activeChatId.value
            try {
                if (chatId == null) { chatId = chats.create(prompt); _activeChatId.value = chatId }
                chatId?.let { chats.saveMessage(it, userMessage) }
            } catch (_: Exception) { }
            try {
                val history = prior.takeLast(12).map { it.role to it.content }
                val response = api.ask(prompt, history)
                val answer = ChatMessage("assistant", response.answer, response.sources)
                _messages.value = _messages.value + answer
                try { chatId?.let { chats.saveMessage(it, answer) }; refreshHistory() } catch (_: Exception) { }
            } catch (e: Exception) { _error.value = e.message ?: "Could not reach Xedrion AI." }
            finally { _loading.value = false }
        }
    }

    fun openChat(id: String) {
        if (_loading.value) return
        viewModelScope.launch {
            try { _messages.value = chats.load(id); _activeChatId.value = id; _error.value = "" }
            catch (e: Exception) { _error.value = e.message ?: "Could not load this conversation." }
        }
    }

    fun deleteChat(id: String) {
        viewModelScope.launch {
            try { chats.delete(id); if (_activeChatId.value == id) newChat(); refreshHistory() }
            catch (e: Exception) { _error.value = e.message ?: "Chat was not deleted." }
        }
    }

    fun newChat() { _messages.value = emptyList(); _activeChatId.value = null; _error.value = "" }
}
