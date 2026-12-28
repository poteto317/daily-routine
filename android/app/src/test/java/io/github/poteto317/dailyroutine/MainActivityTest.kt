package io.github.poteto317.dailyroutine

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class MainActivityTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()

    @Test fun noProductionCredentialsInDebugAndActivityRecreationKeepsLogin() {
        ui.onNodeWithText("デイリールーティン").assertIsDisplayed()
        ui.onNodeWithText("匿名でログイン").assertIsNotEnabled()
        ui.activityRule.scenario.recreate()
        ui.onNodeWithText("メールアドレス").assertExists()
        ui.onNodeWithText("今日の進捗").assertDoesNotExist()
    }
}
