package io.github.poteto317.dailyroutine

import androidx.compose.runtime.Composable
import io.github.poteto317.dailyroutine.account.AdminScreen
import io.github.poteto317.dailyroutine.account.ReportScreen
import io.github.poteto317.dailyroutine.account.ApiKeyScreen
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.todo.TodoScreen
import io.github.poteto317.dailyroutine.finance.BudgetScreen
import io.github.poteto317.dailyroutine.finance.ShoppingScreen
import io.github.poteto317.dailyroutine.insights.CalendarScreen
import io.github.poteto317.dailyroutine.insights.StatisticsScreen
import io.github.poteto317.dailyroutine.logs.*
import io.github.poteto317.dailyroutine.matrix.MatrixScreen
import io.github.poteto317.dailyroutine.notifications.NotificationsScreen
import io.github.poteto317.dailyroutine.routine.HomeScreen
import io.github.poteto317.dailyroutine.routine.PresetScreen
import io.github.poteto317.dailyroutine.settings.SettingsScreen
import io.github.poteto317.dailyroutine.sync.SyncScreen
import io.github.poteto317.dailyroutine.timers.PomodoroScreen
import io.github.poteto317.dailyroutine.timers.WorkScreen
import io.github.poteto317.dailyroutine.weather.*

@Composable
internal fun AppPage(page: String, s: Session) {
    when (page) {
        "home" -> {
            WeatherPreload(s)
            HomeScreen(s)
        }
        "journal" -> JournalScreen(s)
        "weekly-log" -> WeeklyLogScreen(s)
        "weight-tracker" -> WeightScreen(s)
        "workout-tracker" -> WorkoutScreen(s)
        "exercises" -> ExercisesScreen(s)
        "meal" -> MealScreen(s)
        "pomodoro" -> PomodoroScreen(s)
        "worktracker" -> WorkScreen(s)
        "budget" -> BudgetScreen(s)
        "shopping-list" -> ShoppingScreen(s)
        "weather" -> WeatherScreen(s)
        "location" -> LocationScreen(s)
        "train" -> TrainScreen(s)
        "calendar" -> CalendarScreen(s)
        "statistics" -> StatisticsScreen(s)
        "preset" -> PresetScreen(s)
        "settings" -> SettingsScreen(s)
        "notifications" -> NotificationsScreen(s)
        "sync-management" -> SyncScreen(s)
        "todo-list-management" -> TodoScreen(s, null)
        "account-admin" -> if (s.isAdmin) AdminScreen(s) else HomeScreen(s)
        "bug-report" -> ReportScreen(s)
        "api-key" -> ApiKeyScreen(s)
        "test-matrix" -> if (s.isAdmin) MatrixScreen(s) else HomeScreen(s)
        else -> if (page.startsWith("todo-list-")) TodoScreen(s, page.removePrefix("todo-list-")) else HomeScreen(s)
    }
}
