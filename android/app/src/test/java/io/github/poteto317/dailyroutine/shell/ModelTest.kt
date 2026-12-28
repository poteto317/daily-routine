package io.github.poteto317.dailyroutine.shell

import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ModelTest {
    @Test fun recreatingUiSharesModelAndMissingCredentialsNeverGrantAccess() {
        val app = RuntimeEnvironment.getApplication()
        val store = ViewModelStore()
        fun model() = ViewModelProvider(store, AppModel.factory(app, NoEvents))[AppModel::class.java]
        val first = model()
        assertSame(first, model())
        assertNull(first.state.value.profile)
        assertNull(first.state.value.user)
        assertFalse(first.available)
        first.login(null)
        assertFalse(first.state.value.busy)
        assertNull(first.state.value.user)
        store.clear()
        assertNotSame(first, model())
        store.clear()
    }
}

private object NoEvents : DeviceEvents {
    override fun tick(data: JSONObject, local: JSONObject, now: java.time.LocalDateTime) {}
    override fun restore(data: JSONObject) {}
    override fun changed(uid: String, profile: io.github.poteto317.dailyroutine.core.Profile) {}
    override fun signedOut() {}
}
