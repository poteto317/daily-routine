package io.github.poteto317.dailyroutine.settings

import androidx.compose.runtime.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import java.time.LocalDateTime
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class SettingsUiTest {
    @get:Rule val ui = createComposeRule()

    @Test fun showsInstalledVersionAndLetsUsersChooseGroups() {
        ui.setContent { DailyTheme("light") { SettingsScreen(Preview()) } }
        ui.onNodeWithText("更新を確認").assertIsDisplayed()
        ui.onNodeWithText("バックアップ").performScrollTo().performClick()
        ui.onNodeWithText("すべて解除").performScrollTo().performClick()
        ui.onNodeWithText("JSON を保存").assertDoesNotExist()
        ui.onNodeWithText("ルーティン").performScrollTo().performClick()
        ui.onNodeWithText("JSON を保存").performScrollTo().assertIsDisplayed()
    }

    @Test fun switchingThemeAndVisibilityDoesNotChangeOtherPreferences() {
        val preview = Preview()
        ui.setContent { DailyTheme("light") { SettingsScreen(preview) } }
        ui.onNodeWithText("ダーク").performScrollTo().performClick()
        ui.onNodeWithText("機能の表示").performScrollTo().performClick()
        ui.onNodeWithText("食事記録").performScrollTo().performClick()
        ui.runOnIdle {
            val settings = preview.data.obj("settings")
            assertEquals("dark", settings.getString("theme"))
            assertFalse(settings.obj("visibleFeatures").getBoolean("meal"))
        }
    }
}

private class Preview : Session {
    override var data by mutableStateOf(emptyPayload())
    override val local = JSONObject()
    override val uid = "preview"
    override val email: String? = null
    override val isAnonymous = false
    override val isAdmin = false
    override val now: LocalDateTime = LocalDateTime.of(2026, 12, 28, 9, 0)
    override fun editBoth(change: (JSONObject, JSONObject) -> Unit) { data = data.copyJson().also { change(it, local) } }
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        data = data.copyJson().apply(change)
        onSaved()
    }
    override fun isCurrent() = true
    override fun navigate(page: String) {}
    override fun back() {}
    override fun message(text: String) {}
}
