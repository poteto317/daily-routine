package io.github.poteto317.dailyroutine.sync

data class RemoteVersion(val lastModified: Long, val deviceId: String)
data class RemoteSnapshot(val id: String, val uploadedAt: Long, val deviceId: String) {
    val version get() = RemoteVersion(uploadedAt, deviceId)
}

class RemoteChangedException : IllegalStateException("同期データが変更されました。最新の状態を確認してからやり直してください。")

/** 確認時点の削除対象、最新版と昇格候補をひとまとまりにする。 */
internal data class HistoryDeletion(
    val target: RemoteSnapshot,
    val head: RemoteSnapshot,
    val successor: RemoteSnapshot?,
) {
    val latest get() = target == head

    fun verify(history: List<RemoteSnapshot>) {
        if (history.deletionFor(target) != this) throw RemoteChangedException()
    }
}

internal fun List<RemoteSnapshot>.deletionFor(target: RemoteSnapshot): HistoryDeletion {
    if (target !in this) throw RemoteChangedException()
    return HistoryDeletion(target, first(), if (target == first()) getOrNull(1) else null)
}

internal typealias Fields = Map<String, Any?>
internal typealias Changes = Map<String, Fields?>
internal data class StoredData(val version: RemoteVersion, val data: Fields)
internal data class Upload(val version: RemoteVersion, val changes: Changes)
internal data class MonthlyData(val base: Fields, val months: Map<String, Fields>)

internal const val MAX_SNAPSHOTS = 5
private const val MISSING = "同期履歴の一部が見つかりません。"

/** read は同一トランザクションの取得処理。参照がすべて成功してから変更一式を返す。 */
internal class SyncDocuments(uid: String, private val serverTime: Any, private val read: (String) -> Fields?) {
    private val user = "users/${documentId(uid)}"
    private fun path(id: String) = "$user/syncSnapshots/${documentId(id)}"

    private fun hydrate(root: String, data: Fields, months: List<String>?, api: Boolean = false): Fields {
        if (months == null) return data.payload()
        // 本文が欠落した文書を「日次記録をすべて削除した」ものと判定しない。
        if (months.isEmpty()) data.payload()
        val merged = mutableMapOf<String, Any?>()
        var found = 0
        for (month in months) {
            val doc = read("$root/dailyHistory/$month") ?: continue
            found++
            val entries = doc["entries"].asFields()
            require(entries.isNotEmpty()) { MISSING }
            for ((date, day) in entries) {
                require(monthOf(date) == month && date !in merged) { MISSING }
                merged[date] = day
            }
        }
        // 初期の API 履歴では月一覧だけがあり、履歴を複製していない場合がある。
        if (api && months.isNotEmpty() && found == 0) return (data - "dailyHistory").payload()
        require(found == months.size) { MISSING }
        return (data + ("dailyHistory" to merged)).payload()
    }

    fun latest(): StoredData? {
        val fields = read(user) ?: return null
        return StoredData(remoteVersion(fields), hydrate(user, fields, fields.monthKeys()))
    }

    private fun metadata(id: String, expected: RemoteSnapshot?): Fields {
        val fields = requireNotNull(read(path(id))) { MISSING }
        if (expected != null && expected != snapshotMeta(id, fields)) throw RemoteChangedException()
        return fields
    }

    fun snapshot(id: String, expected: RemoteSnapshot? = null): StoredData {
        val meta = metadata(id, expected)
        val version = snapshotMeta(id, meta).version
        val root = path(id)
        val main = read("$root/payload/main")
        val source = if (main != null && "data" in main) main else meta
        val data = source["data"].asFields()
        // data.dailyHistoryMonths は API が複製した最新文書の索引。履歴の索引には使えない。
        val months = main?.monthKeys() ?: meta.monthKeys()
        val api = version.deviceId == "api"
        val restored = hydrate(root, data, months, api)
        // API は月別履歴を複製しない。同じ版を同期済みにする場合だけ、同一取引で欠けた項目を補う。
        // 別の版の履歴に最新の記録を混ぜると、過去の復元や削除時の昇格の内容が変わってしまう。
        if (api && "dailyHistory" !in restored) {
            val current = read(user)
            if (current != null && remoteVersion(current) == version) {
                val latest = hydrate(user, current, current.monthKeys())
                return StoredData(version, latest + restored)
            }
        }
        return StoredData(version, restored)
    }

    private fun latestFields(data: Fields, version: RemoteVersion): Fields = data + mapOf(
        "lastModified" to version.lastModified, "deviceId" to version.deviceId, "updatedAt" to serverTime,
    )

    private fun MutableMap<String, Fields?>.replaceLatest(
        split: MonthlyData, version: RemoteVersion, current: Fields?,
    ) {
        // 新しい Web 版の項目はサーバーに残す。端末の同期対象外の項目は追加しない。
        val base = (current.orEmpty() - "dailyHistory") + split.base
        this[user] = latestFields(base + ("dailyHistoryMonths" to split.months.keys.toList()), version)
        for ((month, doc) in split.months) this["$user/dailyHistory/$month"] = doc
        val removed = current?.monthKeys().orEmpty() - split.months.keys
        for (month in removed) this["$user/dailyHistory/$month"] = null
    }

    private fun MutableMap<String, Fields?>.removeSnapshot(target: RemoteSnapshot) {
        val root = path(target.id)
        val parent = metadata(target.id, target)
        val main = read("$root/payload/main")
        val months = parent.monthKeys().orEmpty() + main?.monthKeys().orEmpty()
        for (month in months.distinct()) this["$root/dailyHistory/$month"] = null
        this["$root/payload/main"] = null
        this[root] = null
    }

    fun upload(
        data: MonthlyData,
        expected: RemoteRevision?,
        deviceId: String,
        id: String,
        history: List<RemoteSnapshot>,
        now: Long,
    ): Upload {
        require(deviceId.isNotBlank())
        val current = read(user)
        if (current?.let(::remoteVersion) != expected?.version) throw RemoteChangedException()
        if (current != null) {
            val actual = hydrate(user, current, current.monthKeys())
            if (actual.contentTag() != expected?.contentTag) throw RemoteChangedException()
        }
        // 履歴の昇格や端末の時計の巻き戻りがあっても、新しい履歴を先頭にする。
        val newest = maxOf(expected?.version?.lastModified ?: 0, history.firstOrNull()?.uploadedAt ?: 0)
        val version = RemoteVersion(maxOf(now, newest + 1), deviceId)
        val root = path(id)
        val main = mapOf("data" to data.base, "dailyHistoryMonths" to data.months.keys.toList())
        val changes = buildMap<String, Fields?> {
            replaceLatest(data, version, current)
            // 移行中の Web クライアントが昇格時に親の data を読むため、本文は両方に保存する。
            put(root, main + mapOf(
                "id" to id, "uploadedAt" to version.lastModified, "deviceId" to deviceId, "updatedAt" to serverTime,
            ))
            put("$root/payload/main", main)
            for ((month, doc) in data.months) put("$root/dailyHistory/$month", doc)
            for (old in history.drop(MAX_SNAPSHOTS - 1)) removeSnapshot(old)
        }
        return Upload(version, changes)
    }

    fun delete(confirmed: HistoryDeletion, history: List<RemoteSnapshot>): Changes = buildMap {
        confirmed.verify(history)
        val target = confirmed.target
        removeSnapshot(target)
        if (!confirmed.latest) {
            // 一覧取得後、取引の直前に別端末が最新版を削除した場合も中断する。
            metadata(confirmed.head.id, confirmed.head)
            return@buildMap
        }
        val current = read(user) ?: return@buildMap
        if (remoteVersion(current) != target.version) return@buildMap

        val previous = current.monthKeys()
        hydrate(user, current, previous)
        val next = confirmed.successor
        if (next == null) {
            for (month in previous.orEmpty()) put("$user/dailyHistory/$month", null)
            put(user, null)
            return@buildMap
        }
        val promoted = snapshot(next.id, next)
        if ("dailyHistory" in promoted.data) {
            replaceLatest(splitHistory(promoted.data), promoted.version, current)
        } else {
            // 旧形式や API が扱わなかった日次履歴は既存の形式を含めて維持する。
            put(user, latestFields(current + promoted.data, promoted.version))
        }
    }
}
