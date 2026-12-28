package io.github.poteto317.dailyroutine.sync

import com.google.firebase.firestore.FirebaseFirestoreException
import io.github.poteto317.dailyroutine.core.Direction
import io.github.poteto317.dailyroutine.core.Profile
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.SocketTimeoutException

internal interface SyncGateway {
    suspend fun latest(): RemoteData?
    suspend fun upload(data: JSONObject, expected: RemoteRevision?, deviceId: String, allowLarge: Boolean): RemoteRevision
    suspend fun snapshots(): List<RemoteSnapshot>
    suspend fun snapshot(expected: RemoteSnapshot): RemoteData
    suspend fun delete(expected: HistoryDeletion)
}

internal class FirestoreGateway(private val remote: RemoteStore) : SyncGateway {
    override suspend fun latest() = remote.latest()
    override suspend fun upload(data: JSONObject, expected: RemoteRevision?, deviceId: String, allowLarge: Boolean) =
        remote.upload(data, expected, deviceId, allowLarge)
    override suspend fun snapshots() = remote.snapshots()
    override suspend fun snapshot(expected: RemoteSnapshot) = remote.snapshot(expected.id, expected)
    override suspend fun delete(expected: HistoryDeletion) = remote.delete(expected)
}

internal enum class Mode { UPLOAD, DOWNLOAD, SMART }
internal sealed interface Pending
internal data class Transfer(
    val generation: Long, val revision: RemoteRevision?, val direction: Direction,
    val large: Boolean = false, val bothEdited: Boolean = false,
) : Pending
internal data class HistoryAction(
    val generation: Long, val entry: RemoteSnapshot, val deletion: HistoryDeletion?,
) : Pending

internal data class SyncState(
    val busy: Boolean = false,
    val pending: Pending? = null,
    val history: List<RemoteSnapshot> = emptyList(),
    val listed: Boolean = false,
    val remote: RemoteVersion? = null,
    val checked: Boolean = false,
    val remoteTag: String? = null,
    val issue: String? = null,
)

/** アカウントごとに1つ作り、画面を開き直しても同じ操作の結果を受け取る。 */
internal class SyncCoordinator(
    private val scope: CoroutineScope,
    private val gateway: SyncGateway,
    private val profile: () -> Profile,
    private val commit: suspend ((Profile) -> Profile) -> Profile,
    private val active: () -> Boolean,
    private val message: (String) -> Unit,
    private val migrate: (JSONObject) -> Unit = {},
) {
    private val status = MutableStateFlow(SyncState())
    val state = status.asStateFlow()
    private var awaitingInitialDownload = true
    private var observation = 0L

    fun observed(version: RemoteVersion?) {
        if (!active()) return
        observation++
        status.update {
            it.copy(checked = true, remote = version, remoteTag = if (it.remote == version) it.remoteTag else null)
        }
        tryInitialDownload()
    }

    /** 初回に記録を観測したとき、または先に始まった履歴取得が終わったときに再判定する。 */
    private fun tryInitialDownload() {
        val observed = state.value
        if (!awaitingInitialDownload || !active() || !observed.checked || observed.busy) return
        awaitingInitialDownload = false
        val version = observed.remote ?: return
        val local = profile()
        if (local.dirty || local.syncedAt != 0L) return
        run {
            val latest = gateway.latest() ?: throw RemoteChangedException()
            requireSame(local.generation)
            if (!state.value.checked || state.value.remote != version || latest.version != version) {
                throw RemoteChangedException()
            }
            apply(local.generation, latest, "クラウドから記録を取得しました。")
        }
    }

    fun watchFailed() {
        if (!active()) return
        observation++
        status.update { it.copy(checked = false, issue = "クラウドの変更を確認できません。") }
    }

    /** 取得中に監視先が変わった場合、先に開始した要求の結果を表示や端末に採用しない。 */
    private suspend fun readLatest(): RemoteData? {
        val before = observation
        val value = gateway.latest()
        val observed = state.value
        if (before != observation && (!observed.checked || observed.remote != value?.version)) {
            throw RemoteChangedException()
        }
        return value
    }

    fun request(mode: Mode) = run {
        awaitingInitialDownload = false
        val local = profile()
        val remote = readLatest()
        requireSame(local.generation)
        val version = remote?.version
        val revision = remote?.revision
        val recommended = local.direction(version?.lastModified, version?.deviceId, revision?.contentTag)
        status.update { it.copy(remote = version, remoteTag = revision?.contentTag, checked = true) }
        val choice = when (mode) {
            Mode.UPLOAD -> Direction.UPLOAD
            Mode.DOWNLOAD -> Direction.DOWNLOAD
            Mode.SMART -> recommended
        }
        when {
            choice == Direction.NONE -> message(if (remote == null) "同期する記録がありません。" else "同期済みです。")
            choice == Direction.DOWNLOAD && remote == null -> message("クラウドに記録がありません。")
            else -> status.update {
                it.copy(pending = Transfer(local.generation, revision, choice, bothEdited = recommended == Direction.ASK))
            }
        }
    }

    fun list() = run(onIdle = ::tryInitialDownload, invalidateVersionOnFailure = false) { loadList() }

    private suspend fun loadList() {
        val history = gateway.snapshots()
        if (active()) status.update { it.copy(history = history, listed = true) }
    }

    fun askHistory(entry: RemoteSnapshot, delete: Boolean) {
        if (!active() || state.value.busy || entry !in state.value.history) return
        awaitingInitialDownload = false
        val plan = if (delete) state.value.history.deletionFor(entry) else null
        status.update { it.copy(pending = HistoryAction(profile().generation, entry, plan)) }
    }

    fun cancel() = status.update { it.copy(pending = null) }

    fun confirm(choice: Direction? = null) {
        val pending = state.value.pending ?: return
        cancel()
        run {
            when (pending) {
                is Transfer -> {
                    requireSame(pending.generation)
                    val direction = choice ?: pending.direction
                    require(pending.direction == Direction.ASK || direction == pending.direction)
                    when (direction) {
                        Direction.UPLOAD -> push(pending)
                        Direction.DOWNLOAD -> {
                            val fresh = readLatest() ?: throw RemoteChangedException()
                            if (fresh.revision != pending.revision) throw RemoteChangedException()
                            apply(pending.generation, fresh, "端末にダウンロードしました。")
                        }
                        else -> Unit
                    }
                }
                is HistoryAction -> if (pending.deletion != null) {
                    try {
                        gateway.delete(pending.deletion)
                    } catch (changed: RemoteChangedException) {
                        if (active()) status.update { it.copy(listed = false, history = emptyList()) }
                        throw changed
                    }
                    if (!active()) return@run
                    status.update { it.copy(listed = false, history = it.history - pending.entry) }
                    message("同期履歴を削除しました。")
                    loadList()
                } else {
                    requireSame(pending.generation)
                    apply(pending.generation, gateway.snapshot(pending.entry), "この端末に履歴を復元しました。", history = true)
                }
            }
        }
    }

    private suspend fun push(pending: Transfer) {
        val local = profile()
        val before = observation
        val revision = try {
            gateway.upload(local.data, pending.revision, local.device, pending.large)
        } catch (_: LargeUploadException) {
            requireSame(pending.generation)
            status.update { it.copy(pending = pending.copy(large = true, direction = Direction.UPLOAD)) }
            return
        }
        if (!active()) return
        val version = revision.version
        val saved = commit {
            it.uploaded(local.generation, version.lastModified, version.deviceId, revision.contentTag)
        }
        if (!active()) return
        status.update {
            if (before == observation) it.copy(listed = false, remote = version, remoteTag = revision.contentTag, checked = true)
            else it.copy(listed = false)
        }
        message(if (saved.dirty) "送信中に編集した記録がまだ端末にあります。" else "クラウドにアップロードしました。")
    }

    private suspend fun apply(generation: Long, value: RemoteData, success: String, history: Boolean = false) {
        requireSame(generation)
        val saved = commit {
            // キューの待機中にも監視結果は変化する。履歴の明示復元だけは過去の版を許可する。
            val observed = state.value
            if (!history && (!observed.checked || observed.remote != value.version)) throw RemoteChangedException()
            it.downloaded(generation, value.data, value.version.lastModified, value.version.deviceId, value.revision.contentTag)
                .edit(System.currentTimeMillis()) { data, _ -> migrate(data) }
        }
        if (active()) message(if (saved.dirty) success + "端末で補正した日付の変更は未送信です。" else success)
    }

    private fun requireSame(generation: Long) {
        if (!active()) throw CancellationException()
        if (profile().generation != generation) throw RemoteChangedException()
    }

    private fun run(
        onIdle: () -> Unit = {},
        invalidateVersionOnFailure: Boolean = true,
        operation: suspend () -> Unit,
    ) {
        if (!active() || state.value.busy || state.value.pending != null) return
        val before = observation
        status.update { it.copy(busy = true, issue = null) }
        scope.launch {
            try {
                operation()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (active()) {
                    val text = when (e) {
                        is RemoteChangedException -> "同期中に変更がありました。もう一度確認してください。"
                        is SocketTimeoutException -> "時間内に完了しませんでした。再試行前にクラウドの状態を確認してください。"
                        is FirebaseFirestoreException -> when (e.code) {
                            FirebaseFirestoreException.Code.PERMISSION_DENIED -> "操作の権限がありません。再ログインしてください。"
                            FirebaseFirestoreException.Code.RESOURCE_EXHAUSTED -> "保存容量または利用上限を確認してください。"
                            else -> "同期できませんでした。通信状態を確認し、再試行してください。"
                        }
                        is IllegalArgumentException -> "記録の形式・容量または履歴の欠けを確認してください。"
                        else -> "同期できませんでした。保存先の状態を確認してください。"
                    }
                    val invalidate = invalidateVersionOnFailure && before == observation
                    status.update { it.copy(issue = text, checked = it.checked && !invalidate) }
                    message(text)
                }
            } finally {
                status.update { it.copy(busy = false) }
                if (active()) onIdle()
            }
        }
    }
}
