package io.github.poteto317.dailyroutine.logs

import io.github.poteto317.dailyroutine.core.*
import java.io.Serializable
import org.json.JSONArray
import org.json.JSONObject

internal const val STRENGTH = "strength"
internal const val RUNNING = "running"
internal val workoutLabels = linkedMapOf(STRENGTH to "筋トレ", RUNNING to "ランニング")
internal data class Exercise(val id: String, val name: String, val label: String) : Serializable

// src/features/workout-tracker/defaultWorkoutExercises.ts と共通の永続 ID。順番も合わせる。
private fun defaults(label: String, vararg pairs: Pair<String, String>) =
    pairs.map { (key, name) -> Exercise("workout-default-$label-$key", name, label) }

private val initialExercises = defaults(
    STRENGTH,
    "bench-press" to "ベンチプレス",
    "squat" to "スクワット",
    "deadlift" to "デッドリフト",
    "shoulder-press" to "ショルダープレス",
    "chest-press" to "チェストプレスマシン",
    "pec-fly" to "ペックフライマシン",
    "lat-pulldown" to "ラットプルダウン",
    "seated-row" to "シーテッドロー",
    "leg-press" to "レッグプレス",
    "leg-extension" to "レッグエクステンション",
    "leg-curl" to "レッグカール",
    "abdominal-crunch" to "アブドミナルクランチマシン",
    "dumbbell-curl" to "ダンベルカール",
    "triceps-pushdown" to "トライセプスプレスダウン",
    "side-raise" to "サイドレイズ",
    "chin-up" to "懸垂",
) + defaults(
    RUNNING,
    "running" to "ランニング",
    "jogging" to "ジョギング",
    "walking" to "ウォーキング",
    "treadmill" to "トレッドミル",
    "exercise-bike" to "エアロバイク",
    "elliptical" to "クロストレーナー",
    "rowing" to "ローイングマシン",
    "stair-climber" to "ステアクライマー",
)

private val initialIds = initialExercises.map { it.id }.toSet()
private const val timestamp = "1970-01-01T00:00:00.000Z"
private const val outdated = "種目が変更または削除されました。選び直してください。"

private fun JSONObject.toExercise(): Exercise? {
    val id = opt("id") as? String ?: return null
    val name = opt("name") as? String ?: return null
    val label = opt("label") as? String ?: return null
    if (id.isBlank() || name.isBlank() || label !in workoutLabels || optBoolean("deleted")) return null
    return Exercise(id, name, label)
}

private fun List<JSONObject>.activeDefaults(): List<Exercise> {
    val byId = associateBy { it.optString("id") }
    return initialExercises.mapNotNull { initial ->
        val override = byId[initial.id]
        if (override == null) initial else override.toExercise()
    }
}

internal fun JSONObject.exercises(): List<Exercise> {
    val stored = objects("workoutExercises")
    val custom = stored.mapNotNull { it.toExercise() }.filterNot { it.id in initialIds }
    val names = custom.map { it.label to it.name }.toSet()
    return custom + stored.activeDefaults().filterNot { (it.label to it.name) in names }
}

/** 既存オブジェクトの未知の属性は保持する。初期種目は変更時にだけ実体化する。 */
private fun JSONArray.update(exercise: Exercise, now: String, delete: Boolean) {
    val positions = (0 until length()).filter { optJSONObject(it)?.optString("id") == exercise.id }
    require(positions.size <= 1) { outdated }
    val index = positions.firstOrNull()
    if (delete && exercise.id !in initialIds) {
        remove(requireNotNull(index) { outdated })
        return
    }
    val value = index?.let { getJSONObject(it).copyJson() } ?: json(
        "id" to exercise.id,
        "createdAt" to if (exercise.id in initialIds) timestamp else now,
    )
    value.put("label", exercise.label).put("name", exercise.name).put("updatedAt", now)
    if (delete) value.put("deleted", true)
    if (index == null) put(value) else put(index, value)
}

private fun JSONObject.changeExercise(previous: Exercise?, next: Exercise?) {
    val stored = arr("workoutExercises")
    val now = isoNow()
    if (previous != null) {
        require(previous in exercises()) { outdated }
        if (previous == next) return
        // 古い追加種目に隠れていた同名の初期種目が、改名や削除で復活するのを防ぐ。
        for (item in stored.objects().activeDefaults()) {
            if (item.id != previous.id && item.label == previous.label && item.name == previous.name) {
                stored.update(item, now, delete = true)
            }
        }
    }
    if (next == null) stored.update(requireNotNull(previous), now, delete = true)
    else stored.update(next, now, delete = false)
    put("workoutExercises", stored)
}

internal fun JSONObject.saveExercise(label: String, input: String, previous: Exercise? = null) {
    val name = input.trim()
    require(label in workoutLabels && (previous == null || label == previous.label)) { outdated }
    require(name.length in 1..100) { "種目名は1〜100文字で入力してください。" }
    require(exercises().none { it.id != previous?.id && it.label == label && it.name == name }) {
        "同じ種類に同名の種目があります。"
    }
    changeExercise(previous, Exercise(previous?.id ?: "workout-exercise-${id()}", name, label))
}

internal fun JSONObject.deleteExercise(previous: Exercise) = changeExercise(previous, null)
