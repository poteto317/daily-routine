package io.github.poteto317.dailyroutine.sync

import io.github.poteto317.dailyroutine.core.*
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException

@OptIn(ExperimentalCoroutinesApi::class)
class CoordinatorTest {
    private class Cloud : SyncGateway {
        var latest = RemoteData(RemoteVersion(10, "web"), json("journalHistory" to json("day" to "新")))
        var writeCount = 0
        var reject = false
        var large = false
        var onRead: () -> Unit = {}
        var onWrite: () -> Unit = {}
        var removed = false
        override suspend fun latest(): RemoteData = latest.also { onRead() }
        override suspend fun upload(data: JSONObject, expected: RemoteRevision?, deviceId: String, allowLarge: Boolean): RemoteRevision {
            if (expected != latest.revision) throw RemoteChangedException()
            if (large && !allowLarge) throw LargeUploadException(800000)
            if (reject) throw IOException()
            writeCount++
            onWrite()
            latest = RemoteData(RemoteVersion(20, deviceId), data)
            return latest.revision
        }
        var historyUnavailable = false
        override suspend fun snapshots(): List<RemoteSnapshot> {
            if (historyUnavailable) throw IOException()
            return listOf(RemoteSnapshot("s", 4, "web"))
        }
        override suspend fun snapshot(expected: RemoteSnapshot) = RemoteData(expected.version, json("presets" to emptyList<String>()))
        override suspend fun delete(expected: HistoryDeletion) { removed = true }
    }
    private val cloud = Cloud()
    private val store = ProfileStore(Profile.initial()) {}
    private val messages = mutableListOf<String>()
    private var active = true
    private fun edit() = store.commit { state ->
        state.edit(1) { data, _ -> data.put("journalHistory", json("day" to id())) }
    }

    private fun TestScope.engine() = SyncCoordinator(this, cloud, { store.current }, { store.commit(it) }, { active }, { messages.add(it) })

    @Test fun historyListDoesNotConsumeFirstDownload() = runTest {
        val sync = engine()
        sync.list()
        advanceUntilIdle()
        sync.observed(cloud.latest.version)
        advanceUntilIdle()
        assertEquals("新", store.current.data.obj("journalHistory").getString("day"))
        assertEquals(1, messages.size)
    }

    @Test fun downloadUsesMostRecentObservationWhileListingHistory() = runTest {
        val sync = engine()
        sync.list()
        sync.observed(cloud.latest.version)
        cloud.latest = RemoteData(RemoteVersion(13, "other"), json("journalHistory" to json("day" to "更新")))
        sync.observed(cloud.latest.version)
        advanceUntilIdle()
        assertEquals("更新", store.current.data.obj("journalHistory").getString("day"))
        assertEquals(1, messages.size)
        assertEquals(1, sync.state.value.history.size)
    }

    @Test fun unavailableHistoryDoesNotDiscardAValidDocumentObservation() = runTest {
        val sync = engine()
        cloud.historyUnavailable = true
        sync.list()
        sync.observed(cloud.latest.version)
        advanceUntilIdle()
        assertEquals("新", store.current.data.obj("journalHistory").getString("day"))
        assertFalse(sync.state.value.listed)
        assertTrue(sync.state.value.checked)
    }

    @Test fun incomingNewerSnapshotDuringFirstReadCancelsOldResult() = runTest {
        val sync = engine()
        cloud.onRead = { sync.observed(RemoteVersion(200, "other")) }
        sync.observed(cloud.latest.version)
        advanceUntilIdle()
        assertEquals(0L, store.current.syncedAt)
        assertNotNull(sync.state.value.issue)
    }

    @Test fun initialDownloadNeverReplacesEditsOrAnExpiredSessionWhileListing() = runTest {
        val first = engine()
        first.list()
        first.observed(cloud.latest.version)
        active = false
        advanceUntilIdle()
        assertEquals(0L, store.current.syncedAt)
        active = true
        val second = engine()
        second.list()
        second.observed(cloud.latest.version)
        val edited = edit()
        advanceUntilIdle()
        assertSame(edited, store.current)
        assertTrue(messages.isEmpty())
    }

    @Test fun manualTransferAndHistoryChoiceDisableDelayedAutoDownload() = runTest {
        val first = engine()
        first.request(Mode.UPLOAD)
        advanceUntilIdle()
        first.cancel()
        first.observed(cloud.latest.version)
        advanceUntilIdle()
        assertEquals(0L, store.current.syncedAt)
        val second = engine()
        second.list()
        advanceUntilIdle()
        second.askHistory(second.state.value.history.single(), delete = false)
        second.cancel()
        second.observed(cloud.latest.version)
        advanceUntilIdle()
        assertEquals(0L, store.current.syncedAt)
    }

    @Test fun automaticDownloadOnlyOnceWithoutLocalChanges() = runTest {
        val sync = engine()
        sync.observed(cloud.latest.version)
        advanceUntilIdle()
        assertEquals("新", store.current.data.obj("journalHistory").getString("day"))
        edit()
        val original = store.current
        sync.observed(RemoteVersion(12, "web"))
        advanceUntilIdle()
        assertSame(original, store.current)
    }

    @Test fun restoredDataChangesOnlyMarkRealMigrationsForUpload() = runTest {
        fun recovering(change: (JSONObject) -> Unit) = SyncCoordinator(
            this, cloud, { store.current }, { store.commit(it) }, { active }, { messages.add(it) }, change,
        )
        val engine = recovering { data -> data.obj("journalHistory").put("moved", "補正") }
        engine.observed(cloud.latest.version)
        advanceUntilIdle()
        assertTrue(store.current.dirty)
        assertEquals("補正", store.current.data.obj("journalHistory").optString("moved"))
        assertTrue(messages.last().contains("未送信"))
        assertFalse(cloud.latest.data.obj("journalHistory").has("moved"))
        assertEquals(Direction.UPLOAD, store.current.direction(10, "web"))
        val unchanged = recovering { }
        unchanged.request(Mode.DOWNLOAD)
        advanceUntilIdle()
        unchanged.confirm(Direction.DOWNLOAD)
        advanceUntilIdle()
        assertFalse(store.current.dirty)
    }

    @Test fun sameApiVersionWithAnotherMonthIsNotTheSameRevision() = runTest {
        val sync = engine()
        val version = RemoteVersion(99, "api")
        cloud.latest = RemoteData(version, emptyPayload())
        sync.observed(version)
        advanceUntilIdle()
        val reopened = Profile.decode(store.current.encode())
        val phone = ProfileStore(reopened) {}
        val next = SyncCoordinator(this, cloud, { phone.current }, { phone.commit(it) }, { active }, { messages.add(it) })
        next.request(Mode.SMART)
        advanceUntilIdle()
        assertNull(next.state.value.pending)
        assertFalse(next.state.value.changedSince(phone.current))
        val changed = cloud.latest.data.copyJson()
        changed.obj("dailyHistory").put("2026-12-09", json("date" to "2026-12-09", "completedRoutineIds" to listOf("r")))
        cloud.latest = RemoteData(version, changed)
        next.request(Mode.SMART)
        advanceUntilIdle()
        assertTrue(next.state.value.changedSince(phone.current))
        assertEquals(Direction.DOWNLOAD, (next.state.value.pending as? Transfer)?.direction)
        next.cancel()
        phone.commit { it.edit(120) { data, _ -> data.obj("settings").put("theme", "dark") } }
        next.request(Mode.SMART)
        advanceUntilIdle()
        val conflict = next.state.value.pending as Transfer
        assertEquals(Direction.ASK, conflict.direction)
        assertTrue(conflict.bothEdited)
        assertEquals(0, cloud.writeCount)
    }

    @Test fun downloadConfirmationDoesNotApplyDifferentDataWithIdenticalMetadata() = runTest {
        val sync = engine()
        sync.request(Mode.DOWNLOAD)
        advanceUntilIdle()
        val before = store.current
        cloud.latest = RemoteData(cloud.latest.version, json("settings" to json("theme" to "dark")))
        sync.confirm(Direction.DOWNLOAD)
        advanceUntilIdle()
        assertSame(before, store.current)
        assertNotNull(sync.state.value.issue)
    }

    @Test fun conflictOrFailureNeverDiscardsLocalChanges() = runTest {
        val sync = engine()
        val edited = edit()
        sync.request(Mode.SMART)
        advanceUntilIdle()
        assertEquals(Direction.ASK, (sync.state.value.pending as Transfer).direction)
        sync.cancel()
        assertSame(edited, store.current)
        assertEquals(0, cloud.writeCount)
        cloud.reject = true
        sync.request(Mode.UPLOAD)
        advanceUntilIdle()
        sync.confirm(Direction.UPLOAD)
        advanceUntilIdle()
        assertSame(edited, store.current)
        sync.observed(cloud.latest.version)
        advanceUntilIdle()
        assertSame(edited, store.current)
        assertFalse(sync.state.value.busy)
        assertTrue(messages.isNotEmpty())
    }

    @Test fun downloadChecksForNewerEditsAndNewSessions() = runTest {
        val sync = engine()
        cloud.onRead = { edit() }
        sync.request(Mode.DOWNLOAD)
        advanceUntilIdle()
        assertNull(sync.state.value.pending)
        assertTrue(store.current.dirty)
        val edited = store.current
        cloud.onRead = { active = false }
        sync.request(Mode.DOWNLOAD)
        advanceUntilIdle()
        assertNull(sync.state.value.pending)
        assertSame(edited, store.current)
    }

    @Test fun aStaleManualReadCannotHideANewerObservationOrOfferItForDownload() = runTest {
        val sync = engine()
        val newer = RemoteVersion(72, "web2")
        cloud.onRead = { sync.observed(newer) }
        sync.request(Mode.DOWNLOAD)
        advanceUntilIdle()
        assertEquals(newer, sync.state.value.remote)
        assertTrue(sync.state.value.checked)
        assertNotNull(sync.state.value.issue)
        assertNull(sync.state.value.pending)
        assertEquals(0L, store.current.syncedAt)
    }

    @Test fun aCloudChangeDuringConfirmationPreventsAnOutdatedDownload() = runTest {
        val sync = engine()
        sync.request(Mode.DOWNLOAD)
        advanceUntilIdle()
        val newer = RemoteVersion(72, "web2")
        cloud.onRead = { sync.observed(newer) }
        sync.confirm(Direction.DOWNLOAD)
        advanceUntilIdle()
        assertEquals(newer, sync.state.value.remote)
        assertEquals(0L, store.current.syncedAt)
        assertNotNull(sync.state.value.issue)
    }

    private fun TestScope.observeBeforeCommit(): SyncCoordinator {
        lateinit var sync: SyncCoordinator
        sync = SyncCoordinator(this, cloud, { store.current }, { change ->
            sync.observed(RemoteVersion(72, "web2"))
            store.commit(change)
        }, { active }, { messages.add(it) })
        return sync
    }

    private fun TestScope.assertStaleDownloadCancelled(sync: SyncCoordinator) {
        val before = store.current
        advanceUntilIdle()
        assertSame(before, store.current)
        assertEquals(0L, store.current.syncedAt)
        assertEquals(RemoteVersion(72, "web2"), sync.state.value.remote)
        assertTrue(sync.state.value.checked)
        assertNotNull(sync.state.value.issue)
    }

    @Test fun initialDownloadRechecksCloudAfterWaitingForTheWriteQueue() = runTest {
        val sync = observeBeforeCommit()
        sync.observed(cloud.latest.version)
        assertStaleDownloadCancelled(sync)
    }

    @Test fun manualDownloadRechecksCloudAfterWaitingForTheWriteQueue() = runTest {
        val sync = observeBeforeCommit()
        sync.request(Mode.DOWNLOAD)
        advanceUntilIdle()
        sync.confirm(Direction.DOWNLOAD)
        assertStaleDownloadCancelled(sync)
    }

    @Test fun explicitHistoryCanStillRestoreAnOlderVersion() = runTest {
        val sync = observeBeforeCommit()
        sync.list()
        advanceUntilIdle()
        val entry = sync.state.value.history.single()
        sync.askHistory(entry, delete = false)
        sync.confirm()
        advanceUntilIdle()
        assertEquals(entry.version, store.current.syncedVersion)
        assertEquals(RemoteVersion(72, "web2"), sync.state.value.remote)
    }

    @Test fun newerObservationDuringLocalCommitSurvivesUploadCompletion() = runTest {
        val newer = RemoteVersion(72, "web2")
        lateinit var sync: SyncCoordinator
        sync = SyncCoordinator(this, cloud, { store.current }, { change ->
            sync.observed(newer)
            store.commit(change)
        }, { active }, { messages.add(it) })
        edit()
        sync.request(Mode.UPLOAD)
        advanceUntilIdle()
        sync.confirm(Direction.UPLOAD)
        advanceUntilIdle()
        assertFalse(store.current.dirty)
        assertEquals(cloud.latest.version, store.current.syncedVersion)
        assertEquals(newer, sync.state.value.remote)
        assertTrue(sync.state.value.checked)
    }

    @Test fun neitherConcurrentWritesNorLargeFileConfirmationLoseEdits() = runTest {
        val sync = engine()
        edit()
        cloud.large = true
        sync.request(Mode.UPLOAD)
        advanceUntilIdle()
        sync.confirm(Direction.UPLOAD)
        advanceUntilIdle()
        assertTrue((sync.state.value.pending as Transfer).large)
        assertEquals(0, cloud.writeCount)
        cloud.onWrite = { edit() }
        sync.confirm(Direction.UPLOAD)
        advanceUntilIdle()
        assertEquals(1, cloud.writeCount)
        assertTrue(store.current.dirty)
        assertTrue(store.current.editedAt > 20)
        assertEquals(cloud.latest.revision.contentTag, store.current.remoteTag)
        assertNotEquals(store.current.data.toFields().contentTag(), store.current.remoteTag)
    }

    @Test fun snapshotActionsAreExplicitAndBoundToTheDisplayedRevision() = runTest {
        val sync = engine()
        sync.list()
        advanceUntilIdle()
        val entry = sync.state.value.history.single()
        sync.askHistory(entry, delete = true)
        sync.cancel()
        assertFalse(cloud.removed)
        sync.askHistory(entry, delete = false)
        edit()
        sync.confirm()
        advanceUntilIdle()
        assertTrue(store.current.dirty)
        sync.askHistory(entry, delete = true)
        sync.confirm()
        advanceUntilIdle()
        assertTrue(cloud.removed)
    }
}
