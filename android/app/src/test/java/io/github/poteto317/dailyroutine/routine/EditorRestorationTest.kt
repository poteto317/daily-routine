package io.github.poteto317.dailyroutine.routine

import android.os.Parcel
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.LocalSaveableStateRegistry
import androidx.compose.runtime.saveable.SaveableStateRegistry
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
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
@Config(sdk = [35], qualifiers = "ja-w390dp-h810dp")
class EditorRestorationTest {
    @get:Rule val ui = createComposeRule()
    private val session = object : Session by FakeSession() {
        override var data by mutableStateOf(emptyPayload())
        var finish: (() -> Unit)? = null
        override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
            val updated = data.copyJson().apply(change)
            finish = { data = updated; onSaved() }
        }
    }
    private fun seed() {
        saveRoutine(session.data, session.today, RoutineDraft(title = "散歩", days = setOf(1)))
    }

    @Test fun pendingPresetCreationCannotBeSubmittedAgainAfterRotation() {
        seed()
        val tester = StateRestorationTester(ui)
        var closed = 0
        tester.setContent {
            DailyTheme("light") {
                PresetEditor(session, schedule(session.data, session.today), null) { closed++ }
            }
        }
        ui.onNodeWithText("プリセット名").performTextInput("朝")
        ui.onNodeWithContentDescription("月曜日").performScrollTo().performClick()
        ui.onNodeWithText("プリセットを作成").performClick()
        ui.runOnIdle { assertNotNull(session.finish) }
        tester.emulateSavedInstanceStateRestore()
        ui.runOnIdle { requireNotNull(session.finish).invoke() }
        ui.onNodeWithText("プリセットを作成").assertIsNotEnabled()
        ui.onNodeWithText("キャンセル").assertIsEnabled()
        assertEquals(1, closed)
        assertEquals("朝", session.data.objects("presets").single().string("name"))
    }

    private fun replacement() {
        ui.onNodeWithText("曜日に適用").performScrollTo().performClick()
        ui.onNodeWithContentDescription("月曜日").performScrollTo().performClick()
        ui.onNodeWithText("置き換える内容を確認").performClick()
        ui.onNodeWithText("予定を置き換えますか？").assertExists()
    }

    @Test fun largeSourceRecordsAreNotCopiedIntoInstanceState() {
        seed()
        savePreset(session.data, session.today, "朝", "", 1)
        val payload = "大".repeat(180_000)
        session.data.objects("routines").single().put("future", payload)
        session.data.objects("presets").single().put("future", payload)
        val registry = SaveableStateRegistry(null) { true }
        ui.setContent {
            CompositionLocalProvider(LocalSaveableStateRegistry provides registry) {
                DailyTheme("light") { PresetContent(session) }
            }
        }
        replacement()
        ui.runOnIdle {
            val parcel = Parcel.obtain()
            try {
                parcel.writeMap(registry.performSave())
                assertTrue("保存サイズ ${parcel.dataSize()} bytes", parcel.dataSize() in 1..32_768)
            } finally {
                parcel.recycle()
            }
        }
    }

    @Test fun deletingARoutineRequiresTheSameGroupOnRestore() {
        seed()
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { HomeScreen(session) } }
        ui.onNodeWithContentDescription("「散歩」を削除").performScrollTo().performClick()
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("1件を削除").assertExists()
        session.data.objects("routines").single().put("title", "新しい予定")
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("1件を削除").assertDoesNotExist()
        ui.onNodeWithText("内容が変更されました").assertExists()
        assertNull(session.finish)
    }

    @Test fun replacedPresetRequiresAnotherReviewAfterRotation() {
        seed()
        savePreset(session.data, session.today, "朝", "", 1)
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { PresetContent(session) } }
        replacement()
        session.data.objects("presets").single().put("name", "朝の変更")
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("実行する").assertDoesNotExist()
        ui.onNodeWithText("内容が変更されました").assertExists()
        ui.onNodeWithText("閉じる").performClick()
        ui.onNodeWithText("朝の変更").assertExists()
        assertNull(session.finish)
    }

    @Test fun alteredTargetRequiresAnotherReviewAfterRotation() {
        seed()
        savePreset(session.data, session.today, "朝", "", 1)
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { PresetContent(session) } }
        replacement()
        session.data.objects("routines").single().put("title", "別の予定")
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("実行する").assertDoesNotExist()
        ui.onNodeWithText("内容が変更されました").assertExists()
        assertNull(session.finish)
        assertEquals("別の予定", session.data.objects("routines").single().string("title"))
    }
}
