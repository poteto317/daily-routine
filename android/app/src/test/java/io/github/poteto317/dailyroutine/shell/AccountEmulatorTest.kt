package io.github.poteto317.dailyroutine.shell

import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.*
import io.github.poteto317.dailyroutine.account.*
import io.github.poteto317.dailyroutine.auth.Credentials
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.sync.RemoteStore
import java.time.LocalDateTime
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.tasks.await
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.LooperMode

/** 端末保存と Firebase の実装を通して、ログイン A → B → A と初回取得を確認する。 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@LooperMode(LooperMode.Mode.INSTRUMENTATION_TEST)
class AccountEmulatorTest {
    @Test fun loginAndLogoutKeepLocalFilesSeparateAndIgnoreOldCallbacks() = runBlocking {
        assumeTrue(System.getenv("FIRESTORE_EMULATOR_HOST") == "127.0.0.1:18080" &&
            System.getenv("FIREBASE_AUTH_EMULATOR_HOST") == "127.0.0.1:19099")
        val application = RuntimeEnvironment.getApplication()
        check(FirebaseApp.getApps(application).none { it.name == FirebaseApp.DEFAULT_APP_NAME })
        val app = FirebaseApp.initializeApp(application, FirebaseOptions.Builder()
            .setProjectId("demo-daily-routine").setApplicationId("1:100000000000:android:0000000000000000")
            .setApiKey("fake-" + id()).build())
        val auth = FirebaseAuth.getInstance(app)
        auth.useEmulator("127.0.0.1", 19099)
        val db = FirebaseFirestore.getInstance(app)
        db.firestoreSettings = FirebaseFirestoreSettings.Builder()
            .setLocalCacheSettings(MemoryCacheSettings.newBuilder().build()).build()
        db.useEmulator("127.0.0.1", 18080)
        val store = ViewModelStore()
        val model = withContext(Dispatchers.Main) {
            ViewModelProvider(store, AppModel.factory(application, QuietDevice))[AppModel::class.java]
        }
        val credentials = Credentials("qa-${id()}@example.com", id(), register = true)
        suspend fun login(request: Credentials?): Session = withTimeout(30_000) {
            withContext(Dispatchers.Main) { model.login(request) }
            val live = model.state.first { it.profile != null || it.error != null }
            assertNull(live.error)
            ActiveSession(requireNotNull(model.session(live)))
        }
        suspend fun logout() = withTimeout(30_000) {
            withContext(Dispatchers.Main) { model.logout() }
            model.state.first { it.user == null }
        }
        try {
            val a = login(credentials)
            assertFalse(a.isAdmin)
            assertFalse(a.isAnonymous)
            val account = db.document("accounts/${a.uid}")
            withTimeout(30_000) {
                while (!account.get(Source.SERVER).await().exists()) delay(100)
            }
            assertEquals(credentials.email, account.get(Source.SERVER).await().getString("email"))
            val remote = RemoteStore(a.uid)
            val payload = emptyPayload().apply { obj("settings").put("theme", "dark") }
            remote.upload(payload, null, "web")
            logout()
            val b = login(null)
            assertTrue(b.isAnonymous)
            assertNotEquals(a.uid, b.uid)
            withContext(Dispatchers.Main) {
                b.editLocal { put("onlyOnB", true) }
                b.edit { obj("settings").put("theme", "auto") }
            }
            logout()
            val again = login(Credentials(credentials.email, credentials.password, register = false))
            assertEquals(a.uid, again.uid)
            val updated = withTimeout(30_000) { model.state.first { (it.profile?.syncedAt ?: 0L) > 0L } }
            assertEquals("dark", updated.profile!!.data.obj("settings").getString("theme"))
            assertFalse(updated.profile.local.has("onlyOnB"))
            assertFalse(a.isCurrent())
            assertFalse(b.isCurrent())
            assertTrue(again.isCurrent())
            a.edit { error("旧セッションから編集された") }

            val existing = again.loadKeys()
            assertTrue(existing.isEmpty())
            val key = IssuedKey.generate(true)
            again.updateKeys(existing, key.info(System.currentTimeMillis()))
            key.erase()
            val registered = again.loadKeys()
            assertTrue(registered.single().readOnly)
            again.updateKeys(registered, null)
            assertTrue(again.loadKeys().isEmpty())
            logout()
            val saved = ProfileFiles(application).open(b.uid).current
            assertTrue(saved.local.getBoolean("onlyOnB"))
            assertTrue(saved.dirty)
            assertEquals("auto", saved.data.obj("settings").getString("theme"))
        } finally {
            withContext(Dispatchers.Main) { store.clear() }
            auth.signOut()
            db.terminate().await()
            app.delete()
        }
    }
}

private object QuietDevice : DeviceEvents {
    override fun tick(data: JSONObject, local: JSONObject, now: LocalDateTime) {}
    override fun restore(data: JSONObject) {}
    override fun changed(uid: String, profile: Profile) {}
    override fun signedOut() {}
}

private class ActiveSession(view: SessionView) : Session, SessionView by view {
    override fun navigate(page: String) = Unit
    override fun back() = Unit
}
