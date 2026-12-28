package io.github.poteto317.dailyroutine.shell

import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.poteto317.dailyroutine.R
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.sync.LocalSync
import io.github.poteto317.dailyroutine.sync.syncedVersion
import io.github.poteto317.dailyroutine.ui.*
import kotlinx.coroutines.launch

private val subPages = mapOf(
    "exercises" to "運動種目の管理",
    "notifications" to "通知設定",
    "api-key" to "API キー管理",
    "location" to "天気の地域設定",
    "train" to "電車の遅延設定",
)

private class Navigation(
    private val source: SessionView,
    val go: (String) -> Unit,
    val pop: () -> Unit,
) : Session, SessionView by source {
    override fun navigate(page: String) { if (source.isCurrent()) go(page) }
    override fun back() { if (source.isCurrent()) pop() }
}

@Composable
internal fun AppShell(
    s: SessionView,
    onLogout: () -> Unit,
    onOpen: (String) -> Unit,
    content: @Composable (String, Session) -> Unit,
) {
    val drawer = rememberDrawerState(DrawerValue.Closed)
    val dispatcher = LocalOnBackPressedDispatcherOwner.current?.onBackPressedDispatcher
    val scope = rememberCoroutineScope()
    var path by rememberSaveable { mutableStateOf(listOf("home")) }
    val homeState = rememberSaveableStateHolder()
    var logout by remember { mutableStateOf(false) }
    val menu = remember(s.data, s.isAdmin) { menuItems(s) }
    val route = path.lastOrNull() ?: "home"
    val privileged = route == "account-admin" || route == "test-matrix"
    val page = if (privileged && !s.isAdmin) "home" else route
    val title = menu.find { it.id == page }?.label ?: subPages[page] ?: when {
        page == "sync-management" -> "同期"
        page.startsWith("todo-list-") -> "Todoリスト"
        else -> "デイリールーティン"
    }
    fun closeMenu() { scope.launch { drawer.close() } }
    fun show(next: String, replace: Boolean = false) {
        if (!s.isCurrent()) return
        path = when {
            next == "home" -> listOf("home")
            replace -> listOf("home", next)
            next in path -> path.take(path.indexOf(next) + 1)
            else -> path + next
        }
        onOpen(next)
    }
    fun back() {
        if (path.size > 1) path = path.dropLast(1)
    }
    val actions = remember(s) { Navigation(s, { show(it) }, { back() }) }
    LaunchedEffect(s.isAdmin, route) { if (page != route) show("home") }
    BackHandler(drawer.isOpen || path.size > 1) {
        if (drawer.isOpen) closeMenu() else back()
    }
    ModalNavigationDrawer(
        drawerState = drawer,
        gesturesEnabled = drawer.isOpen,
        drawerContent = {
            ModalDrawerSheet(modifier = Modifier.fillMaxWidth(0.88f).widthIn(max = 388.dp)) {
                Identity(s)
                HorizontalDivider()
                LazyColumn(Modifier.weight(1f).testTag("main-menu"), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp)) {
                    items(menu, key = { it.id }) { item ->
                        if (item.id == "settings") HorizontalDivider(Modifier.padding(vertical = 8.dp))
                        NavigationDrawerItem(
                            label = { Text(item.label, maxLines = 2, overflow = TextOverflow.Ellipsis) },
                            selected = page == item.id,
                            icon = { Symbol(item.id) },
                            onClick = { closeMenu(); show(item.id, replace = true) },
                        )
                    }
                }
                HorizontalDivider()
                TextButton(
                    onClick = { closeMenu(); logout = true },
                    modifier = Modifier.padding(8.dp).fillMaxWidth(),
                ) { Text("ログアウト") }
            }
        },
    ) {
        Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding().imePadding()) {
            AppBar(title, page, { scope.launch { drawer.open() } }, {
                if (dispatcher == null) back() else dispatcher.onBackPressed()
            }) { show("sync-management") }
            Box(Modifier.weight(1f).fillMaxWidth()) {
                if (page == "home") homeState.SaveableStateProvider("home") { content(page, actions) }
                else key(page) { content(page, actions) }
            }
        }
    }
    if (logout) Confirm(
        "ログアウトしますか？",
        when {
            s.isAnonymous -> "ログアウトすると、この匿名アカウントには戻れません。必要な記録は設定から書き出してください。"
            LocalSync.current?.profile?.dirty == true -> "この端末には未送信の編集があります。同じアカウントで再びログインすると続けられます。"
            else -> "この端末には同じアカウント用の記録が残ります。"
        },
        { logout = false },
    ) { logout = false; onLogout() }
}

@Composable
private fun Identity(s: SessionView) {
    Row(
        Modifier.fillMaxWidth().padding(20.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Image(painterResource(R.drawable.launcher_foreground), null, Modifier.size(46.dp).clip(MaterialTheme.shapes.medium))
        Column(Modifier.weight(1f)) {
            Text("デイリールーティン", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(
                s.email ?: "匿名アカウント", maxLines = 1, overflow = TextOverflow.Ellipsis,
                color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

@Composable
private fun AppBar(title: String, page: String, open: () -> Unit, back: () -> Unit, sync: () -> Unit) {
    val binding = LocalSync.current
    val status = binding?.engine?.state?.collectAsStateWithLifecycle()?.value
    val dirty = binding?.profile?.dirty == true
    val changed = status?.checked == true && binding.profile.syncedVersion != status.remote
    val colors = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().padding(start = 6.dp, end = 12.dp, top = 5.dp, bottom = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (page != "home") IconButton(
            onClick = back, modifier = Modifier.semantics { contentDescription = "戻る" },
        ) { Symbol("back") }
        IconButton(
            onClick = open, modifier = Modifier.semantics { contentDescription = "メニューを開く" },
        ) { Symbol("menu", colors.primary) }
        Text(
            title, modifier = Modifier.weight(1f).padding(horizontal = 4.dp), style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis,
        )
        if (page != "sync-management") {
            TextButton(onClick = sync) {
                if (status?.busy == true) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                else BadgedBox(badge = {
                    if (dirty || changed) Badge(containerColor = if (dirty) colors.tertiary else colors.secondary)
                }) { Symbol("sync") }
                Spacer(Modifier.width(8.dp))
                Text("同期")
            }
        }
    }
}
