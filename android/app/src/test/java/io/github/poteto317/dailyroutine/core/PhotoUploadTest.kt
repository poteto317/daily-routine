package io.github.poteto317.dailyroutine.core

import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

class PhotoUploadTest {
    private val session = FakeSession()
    private val image = byteArrayOf(1, 2, 3)
    private var sent = 0

    private suspend fun request(api: PhotoUpload, s: SessionView = session) =
        api.send(s, image) { base64, current ->
            sent++
            assertTrue(current())
            assertEquals("AQID", base64)
            "ok"
        }

    @Test fun invalidDeviceAnonymousOrChangedAccountNeverSendsPhoto() = runBlocking {
        val invalid = PhotoUpload({ session.uid }, { false })
        assertTrue(runCatching { request(invalid) }.isFailure)
        val anonymous = object : SessionView by session { override val isAnonymous = true }
        val signedIn = PhotoUpload({ session.uid }, { true })
        assertTrue(runCatching { request(signedIn, anonymous) }.isFailure)
        var uid = session.uid
        val changed = PhotoUpload({ uid }, { uid = "another"; true })
        assertTrue(runCatching { request(changed) }.isFailure)
        assertEquals(0, sent)
        assertEquals("ok", request(signedIn))
        assertEquals(1, sent)
    }

    @Test fun cancellationDuringAppCheckDoesNotUpload() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val api = PhotoUpload({ session.uid }, { started.complete(Unit); awaitCancellation() })
        val job = launch { request(api) }
        started.await()
        job.cancelAndJoin()
        assertEquals(0, sent)
    }

    @Test fun aLateResultFromAnOldSessionIsDiscarded() = runBlocking {
        var current = true
        val s = object : SessionView by session { override fun isCurrent() = current }
        val api = PhotoUpload({ s.uid }, { true })
        val late = runCatching { api.send(s, image) { _, _ -> current = false; "late" } }
        assertTrue(late.isFailure)
    }
}
