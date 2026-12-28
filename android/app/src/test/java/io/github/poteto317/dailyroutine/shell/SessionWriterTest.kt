package io.github.poteto317.dailyroutine.shell

import io.github.poteto317.dailyroutine.core.*
import kotlinx.coroutines.test.*
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException
import java.time.LocalDateTime

class SessionWriterTest {
    @Test fun staleScreensApplyChangesToLatestCopyInOrderAndNoMoreAfterLogout() = runTest {
        val store = ProfileStore(Profile.initial()) {}
        val ids = SessionIds()
        val first = ids.switch("a")
        val order = mutableListOf<Long>()
        val writer = SessionWriter(this, store, StandardTestDispatcher(testScheduler), { ids.matches(first) }, {
            order += it.generation
        }, { fail(it) })
        writer.save({ data, _ -> data.arr("routines").put(json("title" to "A")) })
        writer.save({ data, _ -> data.arr("routines").put(json("title" to "B")) })
        testScheduler.advanceUntilIdle()
        assertEquals(listOf(1L, 2L), order)
        assertEquals(listOf("A", "B"), store.current.data.objects("routines").map { it.getString("title") })
        writer.save({ _, _ -> fail("古い画面の操作を実行した") })
        ids.switch("b")
        ids.switch("a")
        testScheduler.advanceUntilIdle()
        assertEquals(2L, store.current.generation)
    }

    @Test fun failedWriteCannotTriggerSuccessfulCompletion() = runTest {
        val store = ProfileStore(Profile.initial()) { throw IOException() }
        val warnings = mutableListOf<String>()
        val writer = SessionWriter(this, store, StandardTestDispatcher(testScheduler), { true }, {
            fail("保存していない記録を表示した")
        }, { warnings += it })
        writer.save({ _, local -> local.put("key", "x") }, { fail("閉じてしまった") })
        testScheduler.advanceUntilIdle()
        assertEquals(1, warnings.size)
        assertFalse(store.current.local.has("key"))
    }

    @Test fun timerDeadlineWinsWhileItIsStillInTheFuture() {
        val now = LocalDateTime.parse("2026-12-28T16:59:55")
        val millis = now.atZone(japan).toInstant().toEpochMilli()
        assertEquals(2300L, nextRefreshMillis(now, 0, millis + 2300))
        assertEquals(60_000L, nextRefreshMillis(now, 1, millis - 20))
        assertEquals(60_000L, nextRefreshMillis(now, 1, millis + 130_000))
    }

    @Test fun midnightAlwaysWinsOverPeriodicRefreshAndElapsedTimeIsBounded() {
        val end = LocalDateTime.parse("2026-12-31T23:59:55")
        assertEquals(5000L, nextRefreshMillis(end, 0))
        assertEquals(5000L, nextRefreshMillis(end, 60))
        assertEquals(1800000L, nextRefreshMillis(end.minusHours(2), 30))
        assertEquals(7200000L + 5000, nextRefreshMillis(end.minusHours(2), 0))
    }
}
