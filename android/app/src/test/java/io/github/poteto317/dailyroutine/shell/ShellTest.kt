package io.github.poteto317.dailyroutine.shell

import androidx.compose.material3.Text
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class ShellTest {
    @get:Rule val ui = createComposeRule()

    @Test fun menuSelectsFeatureAndBackReturnsToHome() {
        ui.setContent {
            DailyTheme("light") {
                AppShell(FakeSession(), {}, {}) { route, _ -> Text("表示中 " + route) }
            }
        }
        ui.onNodeWithText("表示中 home").assertIsDisplayed()
        ui.onNodeWithContentDescription("メニューを開く").performClick()
        ui.onNodeWithText("ジャーナル").performClick()
        ui.onNodeWithText("表示中 journal").assertIsDisplayed()
        ui.onNodeWithContentDescription("戻る").performClick()
        ui.onNodeWithText("表示中 home").assertIsDisplayed()
    }

    @Test fun syncButtonAndLogoutConfirmationAreAccessible() {
        ui.setContent {
            DailyTheme("dark") {
                AppShell(FakeSession(), {}, {}) { route, _ -> Text("表示中 " + route) }
            }
        }
        ui.onNodeWithText("同期").performClick()
        ui.onNodeWithText("表示中 sync-management").assertIsDisplayed()
        ui.onNodeWithContentDescription("戻る").performClick()
        ui.onNodeWithContentDescription("メニューを開く").performClick()
        ui.onNodeWithText("ログアウト").performClick()
        ui.onNodeWithText("キャンセル").performClick()
        ui.onNodeWithText("表示中 home").assertIsDisplayed()
    }
}
