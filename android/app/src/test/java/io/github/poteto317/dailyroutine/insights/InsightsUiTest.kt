package io.github.poteto317.dailyroutine.insights

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import java.time.LocalDate
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class InsightsUiTest {
    @get:Rule val ui = createComposeRule()
    private val today = LocalDate.of(2026, 12, 27)
    private val data = emptyPayload().apply {
        val item = json("id" to "a", "title" to "朝に歩く", "startTime" to "07:25", "category" to "health",
            "weeklyGoal" to json("startedAt" to "2026-12-01", "targetPerWeek" to 3))
        arr("routines").put(item)
        obj("dailyHistory").put(today.toString(), json(
            "routineSnapshots" to listOf(item), "completedRoutineIds" to listOf("a"),
        ))
        obj("pomodoroHistory").put(today.toString(), json("completedPomodoros" to 3))
    }

    @Test fun calendarOpensSnapshotDisablesFutureAndSupportsMonthReset() {
        ui.setContent { DailyTheme("light") { Calendar(data, today) } }
        ui.onNodeWithContentDescription("12月28日", substring = true).assertIsNotEnabled()
        ui.onNodeWithContentDescription("12月27日", substring = true).performScrollTo().performClick()
        ui.onNodeWithText("朝に歩く").performScrollTo().assertIsDisplayed()
        ui.onNodeWithText("ポモドーロ 3回", substring = true).assertExists()
        ui.onNodeWithContentDescription("前の月").performScrollTo().performClick()
        ui.onNodeWithText("2026年11月").assertExists()
        ui.onNodeWithText("朝に歩く").assertDoesNotExist()
        ui.onNodeWithText("今日").performScrollTo().performClick()
        ui.onNodeWithText("2026年12月").assertExists()
    }

    @Test fun weeklyGoalsMonthlyExtremaAndCategorySummary() {
        ui.setContent { DailyTheme("dark") { Statistics(data, today) } }
        ui.onNodeWithText("あと2回").performScrollTo().assertIsDisplayed()
        ui.onNodeWithText("月次").performScrollTo().performClick()
        ui.onNodeWithText("最高達成日", substring = true).assertExists()
        ui.onNodeWithText("カテゴリ別").performScrollTo().performClick()
        ui.onNodeWithText("1 / 1 完了", substring = true).assertExists()
        ui.onNodeWithContentDescription("前の月").performScrollTo().performClick()
        ui.onNodeWithText("カテゴリ別のデータがありません").assertExists()
    }
}
