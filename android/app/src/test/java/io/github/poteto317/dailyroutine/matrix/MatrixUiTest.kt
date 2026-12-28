package io.github.poteto317.dailyroutine.matrix

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class MatrixUiTest {
    @get:Rule val ui = createComposeRule()

    @Test fun noteStaysOpenUntilSavedAndCanBeRetriedAfterFailure() {
        val row = MatrixRow(json(
            "id" to "1", "label" to "項目", "note" to "", "pc" to "unchecked", "sp" to "unchecked",
        ), null)
        var succeed = false
        var complete: (() -> Unit)? = null
        val session = object : Session by FakeSession() {
            override fun saveLocal(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
                if (!succeed) return onFailed("容量が足りません。")
                complete = { local.change(); onSaved() }
            }
        }
        ui.setContent { DailyTheme("light") { MatrixEntry(session, row) } }
        ui.onNodeWithText("メモ").performClick()
        ui.onNode(hasSetTextAction()).performTextReplacement("再確認")
        ui.onNodeWithText("保存").performClick()
        ui.onNodeWithText("容量が足りません。").assertExists()
        ui.onNodeWithText("再確認").assertExists()
        ui.runOnIdle { assertEquals(0, session.local.length()); succeed = true }
        ui.onNodeWithText("保存").performClick()
        ui.onNodeWithText("保存").assertIsNotEnabled()
        ui.runOnIdle { requireNotNull(complete).invoke() }
        ui.onNodeWithText("保存").assertDoesNotExist()
        ui.runOnIdle { assertTrue(session.local.toString().contains("再確認")) }
    }
}
