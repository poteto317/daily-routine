package io.github.poteto317.dailyroutine.auth

import io.github.poteto317.dailyroutine.core.ProfileFiles
import io.github.poteto317.dailyroutine.core.obj
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ProfileFilesTest {
    @Test fun aFailedFileReplacementMustNotPublishAnUnsavedProfile() {
        val app = RuntimeEnvironment.getApplication()
        val uid = "unavailable"
        val store = ProfileFiles(app).open(uid)
        val before = store.current
        val key = MessageDigest.getInstance("SHA-256").digest(uid.toByteArray()).joinToString("") { "%02x".format(it) }
        // 保存の直前に、置き換えられないディレクトリが保存先にできた場合。
        val blocked = File(app.noBackupFilesDir, "profile-$key.json")
        assertTrue(blocked.mkdir())
        val existing = File(blocked, "keep").also { it.writeText("old") }
        assertThrows(IOException::class.java) {
            store.commit { it.edit(5) { _, local -> local.put("test", "unsaved") } }
        }
        assertSame(before, store.current)
        assertFalse(app.noBackupFilesDir.listFiles().orEmpty().any { it.extension == "tmp" })
        assertEquals("old", existing.readText())
    }

    @Test fun realFileCanReopenAndAccountsAreIsolated() {
        val store = ProfileFiles(RuntimeEnvironment.getApplication())
        store.open("one").commit { first ->
            first.edit(5) { data, local ->
                data.obj("settings").put("theme", "dark")
                local.put("test", "A")
            }
        }
        store.open("one").commit { it.edit(6) { _, local -> local.put("second", true) } }
        assertTrue(store.open("one").current.local.getBoolean("second"))
        assertTrue(store.open("one").current.dirty)
        assertEquals("A", store.open("one").current.local.getString("test"))
        assertFalse(store.open("two").current.dirty)
        assertFalse(store.open("two").current.local.has("test"))
    }
}
