package io.github.poteto317.dailyroutine

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import org.junit.Rule
import org.junit.Test

/** デバッグ版の起動では本番の認証先がないことも検証する。 */
class StartupTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()

    @Test fun activityRecreationRetainsLoginScreen() {
        ui.onNodeWithText("デイリールーティン").assertIsDisplayed()
        ui.onNodeWithText("匿名でログイン").assertIsNotEnabled()
        ui.activityRule.scenario.recreate()
        ui.onNodeWithText("メールアドレス").assertExists()
        ui.onNodeWithText("パスワード").assertExists()
        ui.onNodeWithText("今日の進捗").assertDoesNotExist()
    }
}
