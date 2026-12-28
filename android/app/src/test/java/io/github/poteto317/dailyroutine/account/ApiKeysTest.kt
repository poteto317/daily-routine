package io.github.poteto317.dailyroutine.account

import com.google.firebase.Timestamp
import java.io.IOException
import java.util.Date
import kotlinx.coroutines.test.runTest
import org.junit.Assert.*
import org.junit.Test

class ApiKeysTest {
    private val hash = "a".repeat(64)
    private val old = ApiKeyInfo(hash, 100L, 200L, false)
    private val absentExpiry = old.copy(hash = "b".repeat(64), expires = null)
    private val data = mapOf("uid" to "a", "createdAt" to Timestamp(Date(100)), "expiresAt" to Timestamp(Date(200)))

    @Test fun generatesServerCompatibleKeysAndErasesDisplayedBytes() {
        val issued = IssuedKey.generate(false)
        val plain = issued.reveal()
        assertTrue(plain.matches(Regex("""drk_[A-Za-z0-9_-]{43}""")))
        assertNotEquals(plain, IssuedKey.generate(false).reveal())
        assertFalse(issued.toString().contains(plain))
        assertEquals(hashApiKey(plain), issued.hash)
        assertEquals("978f2e10d76c6ed469eecb0ef7b133b49693f81ce35cd10625a406f34f5c7436",
            hashApiKey("drk_" + "A".repeat(43)))
        issued.erase()
        assertThrows(IllegalStateException::class.java) { issued.reveal() }
    }

    @Test fun writesOnlyTheHashAndFieldsAcceptedByTheRulesAndUsesFixedNinetyDays() {
        val generated = IssuedKey.generate(false)
        val next = generated.info(100)
        assertEquals(7_776_000_100L, next.expires)
        val fields = next.fields("a", "server")
        assertEquals(setOf("uid", "createdAt", "expiresAt"), fields.keys)
        assertEquals("a", fields["uid"])
        assertEquals("server", fields["createdAt"])
        assertEquals(Timestamp(Date(7_776_000_100L)), fields["expiresAt"])
        assertFalse(fields.toString().contains(generated.reveal()))
        val readOnly = IssuedKey.generate(true)
        assertEquals("read", readOnly.info(100).fields("a", "server")["scope"])
    }

    @Test fun missingMalformedAndExpiredDatesAreInactiveAndUnknownScopesAreReadOnly() {
        val key = apiKeyInfo("a", hash, data)
        assertEquals(old, key)
        assertTrue(key.active(199))
        assertFalse(key.active(200))
        assertFalse(apiKeyInfo("a", hash, data - "expiresAt").active(1))
        assertFalse(apiKeyInfo("a", hash, data + ("expiresAt" to "2100")).active(1))
        assertTrue(apiKeyInfo("a", hash, data + ("scope" to "unknown")).readOnly)
        assertTrue(apiKeyInfo("a", hash, data + ("scope" to null)).readOnly)
        assertThrows(IllegalArgumentException::class.java) { apiKeyInfo("other", hash, data) }
    }

    @Test fun keyChangeRequiresExactlyTheConfirmedSetAndReplacesExpiredRecordsToo() = runTest {
        var current = listOf(old, absentExpiry)
        val confirmed = current
        val next = IssuedKey.generate(true).info(100L)
        var writes = 0
        suspend fun replace() = changeKeys(confirmed, next, { current }, { hashes, replacement ->
            writes++
            assertEquals(setOf(hash, "b".repeat(64)), hashes)
            current = listOfNotNull(replacement)
        })
        replace()
        assertEquals(listOf(next), current)
        assertTrue(runCatching { replace() }.exceptionOrNull() is AccountProblem)
        assertEquals(1, writes)
    }

    @Test fun lossOfAcknowledgementChecksTheServerWithoutRepeatingTheWrite() = runTest {
        var current = listOf(old)
        var writes = 0
        val next = IssuedKey.generate(true).info(100L)
        suspend fun change(replacement: ApiKeyInfo?) = changeKeys(current, replacement, { current }, { _, key ->
            writes++
            current = listOfNotNull(key)
            throw IOException()
        })
        change(next)
        assertEquals(listOf(next), current)
        change(null)
        assertTrue(current.isEmpty())
        assertEquals(2, writes)
    }

    @Test fun unconfirmedIssueNeverReturnsTheKeyAsUsable() = runTest {
        val current = listOf(old)
        val result = runCatching {
            changeKeys(current, IssuedKey.generate(true).info(100L), { current }, { _, _ -> throw IOException() })
        }
        assertTrue(result.exceptionOrNull() is AccountProblem)
    }
}
