package com.xedrion.ai.data.models

data class ChatMessage(val role: String, val content: String) {
    val isUser: Boolean get() = role == "user"
}
