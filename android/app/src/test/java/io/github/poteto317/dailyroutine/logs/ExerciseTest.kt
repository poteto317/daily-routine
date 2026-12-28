package io.github.poteto317.dailyroutine.logs

import io.github.poteto317.dailyroutine.core.*
import kotlinx.coroutines.*
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class ExerciseTest {
    private val data = emptyPayload()
    private val benchId = "workout-default-strength-bench-press"
    private val squatId = "workout-default-strength-squat"

    @Test fun defaultsAreReadOnlyAndOnlyChangedRecordsArePersisted() {
        val profile = Profile.initial()
        val listed = profile.data.exercises()
        assertEquals(24, listed.map { it.id }.toSet().size)
        assertEquals(16, listed.count { it.label == "strength" })
        assertEquals(benchId, listed.first().id)
        assertEquals("workout-default-running-stair-climber", listed.last().id)
        assertEquals(0, profile.data.arr("workoutExercises").length())
        assertFalse(profile.dirty)
        data.saveExercise("strength", " 胸の日 ", listed.first())
        val renamed = data.objects("workoutExercises").single()
        assertEquals("1970-01-01T00:00:00.000Z", renamed.getString("createdAt"))
        assertEquals("胸の日", data.exercises().first().name)
        renamed.put("newField", true)
        data.deleteExercise(data.exercises().first())
        val stored = data.objects("workoutExercises").single()
        assertTrue(stored.getBoolean("newField"))
        assertTrue(stored.getBoolean("deleted"))
        val reloaded = JSONObject(data.toString())
        assertFalse(reloaded.exercises().any { it.id == benchId })
        assertThrows(IllegalArgumentException::class.java) { reloaded.deleteExercise(listed.first()) }
    }

    @Test fun validationAndCustomDeletionAreScopedByLabel() {
        for (name in listOf(" ", "長".repeat(101), " スクワット ")) {
            assertThrows(IllegalArgumentException::class.java) { data.saveExercise("strength", name) }
        }
        data.saveExercise("running", " スクワット ")
        val custom = data.exercises().first()
        assertEquals("running", custom.label)
        assertEquals("スクワット", custom.name)
        assertTrue(data.exercises().any { it.id == squatId })
        assertThrows(IllegalArgumentException::class.java) { data.saveExercise("running", "ランニング", custom) }
        data.deleteExercise(custom)
        assertEquals(0, data.arr("workoutExercises").length())
    }

    @Test fun defaultShadowedByImportedExerciseDoesNotReturnAfterRenameOrDeletion() {
        for (rename in listOf(true, false)) {
            val payload = emptyPayload()
            payload.arr("workoutExercises").put(json("id" to "my-id", "name" to "スクワット", "label" to "strength"))
            val original = payload.exercises().single { it.name == "スクワット" }
            assertEquals("my-id", original.id)
            if (rename) payload.saveExercise("strength", "別名", original) else payload.deleteExercise(original)
            assertFalse(payload.exercises().any { it.name == "スクワット" })
            assertTrue(payload.objects("workoutExercises").single { it.getString("id") == squatId }.getBoolean("deleted"))
        }
    }

    @Test fun sendingPreservesOrderLimitsAndLeaksNoUnrelatedFields() = runTest {
        val options = List(210) { Exercise("id-$it", "種".repeat(250), "strength") }
        val result = identifyPhoto("jpeg", options, { true }) { name, body ->
            assertEquals("identifyWorkoutExercise", name)
            assertEquals("jpeg", body.getString("image"))
            assertEquals(2, body.length())
            val sent = body.objects("exercises")
            assertEquals(200, sent.size)
            assertEquals(2, sent.first().length())
            assertEquals(200, sent.first().getString("name").length)
            json("exerciseIds" to listOf("id-3", "missing", "id-7", "id-3", "id-205"))
        }
        assertEquals(listOf("id-3", "id-7"), result)
        assertEquals(listOf(options[7]), photoMatches(options.drop(5), result))
        val invalid = runCatching { identifyPhoto("jpeg", options, { true }) { _, _ -> null } }
        assertTrue(invalid.isFailure)
        assertEquals(emptyList<String>(), identifyPhoto("jpeg", options, { true }) { _, _ ->
            json("exerciseIds" to emptyList<String>())
        })
    }

    @Test fun cancelledPhotoAndStaleAccountCannotPublishEvenWhenTheServiceIgnoresCancellation() = runTest {
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        var published = false
        val job = launch {
            identifyPhoto("jpeg", data.exercises(), { true }) { _, _ ->
                entered.complete(Unit)
                withContext(NonCancellable) { release.await() }
                json("exerciseIds" to listOf(benchId))
            }
            published = true
        }
        entered.await()
        job.cancel()
        release.complete(Unit)
        job.join()
        assertFalse(published)
        var current = true
        val stale = runCatching {
            identifyPhoto("jpeg", data.exercises(), { current }) { _, _ ->
                current = false
                json("exerciseIds" to listOf(benchId))
            }
        }
        assertTrue(stale.exceptionOrNull() is CancellationException)
    }
}
