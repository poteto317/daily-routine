package io.github.poteto317.dailyroutine

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.shell.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import java.time.LocalDateTime
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class ScreenFlowTest {
    @get:Rule val ui = createComposeRule()

    @Test fun menuOpensCalendarAndSettingsWithWorkingBackStack() {
        val session = FakeSession()
        ui.setContent { DailyTheme("auto") { AppShell(session, {}, {}, content = { page, s -> AppPage(page, s) }) } }
        ui.onNodeWithText("今日の進捗").assertIsDisplayed()
        fun open(label: String) {
            ui.onNodeWithContentDescription("メニューを開く").performClick()
            ui.onNodeWithTag("main-menu").performScrollToNode(hasText(label))
            ui.onNodeWithText(label).performClick()
        }
        open("達成カレンダー")
        ui.onNodeWithText("2026年12月").assertIsDisplayed()
        ui.onNodeWithContentDescription("戻る").performClick()
        open("設定")
        ui.onNodeWithText("現在のバージョン").performScrollTo().assertIsDisplayed()
        ui.onNodeWithText("運動種目の管理").performScrollTo().performClick()
        ui.onNodeWithContentDescription("戻る").performClick()
        ui.onNodeWithText("現在のバージョン").assertExists()
        ui.onNodeWithContentDescription("戻る").performClick()
        ui.onNodeWithText("今日の進捗").assertIsDisplayed()
        assertEquals(0, session.data.arr("routines").length())
    }

    @Test fun firstStartDoesNotRequireAnUploadAndYesterdayIsArchivedOnce() {
        val now = LocalDateTime.parse("2026-12-28T00:01")
        val initial = Profile.initial()
        assertFalse(initial.edit(1) { data, local -> advanceDay(data, local, now) }.dirty)
        val stale = emptyPayload().put("dailyProgress", json(
            "date" to "2026-12-27", "completedRoutineIds" to listOf("old"),
        ))
        prepareDownload(stale, now.toLocalDate())
        assertTrue(stale.obj("dailyHistory").has("2026-12-27"))
        assertEquals("2026-12-28", stale.obj("dailyProgress").getString("date"))
        val once = stale.toString()
        prepareDownload(stale, now.toLocalDate())
        assertEquals(once, stale.toString())
    }
}
