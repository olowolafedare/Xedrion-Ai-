package com.xedrion.ai.ui.chat

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel

@Composable
fun ChatScreen(onAccount: () -> Unit, model: ChatViewModel = viewModel()) {
    val messages by model.messages.collectAsState()
    val loading by model.loading.collectAsState()
    val error by model.error.collectAsState()
    var input by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().imePadding()) {
        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Xedrion AI", style = MaterialTheme.typography.titleLarge)
            Row { TextButton(onClick = model::newChat) { Text("New chat") }; TextButton(onClick = onAccount) { Text("Account") } }
        }
        HorizontalDivider()
        LazyColumn(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp), contentPadding = PaddingValues(vertical = 16.dp)) {
            items(messages) { message ->
                Surface(color = if (message.isUser) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(16.dp)) {
                    Column(Modifier.fillMaxWidth().padding(14.dp)) {
                        Text(if (message.isUser) "You" else "Xedrion AI", style = MaterialTheme.typography.labelMedium)
                        Spacer(Modifier.height(4.dp)); Text(message.content)
                    }
                }
            }
            if (loading) item { Text("Xedrion is thinking…", modifier = Modifier.padding(8.dp)) }
        }
        if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(horizontal = 16.dp))
        Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(input, { input = it }, modifier = Modifier.weight(1f), placeholder = { Text("Ask Xedrion anything…") }, maxLines = 4)
            Button(onClick = { model.send(input); input = "" }, enabled = input.isNotBlank() && !loading, modifier = Modifier.height(56.dp)) { Text("Send") }
        }
    }
}
