package io.github.poteto317.dailyroutine.sync

import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.TransactionOptions
import java.net.SocketTimeoutException
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject

/** 旧形式で欠けている項目は含めない。端末に保存する際は core.mergePayload で統合する。 */
data class RemoteData(val version: RemoteVersion, val data: JSONObject) {
    internal val revision = RemoteRevision(version, data.toFields().contentTag())
}

class RemoteStore(
    private val uid: String,
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(),
    private val isCurrent: () -> Boolean = { true },
) {
    private val user = db.collection("users").document(documentId(uid))
    private val history = user.collection("syncSnapshots")
    private val once = TransactionOptions.Builder().setMaxAttempts(1).build()

    /** キャッシュからサーバー確認済みへの遷移だけでも通知を受け取る。 */
    fun watch(
        onChange: (RemoteVersion?) -> Unit,
        onError: (Exception) -> Unit,
    ): ListenerRegistration {
        val stopped = AtomicBoolean()
        val registration = user.addSnapshotListener(MetadataChanges.INCLUDE) { doc, error ->
            if (stopped.get() || !isCurrent()) return@addSnapshotListener
            if (error != null) {
                onError(error)
                return@addSnapshotListener
            }
            if (doc == null || doc.metadata.isFromCache || doc.metadata.hasPendingWrites()) return@addSnapshotListener
            val version = try {
                if (!doc.exists()) null else remoteVersion(
                    mapOf("lastModified" to doc.get("lastModified").asMillis(), "deviceId" to doc.get("deviceId")),
                )
            } catch (e: Exception) {
                onError(e)
                return@addSnapshotListener
            }
            onChange(version)
        }
        return ListenerRegistration {
            if (stopped.compareAndSet(false, true)) registration.remove()
        }
    }

    suspend fun latest(): RemoteData? = request { check ->
        transaction(check) { it.latest() to emptyMap() }?.toRemote()
    }

    /** expected が null なら、クラウドに同期文書がまだ存在しない場合だけ作成する。 */
    internal suspend fun upload(
        data: JSONObject,
        expected: RemoteRevision?,
        deviceId: String,
        allowLarge: Boolean = false,
    ): RemoteRevision = request { check ->
        val payload = data.toFields().payload(complete = true)
        val split = splitHistory(payload)
        val id = history.document().id
        split.checkSize(allowLarge, id, deviceId)
        val existing = listHistory(check, MAX_SNAPSHOTS + 5L)
        val tag = payload.contentTag()
        transaction(check) {
            val upload = it.upload(split, expected, deviceId, id, existing, System.currentTimeMillis())
            RemoteRevision(upload.version, tag) to upload.changes
        }
    }

    suspend fun snapshots(): List<RemoteSnapshot> = request { check -> listHistory(check) }

    suspend fun snapshot(id: String, expected: RemoteSnapshot? = null): RemoteData = request { check ->
        transaction(check) { it.snapshot(id, expected) to emptyMap() }.toRemote()
    }

    internal suspend fun delete(confirmed: HistoryDeletion): Unit = request { check ->
        val existing = listHistory(check)
        confirmed.verify(existing)
        transaction(check) { Unit to it.delete(confirmed, existing) }
    }

    private fun StoredData.toRemote() = RemoteData(version, data.toJson())

    private suspend fun listHistory(check: () -> Unit, limit: Long = MAX_SNAPSHOTS.toLong()): List<RemoteSnapshot> {
        check()
        val result = history.orderBy("uploadedAt", Query.Direction.DESCENDING)
            .limit(limit).get(Source.SERVER).await()
        check()
        require(!result.metadata.isFromCache && !result.metadata.hasPendingWrites()) { "履歴を確認できませんでした。" }
        return result.documents.map {
            snapshotMeta(it.id, mapOf("uploadedAt" to it.get("uploadedAt"), "deviceId" to it.get("deviceId")))
        }
    }

    private suspend fun <T> request(work: suspend (() -> Unit) -> T): T =
        withContext(Dispatchers.Default) { syncRequest(isCurrent, work) }

    /** 月別の取得と書き込みを同じサーバー取引で行う。オフラインキューと自動再試行は使わない。 */
    private suspend fun <T> transaction(check: () -> Unit, plan: (SyncDocuments) -> Pair<T, Changes>): T {
        check()
        return try {
            db.runTransaction(once) { tx ->
                check()
                val documents = SyncDocuments(uid, FieldValue.serverTimestamp()) { path ->
                    check()
                    tx.get(db.document(path)).fields().also { check() }
                }
                val (value, changes) = plan(documents)
                for ((path, fields) in changes) {
                    check()
                    val ref = db.document(path)
                    if (fields == null) tx.delete(ref) else tx.set(ref, fields)
                }
                // Task.await のキャンセルだけでは SDK 内のコールバックは停止しない。
                check()
                value
            }.await()
        } catch (e: FirebaseFirestoreException) {
            if (e.code == FirebaseFirestoreException.Code.ABORTED) throw RemoteChangedException()
            throw e
        }
    }
}

private fun Any?.asMillis() = if (this is Timestamp) toDate().time else this

private fun DocumentSnapshot.fields(): Fields? {
    require(!metadata.isFromCache && !metadata.hasPendingWrites()) { "サーバーの状態を確認できませんでした。" }
    if (!exists()) return null
    val fields = requireNotNull(data)
    val modified = fields["lastModified"]
    return if (modified is Timestamp) fields + ("lastModified" to modified.asMillis()) else fields
}

internal suspend fun <T> syncRequest(
    isCurrent: () -> Boolean,
    work: suspend (() -> Unit) -> T,
): T {
    val completed = withTimeoutOrNull(30_000L) {
        val context = currentCoroutineContext()
        val check = {
            context.ensureActive()
            if (!isCurrent()) throw CancellationException("アカウントが切り替わりました。")
        }
        check()
        val value = work(check)
        check()
        Result.success(value)
    }
    if (completed == null) throw SocketTimeoutException("同期がタイムアウトしました。最新の状態を確認してください。")
    return completed.getOrThrow()
}
