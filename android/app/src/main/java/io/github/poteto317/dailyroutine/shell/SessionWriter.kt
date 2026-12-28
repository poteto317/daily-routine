package io.github.poteto317.dailyroutine.shell

import io.github.poteto317.dailyroutine.core.Profile
import io.github.poteto317.dailyroutine.core.japan
import io.github.poteto317.dailyroutine.core.ProfileStore
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject
import java.time.Duration
import java.time.LocalDateTime

internal fun nextRefreshMillis(now: LocalDateTime, minutes: Int, timerDue: Long? = null): Long {
    val midnight = Duration.between(now, now.toLocalDate().plusDays(1).atStartOfDay()).toMillis()
    val period = if (minutes in 1..60) minutes * 60_000L else Long.MAX_VALUE
    val current = now.atZone(japan).toInstant().toEpochMilli()
    val timer = timerDue?.takeIf { it > current }?.let { it - current } ?: Long.MAX_VALUE
    return minOf(midnight, period, timer).coerceAtLeast(1)
}

internal class SessionWriter(
    private val scope: CoroutineScope,
    private val store: ProfileStore,
    private val io: CoroutineDispatcher,
    private val active: () -> Boolean,
    private val publish: (Profile) -> Unit,
    private val warning: (String) -> Unit,
) {
    private val queue = Mutex()
    val current get() = store.current

    /** ファイル確定と表示順を一致させる。同時に進む同期処理もここから保存する。 */
    suspend fun commit(change: (Profile) -> Profile): Profile = queue.withLock {
        val saved = withContext(io) {
            if (!active()) throw CancellationException()
            store.commit(change)
        }
        if (!active()) throw CancellationException()
        publish(saved)
        saved
    }

    suspend fun awaitWrites() = queue.withLock { Unit }

    fun save(
        change: (JSONObject, JSONObject) -> Unit,
        onSaved: () -> Unit = {},
        onFailed: (String) -> Unit = warning,
    ) {
        if (!active()) return
        scope.launch {
            val written = try {
                commit { it.edit(System.currentTimeMillis(), change) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val hint = (e as? IllegalArgumentException)?.message?.takeIf {
                    it.length in 1..140 && it.contains(Regex("[ぁ-んァ-ヶー]"))
                }
                if (active()) onFailed(hint ?: "端末に保存できませんでした。入力内容と空き容量を確認してください。")
                return@launch
            }
            if (active() && current === written) onSaved()
        }
    }
}
