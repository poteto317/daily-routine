package io.github.poteto317.dailyroutine.auth

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.ui.DailyTheme
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class LoginUiTest {
    @get:Rule val ui = createComposeRule()

    @Test fun registrationSwitchMaintainsUserNameAndRequiresPassword() {
        var request: Credentials? = null
        ui.setContent { DailyTheme("light") { LoginScreen(true, false, null, { request = it }, {}) } }
        ui.onNodeWithText("新規アカウントを作成").performScrollTo().performClick()
        ui.onNodeWithText("メールアドレス").performTextInput("one@example.com")
        ui.onNodeWithText("アカウント作成").performScrollTo().performClick()
        assertNull(request)
        ui.onNodeWithText("パスワード").performScrollTo().performTextInput("abcdef")
        ui.onNodeWithText("アカウント作成").performScrollTo().performClick()
        assertTrue(request?.register == true)
        assertEquals("one@example.com", request?.email)
    }

    @Test fun missingConfigDoesNotOfferLocalAuth() {
        ui.setContent { DailyTheme("dark") { LoginScreen(false, false, null, {}, {}) } }
        ui.onNodeWithText("匿名でログイン").assertIsNotEnabled()
        ui.onNodeWithText("テストアカウントでログイン").assertDoesNotExist()
    }
}
