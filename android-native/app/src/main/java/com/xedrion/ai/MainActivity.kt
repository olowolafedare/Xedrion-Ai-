
package com.xedrion.ai

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xedrion.ai.ui.theme.XedrionAITheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        enableEdgeToEdge()

        setContent {
            XedrionAITheme {
                XedrionChatScreen()
            }
        }
    }
}

private val BackgroundColor = Color(0xFF0B0A10)
private val SurfaceColor = Color(0xFF17151F)
private val PurpleColor = Color(0xFF8B5CF6)
private val PrimaryText = Color(0xFFF4F0FF)
private val SecondaryText = Color(0xFF9691A5)

data class ChatMessage(
    val text: String,
    val isUser: Boolean
)

@Composable
fun XedrionChatScreen() {
    val messages = remember {
        mutableStateListOf<ChatMessage>()
    }

    var inputText by remember {
        mutableStateOf("")
    }

    val listState = rememberLazyListState()

    fun sendMessage() {
        val message = inputText.trim()

        if (message.isNotEmpty()) {
            messages.add(
                ChatMessage(
                    text = message,
                    isUser = true
                )
            )

            messages.add(
                ChatMessage(
                    text = "Your message has been received. "
                        + "The AI backend connection will be "
                        + "implemented in the next stage.",
                    isUser = false
                )
            )

            inputText = ""
        }
    }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = BackgroundColor
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {

            // Top navigation

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .background(
                            PurpleColor,
                            RoundedCornerShape(14.dp)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "X",
                        color = Color.White,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                Spacer(modifier = Modifier.width(12.dp))

                Column {
                    Text(
                        text = "Xedrion AI",
                        color = PrimaryText,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Bold
                    )

                    Text(
                        text = "Your intelligent companion",
                        color = SecondaryText,
                        fontSize = 12.sp
                    )
                }

                Spacer(modifier = Modifier.weight(1f))

                Button(
                    onClick = {
                        messages.clear()
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = SurfaceColor,
                        contentColor = PrimaryText
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text(
                        text = "+ New",
                        fontSize = 13.sp
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(Color(0xFF25222F))
            )

            // Chat area

            if (messages.isEmpty()) {

                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .weight(1f)
                        .padding(horizontal = 24.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {

                    Box(
                        modifier = Modifier
                            .size(76.dp)
                            .background(
                                PurpleColor.copy(alpha = 0.15f),
                                CircleShape
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "✦",
                            color = PurpleColor,
                            fontSize = 40.sp
                        )
                    }

                    Spacer(modifier = Modifier.height(24.dp))

                    Text(
                        text = "Hello, I'm Xedrion",
                        color = PrimaryText,
                        fontSize = 26.sp,
                        fontWeight = FontWeight.Bold
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    Text(
                        text = "Your AI assistant for ideas, coding, "
                            + "research, and everything in between.",
                        color = SecondaryText,
                        fontSize = 15.sp,
                        lineHeight = 23.sp,
                        textAlign = androidx.compose.ui.text.style.TextAlign.Center
                    )

                    Spacer(modifier = Modifier.height(30.dp))

                    SuggestionCard(
                        title = "Help me write code",
                        subtitle = "Build something amazing"
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    SuggestionCard(
                        title = "Explain something complex",
                        subtitle = "Understand new concepts"
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    SuggestionCard(
                        title = "Brainstorm ideas",
                        subtitle = "Explore creative possibilities"
                    )
                }

            } else {

                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .padding(horizontal = 16.dp),
                    state = listState,
                    verticalArrangement = Arrangement.spacedBy(18.dp)
                ) {

                    items(messages) { message ->

                        MessageBubble(
                            message = message
                        )
                    }
                }
            }

            // Message composer

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(
                        horizontal = 16.dp,
                        vertical = 12.dp
                    )
                    .background(
                        SurfaceColor,
                        RoundedCornerShape(22.dp)
                    )
                    .padding(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {

                TextField(
                    value = inputText,
                    onValueChange = {
                        inputText = it
                    },
                    modifier = Modifier.weight(1f),
                    placeholder = {
                        Text(
                            text = "Ask Xedrion anything...",
                            color = SecondaryText,
                            fontSize = 14.sp
                        )
                    },
                    colors = TextFieldDefaults.colors(
                        focusedTextColor = PrimaryText,
                        unfocusedTextColor = PrimaryText,
                        focusedContainerColor = Color.Transparent,
                        unfocusedContainerColor = Color.Transparent,
                        focusedIndicatorColor = Color.Transparent,
                        unfocusedIndicatorColor = Color.Transparent,
                        cursorColor = PurpleColor
                    ),
                    keyboardOptions = KeyboardOptions(
                        imeAction = ImeAction.Send
                    ),
                    keyboardActions = KeyboardActions(
                        onSend = {
                            sendMessage()
                        }
                    ),
                    maxLines = 5
                )

                Button(
                    onClick = {
                        sendMessage()
                    },
                    enabled = inputText.isNotBlank(),
                    modifier = Modifier.size(48.dp),
                    shape = RoundedCornerShape(15.dp),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = PurpleColor,
                        disabledContainerColor = Color(0xFF30283F)
                    )
                ) {
                    Text(
                        text = "↑",
                        color = Color.White,
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Text(
                text = "Xedrion AI can make mistakes. Verify important information.",
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                color = SecondaryText,
                fontSize = 10.sp,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center
            )
        }
    }
}

@Composable
fun SuggestionCard(
    title: String,
    subtitle: String
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(
                SurfaceColor,
                RoundedCornerShape(16.dp)
            )
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {

        Column {
            Text(
                text = title,
                color = PrimaryText,
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium
            )

            Spacer(modifier = Modifier.height(4.dp))

            Text(
                text = subtitle,
                color = SecondaryText,
                fontSize = 12.sp
            )
        }

        Spacer(modifier = Modifier.weight(1f))

        Text(
            text = "→",
            color = PurpleColor,
            fontSize = 20.sp
        )
    }
}

@Composable
fun MessageBubble(
    message: ChatMessage
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (message.isUser) {
            Arrangement.End
        } else {
            Arrangement.Start
        }
    ) {

        Column(
            modifier = Modifier
                .fillMaxWidth(0.85f)
                .background(
                    color = if (message.isUser) {
                        PurpleColor.copy(alpha = 0.20f)
                    } else {
                        SurfaceColor
                    },
                    shape = RoundedCornerShape(18.dp)
                )
                .padding(16.dp)
        ) {

            Text(
                text = if (message.isUser) {
                    "You"
                } else {
                    "Xedrion AI"
                },
                color = if (message.isUser) {
                    PurpleColor
                } else {
                    Color(0xFFB9A2FF)
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                text = message.text,
                color = PrimaryText,
                fontSize = 15.sp,
                lineHeight = 23.sp
            )
        }
    }
}
