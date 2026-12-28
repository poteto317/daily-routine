package io.github.poteto317.dailyroutine.core

import org.json.JSONObject

enum class Direction { UPLOAD, DOWNLOAD, NONE, ASK }

/** 同期済みの編集番号を独立して保持する。時計が戻っても未送信の編集を検出できる。 */
data class Profile(
    val data: JSONObject,
    val local: JSONObject,
    val generation: Long = 0,
    val syncedGeneration: Long = 0,
    val editedAt: Long = 0,
    val remoteTime: Long? = null,
    val remoteDevice: String? = null,
    val device: String = id(),
    val syncedAt: Long = 0,
    val remoteTag: String? = null,
) {
    val dirty: Boolean get() = generation != syncedGeneration

    fun edit(time: Long, change: (JSONObject, JSONObject) -> Unit): Profile {
        val next = data.copyJson()
        val preferences = local.copyJson()
        change(next, preferences)
        val changed = !sameJson(data, next)
        val localChanged = !sameJson(local, preferences)
        if (!changed && !localChanged) return this
        return copy(
            data = if (changed) next.checkedPayload() else data,
            local = if (localChanged) preferences else local,
            generation = if (changed) generation + 1 else generation,
            editedAt = if (changed) maxOf(editedAt + 1, time) else editedAt,
        )
    }

    fun direction(time: Long?, source: String?, tag: String? = remoteTag): Direction {
        val changed = time != remoteTime || source != remoteDevice || tag != remoteTag
        return when {
            changed && (dirty || time == null) -> Direction.ASK
            changed -> Direction.DOWNLOAD
            dirty -> Direction.UPLOAD
            else -> Direction.NONE
        }
    }

    fun uploaded(sentGeneration: Long, time: Long, source: String, tag: String? = null): Profile {
        check(sentGeneration in syncedGeneration..generation)
        return copy(
            syncedGeneration = sentGeneration, syncedAt = System.currentTimeMillis(),
            remoteTime = time, remoteDevice = source, remoteTag = tag,
            editedAt = if (generation == sentGeneration) time else maxOf(editedAt, time + 1),
        )
    }

    fun downloaded(expected: Long, remote: JSONObject, time: Long, source: String, tag: String? = null): Profile {
        check(generation == expected) { "同期中に編集がありました。同期をやり直してください。" }
        return copy(
            data = mergePayload(data, remote),
            generation = generation + 1, syncedGeneration = generation + 1,
            editedAt = time, remoteTime = time, remoteDevice = source, remoteTag = tag, syncedAt = System.currentTimeMillis(),
        )
    }

    fun encode(): String = json(
        "format" to 1, "data" to data, "local" to local, "device" to device,
        "generation" to generation, "syncedGeneration" to syncedGeneration,
        "editedAt" to editedAt, "remoteTime" to remoteTime, "remoteDevice" to remoteDevice,
        "syncedAt" to syncedAt, "remoteTag" to remoteTag,
    ).toString()

    companion object {
        fun initial() = Profile(emptyPayload(), JSONObject())

        fun decode(raw: String): Profile = with(JSONObject(raw)) {
            require(getInt("format") == 1)
            Profile(
                data = getJSONObject("data").checkedPayload(), local = getJSONObject("local"),
                generation = getLong("generation"), syncedGeneration = getLong("syncedGeneration"),
                editedAt = getLong("editedAt"), remoteTime = if (isNull("remoteTime")) null else getLong("remoteTime"),
                remoteDevice = if (isNull("remoteDevice")) null else getString("remoteDevice"),
                device = getString("device"), syncedAt = getLong("syncedAt"),
                remoteTag = if (isNull("remoteTag")) null else getString("remoteTag"),
            ).also {
                require(it.syncedGeneration in 0..it.generation && it.device.isNotBlank())
                require((it.remoteTime == null) == (it.remoteDevice == null))
            }
        }
    }
}

/** 同期の変更と端末だけの設定を一度に保存する。書き込みに失敗したら公開値を変えない。 */
class ProfileStore(initial: Profile, private val persist: (String) -> Unit) {
    @Volatile var current = initial
        private set

    @Synchronized fun commit(change: (Profile) -> Profile): Profile {
        val next = change(current)
        if (next !== current) {
            persist(next.encode())
            current = next
        }
        return next
    }
}
