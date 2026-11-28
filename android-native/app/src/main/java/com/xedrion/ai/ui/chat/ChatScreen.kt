package com.xedrion.ai.ui.chat

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.Canvas
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.xedrion.ai.data.models.ChatMessage
import com.xedrion.ai.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun ChatScreen(email: String = "", onAccount: () -> Unit, onSignOut: () -> Unit = {}, model: ChatViewModel = viewModel()) {
    val messages by model.messages.collectAsState()
    val loading by model.loading.collectAsState()
    val error by model.error.collectAsState()
    val history by model.history.collectAsState()
    val historyNote by model.historyNote.collectAsState()
    val activeChatId by model.activeChatId.collectAsState()
    var bannerDismissed by remember { mutableStateOf(false) }
    var input by remember { mutableStateOf("") }
    val drawer = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size, loading) {
        val last = messages.size + if (loading) 1 else 0
        if (last > 0) listState.animateScrollToItem(last - 1)
    }

    ModalNavigationDrawer(
        drawerState = drawer,
        drawerContent = {
            SideMenu(
                email = email,
                history = history, historyNote = historyNote, activeChatId = activeChatId,
                onOpenChat = { id -> model.openChat(id); scope.launch { drawer.close() } },
                onDeleteChat = model::deleteChat,
                onClose = { scope.launch { drawer.close() } },
                onNewChat = { model.newChat(); scope.launch { drawer.close() } },
                onAccount = { scope.launch { drawer.close() }; onAccount() },
                onSignOut = onSignOut,
            )
        },
    ) {
        Column(Modifier.fillMaxSize().background(XBg).statusBarsPadding().imePadding().navigationBarsPadding()) {
            TopBar(onMenu = { scope.launch { drawer.open() } }, onNewChat = model::newChat)
            Box(Modifier.weight(1f).fillMaxWidth()) {
                if (messages.isEmpty() && !loading) {
                    Welcome(showBanner = !bannerDismissed, onDismissBanner = { bannerDismissed = true })
                } else {
                    LazyColumn(
                        state = listState,
                        modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(18.dp),
                        contentPadding = PaddingValues(top = 18.dp, bottom = 16.dp),
                    ) {
                        items(messages) { m -> if (m.isUser) UserBubble(m) else AssistantMessage(m) }
                        if (loading) item { Thinking() }
                    }
                }
            }
            if (error.isNotBlank()) ErrorNotice(error)
            Composer(input, { input = it }, loading) { model.send(input); input = "" }
            Text(
                "Xedrion can make mistakes. Check important information.",
                color = XMuted2, fontSize = 10.sp, modifier = Modifier.fillMaxWidth().padding(top = 2.dp, bottom = 8.dp),
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
        }
    }
}

@Composable
private fun TopBar(onMenu: () -> Unit, onNewChat: () -> Unit) {
    Column {
        Row(Modifier.fillMaxWidth().height(58.dp).padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBox(Icons.Default.Menu, "Open navigation menu", onMenu, bordered = true)
            Spacer(Modifier.width(10.dp))
            Text("Xedrion", fontSize = 17.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp, color = XInk)
            Spacer(Modifier.width(5.dp))
            Text("AI", fontSize = 10.sp, color = Color555, modifier = Modifier.border(1.dp, Color(0xFFDDDDDD), RoundedCornerShape(5.dp)).padding(horizontal = 5.dp, vertical = 3.dp))
            Spacer(Modifier.weight(1f))
            Box(Modifier.size(7.dp).clip(CircleShape).background(XOnline))
            Spacer(Modifier.width(6.dp))
            Text("Online", fontSize = 10.sp, color = Color555)
            Spacer(Modifier.width(6.dp))
            IconBox(Icons.Default.Edit, "New chat", onNewChat, bordered = false)
        }
        HorizontalDivider(color = XLineSoft)
    }
}

private val Color555 = androidx.compose.ui.graphics.Color(0xFF555555)

@Composable
private fun IconBox(icon: ImageVector, label: String, onClick: () -> Unit, bordered: Boolean) {
    Box(
        Modifier.size(38.dp).clip(RoundedCornerShape(11.dp))
            .then(if (bordered) Modifier.border(1.dp, androidx.compose.ui.graphics.Color(0xFFE2E2E2), RoundedCornerShape(11.dp)) else Modifier)
            .clickable(onClickLabel = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, contentDescription = label, tint = XInk, modifier = Modifier.size(21.dp)) }
}

@Composable
private fun Welcome(showBanner: Boolean, onDismissBanner: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        if (showBanner) {
            SponsoredBanner(onDismissBanner)
            Spacer(Modifier.height(28.dp))
        }
        Text("What can I help you with?", fontSize = 27.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-1.1).sp, color = XInk, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        Spacer(Modifier.height(12.dp))
        Text("AI search and answers for curious minds everywhere.", fontSize = 12.sp, color = XMuted, lineHeight = 19.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
    }
}

@Composable
private fun UserBubble(m: ChatMessage) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
        SelectionContainer {
            Text(
                m.content, fontSize = 14.sp, lineHeight = 22.sp, color = XInk,
                modifier = Modifier.widthIn(max = 320.dp)
                    .background(XBubble, RoundedCornerShape(18.dp, 18.dp, 5.dp, 18.dp))
                    .border(1.dp, XLineSoft, RoundedCornerShape(18.dp, 18.dp, 5.dp, 18.dp))
                    .padding(horizontal = 16.dp, vertical = 13.dp),
            )
        }
    }
}

@Composable
private fun AssistantMessage(m: ChatMessage) {
    val clipboard = LocalClipboardManager.current
    val uri = LocalUriHandler.current
    var copied by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth()) {
        SelectionContainer { RichAnswer(m.content) }
        if (m.sources.isNotEmpty()) {
            Spacer(Modifier.height(16.dp))
            HorizontalDivider(color = androidx.compose.ui.graphics.Color(0xFFEDEDED))
            Spacer(Modifier.height(12.dp))
            Text("Sources", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color555)
            m.sources.forEachIndexed { i, s ->
                Column(Modifier.fillMaxWidth().clickable { runCatching { uri.openUri(s.url) } }.padding(vertical = 8.dp)) {
                    Text("${i + 1}. ${s.title}", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = XLink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(s.url, fontSize = 12.sp, color = XMuted2, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        OutlinedButton(
            onClick = { clipboard.setText(AnnotatedString(m.content)); copied = true },
            shape = RoundedCornerShape(8.dp), border = BorderStroke(1.dp, androidx.compose.ui.graphics.Color(0xFFE1E1E1)),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp), modifier = Modifier.height(30.dp),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = androidx.compose.ui.graphics.Color(0xFF444444)),
        ) { Text(if (copied) "Copied" else "Copy", fontSize = 11.sp) }
    }
}

/** Light Markdown renderer matching the web's answer typography: headings, numbered/bullet lists, bold, inline code, code blocks. */
@Composable
private fun RichAnswer(text: String) {
    val lines = text.replace("\r", "").split("\n")
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        var i = 0
        while (i < lines.size) {
            val raw = lines[i]; val line = raw.trim()
            when {
                line.startsWith("```") -> {
                    val code = StringBuilder(); i++
                    while (i < lines.size && !lines[i].trim().startsWith("```")) { code.appendLine(lines[i]); i++ }
                    Text(code.toString().trimEnd(), fontSize = 12.5.sp, lineHeight = 20.sp, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, color = XInk,
                        modifier = Modifier.fillMaxWidth().background(androidx.compose.ui.graphics.Color(0xFFF7F7F7), RoundedCornerShape(10.dp)).border(1.dp, XLine, RoundedCornerShape(10.dp)).horizontalScrollSafe().padding(12.dp))
                }
                line.isEmpty() -> {}
                line.startsWith("#") -> Text(inline(line.trimStart('#').trim()), fontSize = 16.sp, fontWeight = FontWeight.Bold, color = XInk, lineHeight = 22.sp, modifier = Modifier.padding(top = 8.dp))
                Regex("^\\d+[.)]\\s+.*").matches(line) -> {
                    val num = line.substringBefore(' ')
                    Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                        Text(num, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = XInk, modifier = Modifier.background(XBubble, RoundedCornerShape(7.dp)).border(1.dp, androidx.compose.ui.graphics.Color(0xFFDEDEDE), RoundedCornerShape(7.dp)).padding(horizontal = 6.dp, vertical = 2.dp))
                        Text(inline(line.substringAfter(' ')), fontSize = 15.sp, lineHeight = 25.sp, color = XInkSoft)
                    }
                }
                line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ") -> Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    Text("•", fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, color = androidx.compose.ui.graphics.Color(0xFF444444))
                    Text(inline(line.drop(2)), fontSize = 15.sp, lineHeight = 25.sp, color = XInkSoft)
                }
                line.startsWith(">") -> Text(inline(line.trimStart('>').trim()), fontSize = 14.sp, color = Color555, modifier = Modifier.fillMaxWidth().background(androidx.compose.ui.graphics.Color(0xFFF8F8F8), RoundedCornerShape(0.dp, 8.dp, 8.dp, 0.dp)).padding(horizontal = 14.dp, vertical = 9.dp))
                else -> Text(inline(line), fontSize = 15.sp, lineHeight = 26.sp, color = XInkSoft)
            }
            i++
        }
    }
}

private fun Modifier.horizontalScrollSafe(): Modifier = this

private fun inline(s: String): AnnotatedString = buildAnnotatedString {
    val clean = s.replace(Regex("\\[(.+?)]\\(https?://[^)]+\\)"), "$1").replace(Regex("\\[(\\d{1,2})]"), "")
    var i = 0
    while (i < clean.length) {
        when {
            clean.startsWith("**", i) -> { val e = clean.indexOf("**", i + 2); if (e > 0) { withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = XInk)) { append(clean.substring(i + 2, e)) }; i = e + 2 } else { append(clean[i]); i++ } }
            clean[i] == '`' -> { val e = clean.indexOf('`', i + 1); if (e > 0) { withStyle(SpanStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, background = XBubble, fontSize = 13.sp)) { append(clean.substring(i + 1, e)) }; i = e + 1 } else { append(clean[i]); i++ } }
            else -> { append(clean[i]); i++ }
        }
    }
}

@Composable
private fun Thinking() {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 6.dp)) {
        CircularProgressIndicator(modifier = Modifier.size(15.dp), strokeWidth = 2.dp, color = XInk, trackColor = androidx.compose.ui.graphics.Color(0xFFDDDDDD))
        Spacer(Modifier.width(10.dp))
        Text("Xedrion is thinking…", fontSize = 13.sp, color = androidx.compose.ui.graphics.Color(0xFF555555))
    }
}

@Composable
private fun ErrorNotice(message: String) {
    Column(Modifier.padding(horizontal = 14.dp, vertical = 6.dp).fillMaxWidth().background(XErrorBg, RoundedCornerShape(14.dp)).border(1.dp, XErrorLine, RoundedCornerShape(14.dp)).padding(14.dp)) {
        Text("Search did not finish", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = XErrorInk)
        Text(message, fontSize = 13.sp, color = androidx.compose.ui.graphics.Color(0xFF733333), lineHeight = 20.sp, modifier = Modifier.padding(top = 5.dp))
    }
}

@Composable
private fun Composer(value: String, onChange: (String) -> Unit, loading: Boolean, onSend: () -> Unit) {
    val canSend = value.isNotBlank() && !loading
    Column(
        Modifier.padding(horizontal = 12.dp, vertical = 8.dp).fillMaxWidth()
            .background(XBg, RoundedCornerShape(22.dp)).border(1.dp, XComposerLine, RoundedCornerShape(22.dp))
            .padding(start = 16.dp, end = 12.dp, top = 13.dp, bottom = 10.dp),
    ) {
        Box(Modifier.fillMaxWidth().heightIn(min = 48.dp, max = 180.dp)) {
            if (value.isEmpty()) Text("Ask Xedrion anything…", fontSize = 14.sp, color = androidx.compose.ui.graphics.Color(0xFF858585))
            BasicTextField(value, onChange, textStyle = TextStyle(fontSize = 14.sp, lineHeight = 22.sp, color = XInk), cursorBrush = SolidColor(XInk), modifier = Modifier.fillMaxWidth())
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Spacer(Modifier.weight(1f))
            Box(
                Modifier.size(34.dp).clip(CircleShape).background(if (canSend) XInk else XDisabled).clickable(enabled = canSend, onClick = onSend),
                contentAlignment = Alignment.Center,
            ) {
                if (loading) CircularProgressIndicator(modifier = Modifier.size(15.dp), strokeWidth = 2.dp, color = XInk, trackColor = androidx.compose.ui.graphics.Color(0xFFDDDDDD))
                else SendArrow(if (canSend) XBg else XDisabledInk)
            }
        }
    }
}

@Composable
private fun SideMenu(email: String, history: List<com.xedrion.ai.data.models.ChatSummary>, historyNote: String, activeChatId: String?, onOpenChat: (String) -> Unit, onDeleteChat: (String) -> Unit, onClose: () -> Unit, onNewChat: () -> Unit, onAccount: () -> Unit, onSignOut: () -> Unit) {
    ModalDrawerSheet(drawerContainerColor = XBg, drawerShape = RoundedCornerShape(0.dp), modifier = Modifier.width(310.dp)) {
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(horizontal = 12.dp, vertical = 14.dp)) {
            Row(Modifier.fillMaxWidth().height(44.dp).padding(horizontal = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Xedrion", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = XInk)
                Spacer(Modifier.weight(1f))
                Icon(Icons.Default.Close, contentDescription = "Close menu", tint = Color555, modifier = Modifier.clip(RoundedCornerShape(7.dp)).clickable(onClick = onClose).padding(6.dp).size(20.dp))
            }
            MenuItem(Icons.Default.Add, "New chat", primary = true, onClick = onNewChat)
            MenuItem(Icons.Default.Search, "Search", selected = true, onClick = onClose)
            Text("WORKSPACE", fontSize = 9.sp, letterSpacing = 1.2.sp, color = XMuted2, modifier = Modifier.padding(start = 10.dp, top = 20.dp, bottom = 7.dp))
            MenuItem(Icons.Default.Person, "Account", onClick = onAccount)
            HorizontalDivider(color = XLineSoft, modifier = Modifier.padding(top = 12.dp, start = 5.dp, end = 5.dp))
            Text("CHAT HISTORY", fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.5.sp, color = androidx.compose.ui.graphics.Color(0xFF333333), modifier = Modifier.padding(start = 10.dp, top = 15.dp))
            Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(top = 6.dp)) {
                if (history.isEmpty()) {
                    Text(historyNote.ifBlank { "No saved chats yet. Ask a question to start one." }, fontSize = 11.sp, lineHeight = 18.sp, color = XMuted2, modifier = Modifier.padding(start = 10.dp, top = 6.dp, end = 10.dp))
                }
                history.forEach { chat ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(9.dp)).background(if (chat.id == activeChatId) XHover else XBg).clickable { onOpenChat(chat.id) }.padding(start = 10.dp, top = 2.dp, bottom = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(chat.title, fontSize = 13.sp, color = androidx.compose.ui.graphics.Color(0xFF333333), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(vertical = 10.dp))
                        Icon(Icons.Default.Close, contentDescription = "Delete chat", tint = XMuted2, modifier = Modifier.clip(CircleShape).clickable { onDeleteChat(chat.id) }.padding(8.dp).size(16.dp))
                    }
                }
            }
            HorizontalDivider(color = XLineSoft)
            Row(Modifier.padding(horizontal = 8.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(30.dp).clip(CircleShape).background(androidx.compose.ui.graphics.Color(0xFFEDEDED)), contentAlignment = Alignment.Center) {
                    Text(email.firstOrNull()?.uppercase() ?: "•", fontSize = 12.sp, color = XInk)
                }
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(if (email.isNotBlank()) "Signed in" else "Guest", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = XInk)
                    Text(email.ifBlank { "Sign in to save chats" }, fontSize = 10.sp, color = XMuted2, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Text("Sign out", fontSize = 11.sp, color = XDanger, modifier = Modifier.clip(RoundedCornerShape(7.dp)).clickable(onClick = onSignOut).padding(8.dp))
            }
        }
    }
}

@Composable
private fun MenuItem(icon: ImageVector, label: String, primary: Boolean = false, selected: Boolean = false, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = if (primary) 4.dp else 0.dp).clip(RoundedCornerShape(9.dp))
            .background(if (selected) XHover else XBg)
            .then(if (primary) Modifier.border(1.dp, androidx.compose.ui.graphics.Color(0xFFDDDDDD), RoundedCornerShape(9.dp)) else Modifier)
            .clickable(onClick = onClick).padding(horizontal = 10.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = Color555, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(12.dp))
        Text(label, fontSize = 13.sp, color = androidx.compose.ui.graphics.Color(0xFF333333))
    }
}

/** Up arrow drawn with strokes, so it looks identical on every phone (font glyphs like "↑" render wrongly on some devices). */
@Composable
private fun SendArrow(color: androidx.compose.ui.graphics.Color) {
    Canvas(Modifier.size(18.dp)) {
        val w = size.width; val h = size.height; val sw = w * 0.13f
        val cx = w / 2f
        drawLine(color, Offset(cx, h * 0.86f), Offset(cx, h * 0.16f), strokeWidth = sw, cap = StrokeCap.Round)
        drawLine(color, Offset(w * 0.2f, h * 0.42f), Offset(cx, h * 0.14f), strokeWidth = sw, cap = StrokeCap.Round)
        drawLine(color, Offset(w * 0.8f, h * 0.42f), Offset(cx, h * 0.14f), strokeWidth = sw, cap = StrokeCap.Round)
    }
}

/** Same "Sponsored" placement the website shows on an empty chat. Real ads need an AdMob unit (see notes). */
@Composable
private fun SponsoredBanner(onDismiss: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(androidx.compose.ui.graphics.Color(0xFFFAFAFA), RoundedCornerShape(12.dp)).border(1.dp, androidx.compose.ui.graphics.Color(0xFFE4E4E4), RoundedCornerShape(12.dp)).padding(start = 15.dp, top = 13.dp, bottom = 13.dp, end = 8.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Column(Modifier.weight(1f)) {
            Text("Sponsored", fontSize = 10.sp, color = XMuted2, modifier = Modifier.border(1.dp, XLine, RoundedCornerShape(5.dp)).padding(horizontal = 5.dp, vertical = 2.dp))
            Text("Support free AI search", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = androidx.compose.ui.graphics.Color(0xFF222222), modifier = Modifier.padding(top = 6.dp))
            Text("Explore partner offers while keeping your AI chat available.", fontSize = 11.sp, lineHeight = 17.sp, color = XMuted, modifier = Modifier.padding(top = 3.dp))
        }
        Icon(Icons.Default.Close, contentDescription = "Dismiss sponsored banner", tint = XMuted2, modifier = Modifier.clip(CircleShape).clickable(onClick = onDismiss).padding(8.dp).size(16.dp))
    }
}
