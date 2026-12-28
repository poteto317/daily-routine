package io.github.poteto317.dailyroutine.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import io.github.poteto317.dailyroutine.BuildConfig
import io.github.poteto317.dailyroutine.core.Session

@Composable
fun AdminScreen(s: Session) = key(s.uid) { AdminPage(s) }

@Composable
fun ReportScreen(s: Session) = key(s.uid) {
    ReportPage(s, BuildConfig.BUG_REPORT_IMAGES_ENABLED, s::sendReport)
}

@Composable
fun ApiKeyScreen(s: Session) = key(s.uid) { ApiKeyPage(s) }
