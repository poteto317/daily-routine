package io.github.poteto317.dailyroutine.sync

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.*
import io.github.poteto317.dailyroutine.core.*
import kotlinx.coroutines.*
import kotlinx.coroutines.tasks.await
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.LooperMode

/** firebase emulators:exec で起動する。接続先とプロジェクト名はテスト専用の固定値。 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@LooperMode(LooperMode.Mode.INSTRUMENTATION_TEST)
class FirebaseEmulatorTest {
    private fun emulator(test: suspend (RemoteStore, FirebaseFirestore, String) -> Unit) = runBlocking {
        assumeTrue(System.getenv("FIRESTORE_EMULATOR_HOST") == "127.0.0.1:18080" &&
            System.getenv("FIREBASE_AUTH_EMULATOR_HOST") == "127.0.0.1:19099")
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val app = FirebaseApp.initializeApp(ctx, FirebaseOptions.Builder()
            .setProjectId("demo-daily-routine").setApplicationId("1:100000000000:android:0000000000000000")
            // Auth SDK がエミュレーター接続を API キー単位で記憶するため、テストごとに分ける。
            .setApiKey("fake-" + id()).build(), "sync-" + id())
        val auth = FirebaseAuth.getInstance(app)
        auth.useEmulator("127.0.0.1", 19099)
        val db = FirebaseFirestore.getInstance(app)
        db.firestoreSettings = FirebaseFirestoreSettings.Builder()
            .setLocalCacheSettings(MemoryCacheSettings.newBuilder().build()).build()
        db.useEmulator("127.0.0.1", 18080)
        try {
            val user = withTimeout(30_000) { requireNotNull(auth.signInAnonymously().await().user) }
            test(RemoteStore(user.uid, db), db, user.uid)
        } finally {
            auth.signOut()
            db.terminate().await()
            app.delete()
        }
    }

    private fun payload(index: Int) = emptyPayload().apply {
        for (key in listOf("2026-12-01", "2027-01-01")) {
            obj("dailyHistory").put(key, json(
                "date" to key, "completedRoutineIds" to listOf("plan"),
                "routineSnapshots" to listOf(json("id" to "plan", "title" to "日課$index")),
            ))
        }
        obj("settings").put("futureOption", true)
        obj("weightHistory").put("2026-12-01", json("weight" to 67.4))
    }

    @Test fun changedDeletionImpactRequiresFreshConfirmation() = emulator { remote, _, _ ->
        val first = remote.upload(payload(1), null, "one")
        remote.upload(payload(2), first, "two")
        val shown = remote.snapshots()
        val confirmedOlder = shown.deletionFor(shown.last())
        remote.delete(shown.deletionFor(shown.first()))
        assertTrue(runCatching { remote.delete(confirmedOlder) }.exceptionOrNull() is RemoteChangedException)
        assertEquals(first, remote.latest()?.revision)

        val third = remote.upload(payload(3), first, "three")
        val updated = remote.snapshots()
        val confirmedLatest = updated.deletionFor(updated.first())
        remote.delete(updated.deletionFor(updated.last()))
        assertTrue(runCatching { remote.delete(confirmedLatest) }.exceptionOrNull() is RemoteChangedException)
        assertEquals(third, remote.latest()?.revision)
        assertEquals(listOf(updated.first()), remote.snapshots())
    }

    @Test fun roundTripWithRetentionStaleUploadAndPromotion() = emulator { remote, db, uid ->
        assertNull(remote.latest())
        var revision: RemoteRevision? = null
        repeat(6) { i -> revision = remote.upload(payload(i), revision, "device-$i") }
        val previous = remote.snapshots()
        assertEquals(5, previous.size)
        assertEquals("device-1", previous.last().deviceId)
        val first = previous.first()
        val saved = remote.snapshot(first.id, first)
        assertEquals(revision, saved.revision)
        assertEquals(2, saved.data.obj("dailyHistory").length())
        assertEquals(67.4, saved.data.obj("weightHistory").obj("2026-12-01").getDouble("weight"), .001)
        assertTrue(saved.data.obj("settings").getBoolean("futureOption"))
        assertTrue(runCatching { remote.upload(payload(8), requireNotNull(revision).copy(version = previous.last().version), "stale") }.isFailure)
        assertEquals(revision, remote.latest()?.revision)
        remote.delete(previous.deletionFor(first))
        assertEquals(previous[1].version, remote.latest()?.version)
        val root = db.document("users/$uid/syncSnapshots/${first.id}")
        for (path in listOf("payload/main", "dailyHistory/2026-12", "dailyHistory/2027-01")) {
            assertFalse(db.document("${root.path}/$path").get(Source.SERVER).await().exists())
        }
        for (entry in previous.drop(1)) remote.delete(remote.snapshots().deletionFor(entry))
        assertNull(remote.latest())
        assertTrue(remote.snapshots().isEmpty())
    }

    @Test fun uploadAfterAnApiPromotionCannotDeleteAnUnseenMonth() = emulator { remote, db, uid ->
        val user = db.document("users/$uid")
        val base = payload(1)
        base.obj("dailyHistory").remove("2027-01-01")
        val start = remote.upload(base, null, "web")
        val time = start.version.lastModified + 1L
        user.update(mapOf("lastModified" to time, "deviceId" to "api")).await()
        val api = user.get(Source.SERVER).await().data!! - setOf("updatedAt", "deviceId", "lastModified")
        db.document("users/$uid/syncSnapshots/api").set(mapOf(
            "uploadedAt" to time, "deviceId" to "api", "id" to "api", "data" to api,
        )).await()
        val confirmed = requireNotNull(remote.latest())
        remote.upload(payload(2), confirmed.revision, "other-phone")
        val snapshots = remote.snapshots()
        remote.delete(snapshots.deletionFor(snapshots.first()))
        val promoted = requireNotNull(remote.latest())
        assertEquals(confirmed.version, promoted.version)
        assertNotEquals(confirmed.revision, promoted.revision)
        assertFalse(confirmed.data.obj("dailyHistory").has("2027-01-01"))
        assertTrue(promoted.data.obj("dailyHistory").has("2027-01-01"))
        val result = runCatching { remote.upload(confirmed.data, confirmed.revision, "phone") }
        assertTrue("確認した月以外を消してはいけない", result.isFailure)
        assertTrue(requireNotNull(remote.latest()).data.obj("dailyHistory").has("2027-01-01"))
        assertEquals(2, remote.snapshots().size)
    }

    @Test fun permissionAndMissingMonthsPreventPartialUpdates() = emulator { remote, db, uid ->
        val denied = runCatching { RemoteStore("different-account", db).latest() }.exceptionOrNull()
        assertEquals(FirebaseFirestoreException.Code.PERMISSION_DENIED, (denied as? FirebaseFirestoreException)?.code)
        val original = remote.upload(payload(1), null, "android")
        db.document("users/$uid/dailyHistory/2026-12").delete().await()
        assertTrue(runCatching { remote.latest() }.isFailure)
        assertTrue(runCatching { remote.upload(payload(2), original, "new") }.isFailure)
        assertEquals(original.version, remote.snapshots().single().version)
        assertEquals("android", db.document("users/$uid").get(Source.SERVER).await().getString("deviceId"))
    }
}
