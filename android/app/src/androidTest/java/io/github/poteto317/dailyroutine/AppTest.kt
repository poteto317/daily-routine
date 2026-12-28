package io.github.poteto317.dailyroutine

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import io.github.poteto317.dailyroutine.ui.*
import java.time.LocalDate
import org.junit.Rule
import org.junit.Test

class AppTest {
    @get:Rule val ui = createComposeRule()

    @Test fun formAndDateCanBeUsedWithConfirmation() {
        ui.setContent {
            DailyTheme("auto") {
                var name by remember { mutableStateOf("") }
                var confirm by remember { mutableStateOf(false) }
                var day by remember { mutableStateOf(LocalDate.of(2026, 12, 27)) }
                Page {
                    DateBar(day) { day = it }
                    Panel("記録") {
                        Field("内容", name, { name = it })
                        Action("確認", name.isNotBlank()) { confirm = true }
                        Caption(day.toString())
                    }
                }
                if (confirm) Confirm("内容の確認", name, { confirm = false }) { confirm = false }
            }
        }
        ui.onNodeWithText("内容").performTextInput("native test")
        ui.onNodeWithText("確認").performScrollTo().performClick()
        ui.onNodeWithText("内容の確認").assertIsDisplayed()
        ui.onNodeWithText("キャンセル").performClick()
        ui.onNodeWithText("2026-12-27").performScrollTo().assertIsDisplayed()
    }
}
