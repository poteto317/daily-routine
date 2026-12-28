package io.github.poteto317.dailyroutine

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.poteto317.dailyroutine.auth.LoginScreen
import io.github.poteto317.dailyroutine.core.obj
import io.github.poteto317.dailyroutine.shell.*
import io.github.poteto317.dailyroutine.sync.LocalSync
import io.github.poteto317.dailyroutine.sync.SyncBinding
import io.github.poteto317.dailyroutine.ui.*

class MainActivity : ComponentActivity() {
    private val model by viewModels<AppModel> { AppModel.factory(application, Device(application)) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val state by model.state.collectAsStateWithLifecycle()
            DailyTheme(state.profile?.data?.obj("settings")?.optString("theme") ?: "auto") {
                val light = MaterialTheme.colorScheme.background.luminance() > .5f
                SideEffect {
                    WindowCompat.getInsetsController(window, window.decorView).apply {
                        isAppearanceLightStatusBars = light
                        isAppearanceLightNavigationBars = light
                    }
                }
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    key(state.id) { DailyApp(model, state) }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        model.foreground(true)
    }

    override fun onPause() {
        model.foreground(false)
        super.onPause()
    }
}

@Composable
private fun DailyApp(model: AppModel, state: AppState) {
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(model) {
        model.messages.collect { notice ->
            if (notice.id == state.id) snackbar.showSnackbar(notice.message)
        }
    }
    Box(Modifier.fillMaxSize()) {
        val session = model.session(state)
        when {
            state.user == null -> LoginScreen(model.available, state.busy, state.error, model::login) { model.login(null) }
            state.error != null -> Box(Modifier.safeDrawingPadding().padding(16.dp).align(Alignment.Center)) {
                Panel("記録を開けません") {
                    Text(state.error)
                    Actions {
                        Action("再読み込み", onClick = model::retry)
                        Secondary("ログアウト", onClick = model::logout)
                    }
                }
            }
            session != null && state.profile != null && state.sync != null -> {
                CompositionLocalProvider(LocalSync provides SyncBinding(state.sync, state.profile)) {
                    AppShell(session, model::logout, model::pageOpened) { page, s -> AppPage(page, s) }
                }
            }
            else -> CircularProgressIndicator(Modifier.align(Alignment.Center))
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).safeDrawingPadding().imePadding())
    }
}
