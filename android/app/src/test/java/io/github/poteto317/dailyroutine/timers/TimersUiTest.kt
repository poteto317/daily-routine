package io.github.poteto317.dailyroutine.timers

import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.unit.Density
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.notifications.NotificationsScreen
import io.github.poteto317.dailyroutine.notifications.ROUTINE_ALERTS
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
class TimersUiTest {
    @get:Rule val ui = createComposeRule()
    private val s = TimerSession()
    private fun tap(text: String) = ui.onNodeWithText(text).performScrollTo().performClick()
    private fun field(label: String, value: String) =
        ui.onNodeWithText(label).performScrollTo().performTextReplacement(value)

    @Test fun pauseResumeSkipAndResetInLightTheme() {
        ui.setContent { DailyTheme("light") { PomodoroScreen(s) } }
        ui.onNodeWithText("25:00").assertIsDisplayed()
        tap("スタート")
        ui.runOnIdle { s.clock = s.now.plusSeconds(62) }
        tap("一時停止")
        ui.onNodeWithText("23:58").assertIsDisplayed()
        tap("再開")
        tap("休憩へ")
        ui.onNodeWithText("05:00").assertIsDisplayed()
        tap("リセット")
        ui.onNodeWithText("25:00").assertIsDisplayed()
        tap("終了音")
        ui.runOnIdle {
            assertFalse(s.local.getBoolean(TIMER_SOUND))
            assertEquals(0, s.data.obj("pomodoroHistory").length())
        }
        tap("時間を変更")
        ui.runOnIdle { assertEquals("settings", s.route) }
    }

    @Test fun visibleTimerCompletesOnceAndDoesNotStartTheBreakItself() {
        s.edit { obj("settings").put("pomodoroFocusMinutes", 1) }
        s.editLocal { put(TIMER_SOUND, false) }
        ui.setContent { DailyTheme("dark") { PomodoroScreen(s) } }
        tap("スタート")
        ui.runOnIdle { s.clock = s.now.plusSeconds(60) }
        ui.mainClock.advanceTimeBy(1_500)
        ui.onNodeWithText("05:00").assertIsDisplayed()
        ui.runOnIdle { s.clock = s.now.plusHours(1) }
        ui.mainClock.advanceTimeBy(2_000)
        ui.onNodeWithText("今日の完了　1 回").assertExists()
        ui.onNodeWithText("スタート").assertExists()
    }

    @Test fun recentTemplatesSurviveResumingWithLargeFontAndCanBeReused() {
        val now = s.now.minusMinutes(10)
        s.editBoth { data, local ->
            controlWork(local, now, WorkAction.START)
            controlWork(local, now.plusSeconds(62), WorkAction.STOP)
            saveWork(data, local, readWork(local)!!, WorkForm("朝の資料作成"), now.plusSeconds(64))
        }
        ui.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density, 1.6f)) {
                DailyTheme("light") { WorkScreen(s) }
            }
        }
        tap("スタート")
        ui.runOnIdle { s.clock = s.now.plusSeconds(32) }
        tap("ストップ")
        ui.onAllNodesWithText("朝の資料作成")[0].performScrollTo().performClick()
        ui.onNodeWithText("これまでの記録").assertExists()
        tap("良い")
        tap("再開")
        ui.runOnIdle { s.clock = s.now.plusSeconds(42) }
        tap("ストップ")
        ui.onNodeWithText("記録を保存").assertIsEnabled()
        tap("記録を保存")
        ui.runOnIdle {
            assertEquals(1, s.data.arr("workTemplates").length())
            val saved = s.data.obj("workSessionHistory").objects(s.today.toString()).last()
            assertEquals("good", saved.getString("mood"))
            assertEquals(42, saved.getInt("duration"))
        }
    }

    @Test fun currentTimeAtActionAndUncommittedFormSurviveFailureAndRotation() {
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("dark") { WorkScreen(s) } }
        tap("スタート")
        ui.runOnIdle { s.clock = s.now.plusSeconds(62) }
        tap("ストップ")
        ui.onNodeWithText("記録を保存").assertIsNotEnabled()
        field("作業名", "読書")
        tap("疲れた")
        field("メモ・理由（任意）", "朝の読書")
        ui.runOnIdle { s.fail = true }
        tap("記録を保存")
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("朝の読書").assertExists()
        ui.runOnIdle { s.fail = false }
        tap("記録を保存")
        ui.runOnIdle {
            val entry = s.data.obj("workSessionHistory").objects(s.today.toString()).single()
            assertEquals(62, entry.getInt("duration"))
            assertEquals("tired", entry.getString("mood"))
            assertEquals("朝の読書", entry.getString("notes"))
        }
        tap("削除")
        ui.onNodeWithText("キャンセル").performClick()
        tap("削除")
        ui.onNodeWithText("実行する").performClick()
        ui.runOnIdle {
            assertEquals(0, s.data.obj("workSessionHistory").arr(s.today.toString()).length())
            assertEquals(1, s.data.arr("workTemplates").length())
        }
    }

    @Test fun notificationRouteIsLocalAndCanBeDisabledWithoutRuntimePermission() {
        ui.setContent { DailyTheme("light") { NotificationsScreen(s) } }
        ui.onNodeWithText("通知テスト").assertExists()
        ui.onNodeWithText("通知を許可").assertExists()
        ui.onNodeWithText("FCM", substring = true).assertDoesNotExist()
        tap("ルーティンの通知")
        ui.runOnIdle { assertFalse(s.local.getBoolean(ROUTINE_ALERTS)) }
        tap("ポモドーロの通知")
        ui.runOnIdle { assertFalse(s.local.getBoolean(TIMER_ALERTS)) }
    }
}

private class TimerSession : Session {
    private var state by mutableStateOf(Profile.initial())
    override val data get() = state.data
    override val local get() = state.local
    override val now = LocalDateTime.of(2026, 12, 28, 8, 0)
    var clock = now
    var route = ""
    var fail = false
    override fun actionNow() = clock
    override val uid = "timer-test"
    override val email: String? = null
    override val isAdmin = false
    override val isAnonymous = true
    override fun isCurrent() = true
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        if (fail) return onFailed("失敗")
        edit(change)
        onSaved()
    }

    override fun editBoth(change: (JSONObject, JSONObject) -> Unit) {
        if (!fail) state = state.edit(clock.millis(), change)
    }
    override fun message(text: String) = Unit
    override fun navigate(page: String) { route = page }
    override fun back() = Unit
}
