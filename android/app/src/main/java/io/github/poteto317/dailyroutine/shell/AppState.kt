package io.github.poteto317.dailyroutine.shell

import io.github.poteto317.dailyroutine.auth.User
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.sync.SyncCoordinator
import org.json.JSONObject
import java.time.LocalDateTime

internal interface DeviceEvents {
    fun timerDue(local: JSONObject): Long? = null
    fun tick(data: JSONObject, local: JSONObject, now: LocalDateTime)
    fun restore(data: JSONObject)
    fun changed(uid: String, profile: Profile)
    fun signedOut()
}

internal data class AppState(
    val id: SessionId = SessionId(null, 0),
    val user: User? = null,
    val profile: Profile? = null,
    val isAdmin: Boolean = false,
    val sync: SyncCoordinator? = null,
    val now: LocalDateTime = LocalDateTime.now(japan),
    val busy: Boolean = false,
    val error: String? = null,
)

internal class AppSession(
    state: AppState,
    private val writer: SessionWriter,
    private val active: () -> Boolean,
    private val notify: (String) -> Unit,
) : SessionView {
    private val user = requireNotNull(state.user)
    private val record = requireNotNull(state.profile)
    override val now = state.now
    override fun actionNow(): LocalDateTime = LocalDateTime.now(japan)
    override val data = record.data
    override val local = record.local
    override val isAdmin = state.isAdmin
    override val uid = user.uid
    override val isAnonymous = user.anonymous
    override val email = user.email
    override fun isCurrent() = active()
    override fun message(text: String) { if (active()) notify(text) }
    override fun editBoth(change: (data: JSONObject, local: JSONObject) -> Unit) = writer.save(change)
    override fun saveLocal(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) =
        writer.save({ _, local -> local.change() }, onSaved, onFailed)
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) =
        writer.save({ data, _ -> data.change() }, onSaved, onFailed)
}
