package io.github.poteto317.dailyroutine.shell

import android.app.Application
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.ListenerRegistration
import io.github.poteto317.dailyroutine.auth.*
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.sync.*
import java.time.LocalDateTime
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.*

internal data class Notice(val id: SessionId, val message: String)

internal class AppModel private constructor(
    app: Application,
    private val events: DeviceEvents,
) : ViewModel() {
    private val auth = if (FirebaseApp.getApps(app).any { it.name == FirebaseApp.DEFAULT_APP_NAME }) {
        FirebaseAuth.getInstance()
    } else null
    val available = auth != null
    private val files = ProfileFiles(app)
    private val disk = Dispatchers.IO.limitedParallelism(1)
    private val ids = SessionIds()
    private val notices = Channel<Notice>(Channel.BUFFERED)
    val messages = notices.receiveAsFlow()
    private val screen = MutableStateFlow(AppState())
    val state = screen.asStateFlow()
    private var accountScope: CoroutineScope? = null
    private var writer: SessionWriter? = null
    private val listeners = mutableListOf<ListenerRegistration>()
    private val visible = MutableStateFlow(false)
    private val authChanged = FirebaseAuth.AuthStateListener { provider ->
        val user = provider.currentUser?.user()
        if (user != screen.value.user) select(user)
    }

    init {
        auth?.currentUser?.let { select(it.user()) }
        auth?.addAuthStateListener(authChanged)
    }

    private fun active(id: SessionId) = id.uid != null && ids.matches(id) && auth?.currentUser?.uid == id.uid
    private fun notice(text: String) { notices.trySend(Notice(screen.value.id, text)) }

    fun login(request: Credentials?) {
        val client = auth ?: return
        if (screen.value.busy || screen.value.user != null) return
        val error = request?.problem()
        screen.update { it.copy(busy = error == null, error = error) }
        if (error != null) return
        viewModelScope.launch {
            try {
                client.login(request)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (screen.value.user == null) screen.update { it.copy(busy = false, error = loginError(e)) }
            }
        }
    }

    fun logout() {
        val id = screen.value.id
        viewModelScope.launch {
            writer?.awaitWrites()
            if (active(id)) {
                auth?.signOut()
                if (ids.matches(id)) select(null)
            }
        }
    }

    fun retry() = select(auth?.currentUser?.user())
    fun foreground(value: Boolean) { visible.value = value }

    fun pageOpened(page: String) {
        val sync = screen.value.sync
        if (page == "sync-management" && sync?.state?.value?.listed == true) sync.list()
        screen.update { it.copy(now = LocalDateTime.now(japan)) }
    }

    fun session(state: AppState): SessionView? {
        val current = writer ?: return null
        if (state.profile == null || !active(state.id)) return null
        return AppSession(state, current, { active(state.id) }, ::notice)
    }

    private fun stopObservers() {
        accountScope?.cancel()
        accountScope = null
        listeners.forEach { it.remove() }
        listeners.clear()
        writer = null
    }

    private fun select(user: User?) {
        val oldUid = screen.value.id.uid
        val id = ids.switch(user?.uid)
        stopObservers()
        screen.value = AppState(id, user, busy = user != null)
        if (user == null || (oldUid != null && oldUid != user.uid)) events.signedOut()
        if (user == null) return
        val scope = CoroutineScope(viewModelScope.coroutineContext + SupervisorJob(viewModelScope.coroutineContext.job))
        accountScope = scope
        scope.launch {
            val store = try {
                withContext(disk) { files.open(user.uid) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                if (active(id)) screen.update {
                    it.copy(busy = false, error = "端末の記録を読み込めませんでした。記録の上書きを停止しました。")
                }
                return@launch
            }
            if (!active(id)) return@launch
            bind(scope, id, user, store)
        }
    }

    private fun bind(scope: CoroutineScope, id: SessionId, user: User, store: ProfileStore) {
        val valid = { active(id) }
        val edits = SessionWriter(scope, store, disk, valid, { saved ->
            if (screen.value.profile !== saved) {
                screen.update { it.copy(profile = saved) }
                events.changed(user.uid, saved)
            }
        }, ::notice)
        writer = edits
        val remote = RemoteStore(user.uid, isCurrent = valid)
        val sync = SyncCoordinator(
            scope, FirestoreGateway(remote), { store.current }, edits::commit, valid,
            ::notice, events::restore,
        )
        screen.update { it.copy(profile = store.current, sync = sync, busy = false) }
        listeners += remote.watch(sync::observed) { sync.watchFailed() }
        listeners += user.watchGrant { granted ->
            if (valid()) screen.update { it.copy(isAdmin = granted) }
        }
        scope.launch {
            try {
                user.registerProfile(valid)
            } catch (_: TimeoutCancellationException) {
                if (valid()) notice("プロフィールの確認がタイムアウトしました。")
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                if (valid()) notice("プロフィールを確認できませんでした。端末の記録は利用できます。")
            }
        }
        scope.launch { observeTime(edits, user) }
    }

    /** 起動中の更新を止める設定でも、日付変更時とバックグラウンド復帰時には再評価する。 */
    private suspend fun observeTime(edits: SessionWriter, user: User) {
        val interval = screen.map { state ->
            val profile = state.profile
            val minutes = profile?.data?.obj("settings")?.optInt("backgroundRefreshIntervalMinutes", 30) ?: 30
            minutes to profile?.let { events.timerDue(it.local) }
        }.distinctUntilChanged()
        visible.combine(interval) { showing, times -> showing to times }.collectLatest { (showing, times) ->
            val (minutes, due) = times
            while (showing && currentCoroutineContext().isActive) {
                val now = LocalDateTime.now(japan)
                screen.update { it.copy(now = now) }
                val before = edits.current
                edits.save({ data, local -> events.tick(data, local, now) }, {
                    if (edits.current === before) events.changed(user.uid, before)
                })
                delay(nextRefreshMillis(now, minutes, due))
            }
        }
    }

    override fun onCleared() {
        ids.switch(null)
        auth?.removeAuthStateListener(authChanged)
        stopObservers()
        notices.close()
    }

    companion object {
        fun factory(app: Application, events: DeviceEvents) = viewModelFactory {
            initializer { AppModel(app, events) }
        }
    }
}
