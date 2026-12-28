package io.github.poteto317.dailyroutine.ui

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import kotlinx.coroutines.*
import kotlinx.coroutines.test.runTest
import org.junit.Assert.*
import org.junit.Test

class FilesTest {
    @Test fun strictJsonInputChecksActualBytesAndRemovesOnlyLeadingBom() {
        val input = "\uFEFF{\"a\":1}".toByteArray()
        assertEquals("{\"a\":1}", input.inputStream().readJsonText(input.size))
        assertThrows(IllegalArgumentException::class.java) { input.inputStream().readJsonText(input.size - 1) }
        assertThrows(java.nio.charset.CharacterCodingException::class.java) {
            byteArrayOf(0xc3.toByte()).inputStream().readJsonText(2)
        }
    }

    @Test fun expiredSessionAndCancellationDoNotOpenExportDestination() = runTest {
        var openCount = 0
        val buffer = ByteArrayOutputStream()
        val open = { openCount++; buffer }
        var current = true
        assertTrue(runCatching {
            writeJsonText({ current }, { current = false; "private" }, open)
        }.isFailure)
        assertEquals(0, openCount)
        val started = CompletableDeferred<Unit>()
        val task = launch {
            writeJsonText({ true }, { started.complete(Unit); awaitCancellation() }, open)
        }
        started.await()
        task.cancelAndJoin()
        assertEquals(0, openCount)
        writeJsonText({ true }, { "記録" }, open)
        assertEquals(1, openCount)
        assertEquals("記録", buffer.toString("UTF-8"))
    }

    @Test fun actualReadLengthIsBoundedRegardlessOfProvidersMetadata() {
        assertEquals(3, ByteArrayInputStream(ByteArray(3)).readLimited(3).size)
        assertThrows(IllegalArgumentException::class.java) {
            ByteArrayInputStream(ByteArray(4096)).readLimited(4095)
        }
        assertThrows(IllegalArgumentException::class.java) { ByteArrayInputStream(ByteArray(0)).readLimited(10) }
    }

    @Test fun webPixelAndEdgeLimitsAreEnforcedBeforeAllocatingBitmaps() {
        assertTrue(allowedImage(10000, 5000))
        assertFalse(allowedImage(10000, 5001))
        assertFalse(allowedImage(16385, 1))
        assertFalse(allowedImage(1000000, 1000000))
        assertFalse(allowedImage(0, 10))
    }
}
