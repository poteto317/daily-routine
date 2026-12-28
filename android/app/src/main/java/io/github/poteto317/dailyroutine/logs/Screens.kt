package io.github.poteto317.dailyroutine.logs

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import io.github.poteto317.dailyroutine.core.Session

@Composable
private fun Session.history(log: Log) = remember(data, log) { data.records(log) }

@Composable
fun JournalScreen(s: Session) {
    JournalPage(s, s.history(Log.Journal))
}

@Composable
fun WeeklyLogScreen(s: Session) {
    WeeklyLogPage(s, s.history(Log.Weekly))
}

@Composable
fun WeightScreen(s: Session) {
    WeightPage(s, s.history(Log.Weight))
}

@Composable
fun MealScreen(s: Session) {
    MealPage(s, s.history(Log.Meal))
}

@Composable
fun WorkoutScreen(s: Session) {
    val exercises = remember(s.data) { s.data.exercises() }
    WorkoutPage(s, s.history(Log.Workout), exercises)
}

@Composable
fun ExercisesScreen(s: Session) {
    val exercises = remember(s.data) { s.data.exercises() }
    ExercisesPage(s, exercises)
}
