package io.github.poteto317.dailyroutine.account

import java.io.IOException
import java.util.Base64
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class ReportsTest {
    private val body = ReportBody(" 相談 ", " お尋ねします。 ", " 1\n 2 ")
    private val png = ReportImage("image/png", byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10))

    @Test fun validatesTrimmedTextAndWebLengthLimits() {
        assertNotNull(ReportBody("", " 　\n", "").problem())
        assertNull(ReportBody("あ".repeat(100), "😀".repeat(1000), "a".repeat(2000)).problem())
        assertNotNull(body.copy(title = "あ".repeat(101)).problem())
        assertNotNull(body.copy(description = "a".repeat(2001)).problem())
        assertNotNull(body.copy(steps = "a".repeat(2001)).problem())
        assertNull(body.copy(description = " " + "a".repeat(2000)).problem())
    }

    @Test fun pendingTextPayloadContainsOnlyPermittedFieldsAndServerTimestamps() {
        val meta = reportMeta("1.2", "Android 35", "ja-JP", "Asia/Tokyo", "now")
        assertEquals(
            mapOf("appVersion" to "1.2", "userAgent" to "Android 35", "locale" to "ja-JP",
                "timezone" to "Asia/Tokyo", "url" to "/bug-report", "createdAtClient" to "now"),
            meta,
        )
        assertEquals(
            mapOf(
                "title" to "相談", "description" to "お尋ねします。", "stepsToReproduce" to "1\n 2",
                "uid" to "owner", "status" to "pending", "meta" to meta,
                "createdAt" to "server", "updatedAt" to "server",
            ),
            body.textFields("owner", meta, "server"),
        )
        assertThrows(IllegalArgumentException::class.java) {
            body.copy(description = " ").textFields("owner", meta, "server")
        }
    }

    @Test fun disabledAttachmentsAreNeverSilentlySentOrDropped() {
        assertNull(reportProblem(body, emptyList(), false, false))
        assertNotNull(reportProblem(body, listOf(png), false, false))
        assertNotNull(reportProblem(body, emptyList(), false, true))
        assertNotNull(reportProblem(body, listOf(png), true, true))
    }

    @Test fun acceptsFourImageFormatsWithMatchingBytesUpToThreeFilesOfFiveMiB() {
        val jpg = ReportImage("image/jpeg", byteArrayOf(-1, -40, -1))
        val webp = ReportImage("image/webp", "RIFF....WEBP".toByteArray())
        val gif = ReportImage("image/gif", "GIF89a".toByteArray())
        val max = ReportImage("image/gif", "GIF87a".toByteArray().copyOf(5 * 1024 * 1024))
        assertNull(reportProblem(body, listOf(png, jpg, webp), true, false))
        assertNull(reportProblem(body, listOf(gif, max), true, false))
        assertNotNull(reportProblem(body, listOf(png, jpg, webp, gif), true, false))
        assertNotNull(ReportImage("image/gif", max.bytes.copyOf(max.bytes.size + 1)).problem())
        assertNotNull(ReportImage("image/gif", ByteArray(0)).problem())
        assertNotNull(ReportImage("image/jpeg", png.bytes).problem())
        assertNotNull(ReportImage("image/heic", png.bytes).problem())
    }

    @Test fun callableOmitsFirestoreOnlyFieldsAndPreservesTheOriginalImage() {
        val request = body.imageRequest(emptyMap(), listOf(png))
        assertEquals(setOf("title", "description", "stepsToReproduce", "meta", "images"), request.keys().asSequence().toSet())
        val first = request.getJSONArray("images").getJSONObject(0)
        assertEquals("image/png", first.getString("contentType"))
        assertArrayEquals(png.bytes, Base64.getDecoder().decode(first.getString("base64")))
    }

    @Test fun malformedCallableResponseIsNotAReceipt() {
        assertFalse(acceptedImageReport(null))
        assertFalse(acceptedImageReport(JSONObject()))
        for (value in listOf(JSONObject.NULL, 4, false, JSONObject(), "", "  ", "bad/report")) {
            assertFalse(acceptedImageReport(JSONObject().put("reportId", value)))
        }
        assertTrue(acceptedImageReport(JSONObject().put("reportId", "ff4ded28-1364-4a94-9538-bab6c993d12b")))
    }

    @Test fun uncertainWriteReusesAnIdAndChecksBeforeResending() = runTest {
        val retries = ReportRetries()
        var attempts = 0
        var saved: String? = null
        var online = false
        suspend fun submit() = retries.submit("a", body, { id ->
            if (!online) throw IOException()
            id == saved
        }) { id ->
            attempts++
            saved = id
            throw IOException()
        }
        assertTrue(runCatching { submit() }.isFailure)
        online = true
        assertEquals(saved, submit())
        assertEquals(1, attempts)
        val secondId = retries.submit("a", body, { false }) {}
        assertNotEquals(saved, secondId)
    }

    @Test fun distinctReportersAndBodiesHaveIndependentRetries() = runTest {
        val retries = ReportRetries()
        val ids = mutableListOf<String>()
        suspend fun attempt(uid: String, report: ReportBody) {
            val failure = runCatching {
                retries.submit(uid, report, { false }) {
                    ids += it
                    throw IOException()
                }
            }.exceptionOrNull()
            assertTrue(failure is IOException)
        }
        attempt("a", body)
        attempt("b", body)
        attempt("a", body.copy(steps = "別"))
        attempt("a", body.copy(title = "相談"))
        assertEquals(4, ids.size)
        assertEquals(3, ids.distinct().size)
        assertEquals(ids.first(), ids.last())
    }

    @Test fun confirmedReceiptAfterAnExceptionDoesNotRemainPending() = runTest {
        val retries = ReportRetries()
        val saved = mutableSetOf<String>()
        val first = retries.submit("a", body, { it in saved }) {
            saved.add(it)
            throw IOException()
        }
        assertEquals(saved.single(), first)
        val second = retries.submit("a", body, { it in saved }) { saved.add(it) }
        assertNotEquals(first, second)
        assertEquals(2, saved.size)
    }
}
