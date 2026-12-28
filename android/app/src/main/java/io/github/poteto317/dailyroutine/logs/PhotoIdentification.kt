package io.github.poteto317.dailyroutine.logs

import io.github.poteto317.dailyroutine.core.json
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import org.json.JSONObject

internal fun photoOptions(exercises: List<Exercise>): List<Exercise> =
    exercises.filter { it.id.length in 1..200 && it.name.isNotBlank() }.take(200)

internal fun photoMatches(exercises: List<Exercise>, candidates: List<String>): List<Exercise> {
    val byId = exercises.associateBy { it.id }
    return candidates.mapNotNull { byId[it] }
}

/** 候補はリクエストに含めた ID に限定する。送信後に中止しても遅延応答を反映しない。 */
internal suspend fun identifyPhoto(
    jpegBase64: String,
    options: List<Exercise>,
    isCurrent: () -> Boolean,
    call: suspend (String, JSONObject) -> JSONObject?,
): List<String> {
    suspend fun checkSession() {
        currentCoroutineContext().ensureActive()
        if (!isCurrent()) throw CancellationException()
    }
    val allowed = photoOptions(options)
    require(allowed.isNotEmpty() && jpegBase64.isNotEmpty())
    val body = json(
        "image" to jpegBase64,
        "exercises" to allowed.map { json("id" to it.id, "name" to it.name.take(200)) },
    )
    checkSession()
    val response = call("identifyWorkoutExercise", body)
    checkSession()
    val ids = requireNotNull(response?.optJSONArray("exerciseIds"))
    val sent = allowed.map { it.id }.toSet()
    return (0 until ids.length()).map { requireNotNull(ids.opt(it) as? String) }
        .filter { it in sent }.distinct().take(5)
}
