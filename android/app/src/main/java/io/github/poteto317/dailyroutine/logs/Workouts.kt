package io.github.poteto317.dailyroutine.logs

import java.io.Serializable
import java.time.LocalDate
import org.json.JSONObject

internal data class WorkoutInput(
    val date: LocalDate,
    val label: String,
    /** 編集で null なら、削除・改名の有無にかかわらず記録当時の種目を保つ。 */
    val exerciseId: String?,
    val weight: String = "",
    val reps: String = "",
    val sets: String = "1",
    val calories: String = "",
) : Serializable

internal fun JSONObject.saveWorkout(input: WorkoutInput, ref: LogRef? = null) {
    val exercise = input.exerciseId?.let { selected ->
        exercises().singleOrNull { it.id == selected && it.label == input.label }
    }
    require(exercise != null || (ref != null && input.exerciseId == null)) {
        "現在の一覧から種目を選択してください。"
    }
    require(input.label in workoutLabels) { "運動の種類を選択してください。" }
    writeLog(Log.Workout, input.date, ref) {
        require(ref == null || optString("label") == input.label) { "運動の種類は変更できません。" }
        put("label", input.label)
        if (exercise != null && exercise.id != optString("exerciseId")) {
            put("exerciseId", exercise.id)
            put("exerciseName", exercise.name)
        }
        if (input.label == STRENGTH) {
            put("weightKg", positiveNumber(input.weight, "重量"))
            put("reps", positiveNumber(input.reps, "回数"))
            if (input.sets.isBlank()) remove("sets") else put("sets", positiveNumber(input.sets, "セット数"))
        } else {
            put("caloriesBurned", positiveNumber(input.calories, "消費カロリー"))
        }
    }
}

internal fun workoutSummary(entry: LogEntry): String = with(entry) {
    when (text("label")) {
        STRENGTH -> buildString {
            append("${number("weightKg")} kg × ${number("reps")} 回")
            if (number("sets").isNotBlank()) append(" × ${number("sets")} セット")
        }
        RUNNING -> "${number("caloriesBurned")} kcal"
        else -> "種別不明"
    }
}
