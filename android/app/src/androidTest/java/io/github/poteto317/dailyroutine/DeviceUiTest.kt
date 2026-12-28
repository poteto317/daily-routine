package io.github.poteto317.dailyroutine

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.unit.Density
import androidx.test.core.app.ApplicationProvider
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.shell.AppShell
import io.github.poteto317.dailyroutine.ui.DailyTheme
import java.time.LocalDateTime
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test

class DeviceUiTest {
    @get:Rule val ui = createComposeRule()

    private fun show(s: TestSession, scale: Float) = ui.setContent {
        CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, scale)) {
            DailyTheme("dark") {
                AppShell(s, {}, {}) { page, session -> AppPage(page, session) }
            }
        }
    }

    @Test fun addAndReadRoutineThenReturnFromCalendar() {
        val s = TestSession()
        show(s, 1f)
        ui.onNodeWithContentDescription("ルーティンを追加").performScrollTo().performClick()
        ui.onNodeWithText("タイトル").performScrollTo().performTextInput("Morning")
        ui.onNodeWithText("追加").performClick()
        ui.onNodeWithText("Morning").performScrollTo().assertIsDisplayed()
        ui.onNodeWithContentDescription("メニューを開く").performClick()
        ui.onNodeWithTag("main-menu").performScrollToNode(hasText("達成カレンダー"))
        ui.onNodeWithText("達成カレンダー").performClick()
        ui.onNodeWithText("2026年12月").assertIsDisplayed()
        ui.onNodeWithContentDescription("戻る").performClick()
        ui.onNodeWithText("Morning").performScrollTo().assertIsDisplayed()
        ui.runOnIdle { assertEquals(1, s.data.arr("routines").length()) }
    }

    @Test fun largeTypeAndNotificationStateWithoutChangingDevicePermissions() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val permission = Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        val allowed = permission &&
            context.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() == true
        show(TestSession(), 1.45f)
        ui.onNodeWithContentDescription("メニューを開く").performClick()
        ui.onNodeWithTag("main-menu").performScrollToNode(hasText("設定"))
        ui.onNodeWithText("設定").performClick()
        ui.onNodeWithText("通知設定").performScrollTo().performClick()
        if (allowed) {
            ui.onNodeWithText("通知を許可済み").performScrollTo().assertIsDisplayed()
        } else {
            ui.onNodeWithText("通知はオフです").performScrollTo().assertIsDisplayed()
            ui.onNodeWithText("通知テスト").assertIsNotEnabled()
        }
        ui.onNodeWithContentDescription("戻る").performClick()
        ui.onNodeWithText("更新を確認").performScrollTo().assertIsDisplayed()
    }
}

private class TestSession : Session {
    private var profile by mutableStateOf(Profile.initial())
    override val data get() = profile.data
    override val local get() = profile.local
    override val now = LocalDateTime.of(2026, 12, 28, 7, 30)
    override val uid = "local-device-test"
    override val email = "device@example.com"
    override val isAdmin = false
    override val isAnonymous = false
    override fun isCurrent() = true
    override fun editBoth(change: (JSONObject, JSONObject) -> Unit) {
        profile = profile.edit(1, change)
    }
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        edit(change)
        onSaved()
    }
    override fun message(text: String) = Unit
    override fun navigate(page: String) = Unit
    override fun back() = Unit
}
