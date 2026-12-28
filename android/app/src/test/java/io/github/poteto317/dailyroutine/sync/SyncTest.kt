package io.github.poteto317.dailyroutine.sync

import io.github.poteto317.dailyroutine.core.Profile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncTest {
    private val user = "users/owner"
    private val history = "$user/syncSnapshots"
    private val docs = mutableMapOf<String, Map<String, Any?>>()
    private val store = SyncDocuments("owner", "server time") { docs[it] }

    private val StoredData.revision get() = RemoteRevision(version, data.contentTag())

    @Test fun contentComparisonNormalizesMapsAndNumbersWhileKeepingArrayOrderAndFieldTypes() {
        val one = mapOf("name" to "1", "n" to 1, "fields" to listOf(null, "a/b", true))
        val two = mapOf("fields" to listOf(null, "a/b", true), "n" to 1.0, "name" to "1")
        assertEquals(one.contentTag(), two.contentTag())
        assertFalse(one.contentTag() == (two + ("name" to 1)).contentTag())
        assertFalse(one.contentTag() == (two + ("fields" to listOf("a/b", null, true))).contentTag())
        assertFalse(one.contentTag() == (two + ("fields" to listOf("null", "a/b", true))).contentTag())
    }

    private fun day(date: String) = mapOf(
        "date" to date, "completedRoutineIds" to listOf("x"), "routineSnapshots" to emptyList<Any>(),
    )

    private fun payload(vararg days: String): Map<String, Any?> = mapOf(
        "routines" to listOf(mapOf("id" to "x", "title" to "朝食", "extra" to 3)),
        "dailyProgress" to null, "dailyHistory" to days.associateWith(::day),
        "settings" to mapOf("theme" to "system"), "budgetData" to mapOf("expenses" to emptyMap<String, Any>()),
    ) + listOf(
        "pomodoroHistory", "workSessionHistory", "weightHistory", "workoutRecordHistory",
        "journalHistory", "weeklyLogHistory", "mealHistory",
    ).associateWith { emptyMap<String, Any>() } + listOf(
        "workTemplates", "workoutExercises", "budgetCategories", "budgetIncomeItems",
        "budgetExpenseItems", "presets", "todoLists", "todoCategories", "shoppingItems",
    ).associateWith { emptyList<Any>() }

    private fun apply(changes: Map<String, Map<String, Any?>?>) {
        changes.forEach { (path, fields) ->
            if (fields == null) docs.remove(path) else docs[path] = fields
        }
    }

    @Test fun uploadWritesBothWebFormatsAndTheExactListedMonths() {
        val body = payload("2026-12-03", "legacy", "2026-01-10", "2026-12-04")
        val result = store.upload(splitLocal(body), null, "phone", "s1", emptyList(), 100L)
        apply(result.changes)
        val months = listOf("2026-01", "2026-12", "other")
        val base = body - "dailyHistory"
        val main = mapOf("data" to base, "dailyHistoryMonths" to months)
        assertEquals(RemoteVersion(100, "phone"), result.version)
        assertEquals(base + mapOf("lastModified" to 100L, "deviceId" to "phone",
            "dailyHistoryMonths" to months, "updatedAt" to "server time"), docs[user])
        assertEquals(main, docs["$history/s1/payload/main"])
        assertEquals(main + mapOf("id" to "s1", "uploadedAt" to 100L, "deviceId" to "phone",
            "updatedAt" to "server time"), docs["$history/s1"])
        for (root in listOf(user, "$history/s1")) {
            assertEquals(mapOf("entries" to mapOf("legacy" to day("legacy"))), docs["$root/dailyHistory/other"])
            assertEquals(mapOf("entries" to mapOf("2026-12-03" to day("2026-12-03"),
                "2026-12-04" to day("2026-12-04"))), docs["$root/dailyHistory/2026-12"])
        }
        assertEquals(body, store.latest()!!.data)
        assertEquals(body, store.snapshot("s1").data)
    }

    @Test fun partialLegacyDataIsNotFilledWithEmptyFieldsOrMetadata() {
        val legacy = mapOf("dailyHistory" to mapOf("old" to day("old")), "routines" to emptyList<Any>())
        docs[user] = legacy + mapOf("lastModified" to "1970-01-01T00:00:01Z", "deviceId" to "web")
        docs["$history/old"] = mapOf("deviceId" to "web", "uploadedAt" to 1000.0, "data" to legacy)
        assertEquals(RemoteVersion(1000, "web"), store.latest()!!.version)
        assertEquals(legacy, store.latest()!!.data)
        assertEquals(legacy, store.snapshot("old").data)
    }

    @Test fun subdocumentOverridesOldParentAndItsMonthManifest() {
        docs["$history/s1"] = mapOf("uploadedAt" to 1, "deviceId" to "web",
            "data" to payload(), "dailyHistoryMonths" to listOf("2025-01"))
        val main = mapOf("data" to mapOf("settings" to mapOf("theme" to "dark")))
        docs["$history/s1/payload/main"] = main + ("dailyHistoryMonths" to emptyList<Any>())
        assertEquals(mapOf("settings" to mapOf("theme" to "dark"), "dailyHistory" to emptyMap<String, Any>()),
            store.snapshot("s1").data)
        docs["$history/s1/payload/main"] = main + ("dailyHistoryMonths" to "broken")
        assertThrows(IllegalArgumentException::class.java) { store.snapshot("s1") }
    }

    @Test fun missingDocumentIsDifferentFromMalformedData() {
        assertNull(store.latest())
        assertThrows(IllegalArgumentException::class.java) { store.snapshot("missing") }
        val valid = mapOf("deviceId" to "web", "lastModified" to 1, "settings" to mapOf("theme" to "dark"))
        for (bad in listOf(
            mapOf("routines" to "[]"), mapOf("routines" to listOf(null)),
            mapOf("dailyProgress" to false), mapOf("weightHistory" to listOf(1)),
            mapOf("weeklyLogHistory" to null), mapOf("journalHistory" to mapOf("day" to listOf(1))),
            mapOf("lastModified" to 1.2), mapOf("lastModified" to Double.NaN), mapOf("deviceId" to 1),
        )) {
            docs[user] = valid + bad
            assertThrows(IllegalArgumentException::class.java) { store.latest() }
        }
        docs[user] = valid - "settings"
        assertThrows(IllegalArgumentException::class.java) { store.latest() }
        assertThrows(IllegalArgumentException::class.java) { splitLocal(payload() - "weightHistory") }
        assertThrows(IllegalArgumentException::class.java) { splitLocal(payload() + ("dailyHistory" to null)) }
    }

    @Test fun noPartialHydrationIfAnyMonthIsMissingOrDamaged() {
        docs[user] = mapOf("lastModified" to 1, "deviceId" to "web", "dailyHistoryMonths" to listOf("2026-01", "2026-02"))
        docs["$user/dailyHistory/2026-01"] = mapOf("entries" to mapOf("2026-01-01" to day("2026-01-01")))
        assertThrows(IllegalArgumentException::class.java) { store.latest() }
        for (invalid in listOf(null, emptyList<Any>(), mapOf("2026-02-01" to "bad"),
            mapOf("2026-01-01" to day("2026-01-01")))) {
            docs["$user/dailyHistory/2026-02"] = mapOf("entries" to invalid)
            assertThrows(IllegalArgumentException::class.java) { store.latest() }
        }
    }

    @Test fun untrustedIdsCannotSelectOtherDocuments() {
        for (bad in listOf(".", "..", "", "a/b", "__name__")) {
            assertThrows(IllegalArgumentException::class.java) { SyncDocuments(bad, "server") { null } }
            assertThrows(IllegalArgumentException::class.java) { store.snapshot(bad) }
        }
        for (invalid in listOf(null, mapOf("a" to "b"), "2026-01", listOf(1),
            listOf("2026-01", null), listOf("x/y"), listOf(".."), listOf("__name__"))) {
            docs[user] = mapOf("lastModified" to 1, "deviceId" to "web",
                "settings" to mapOf("theme" to "light"), "dailyHistoryMonths" to invalid)
            assertThrows(IllegalArgumentException::class.java) { store.latest() }
        }
    }

    @Test fun apiSnapshotsDoNotTurnUnknownHistoryIntoAnEmptyHistory() {
        val api = mapOf("deviceId" to "api", "uploadedAt" to 2,
            "data" to mapOf("dailyHistoryMonths" to listOf("2026-12"), "routines" to emptyList<Any>()))
        docs["$history/api"] = api
        assertEquals(mapOf("routines" to emptyList<Any>()), store.snapshot("api").data)
        docs["$history/api"] = api + ("dailyHistoryMonths" to listOf("2026-11", "2026-12"))
        assertFalse(store.snapshot("api").data.containsKey("dailyHistory"))
        docs["$history/api/dailyHistory/2026-11"] = mapOf("entries" to mapOf("2026-11-02" to day("2026-11-02")))
        assertThrows(IllegalArgumentException::class.java) { store.snapshot("api") }
    }

    private fun seedApiHistory() {
        val body = payload("2026-11-02", "2026-12-03")
        apply(store.upload(splitLocal(body), null, "web", "one", emptyList(), 100L).changes)
        val api = mapOf("deviceId" to "api", "lastModified" to 200L, "settings" to mapOf("theme" to "dark"))
        docs[user] = docs.getValue(user) + api
        docs["$history/api"] = mapOf(
            "deviceId" to "api", "uploadedAt" to 200L, "data" to (docs.getValue(user) - "updatedAt"),
        )
    }

    @Test fun restoringLatestApiThenUploadingAnEditKeepsAllWebMonths() {
        seedApiHistory()
        val restored = store.snapshot("api")
        val phone = Profile.initial().copy(data = payload("2026-11-02").toJson())
            .downloaded(0, restored.data.toJson(), 200L, "api")
            .edit(210L) { data, _ -> data.getJSONObject("settings").put("theme", "light") }
        val history = listOf(RemoteSnapshot("api", 200L, "api"))
        apply(store.upload(splitLocal(phone.data.toFields()), restored.revision, "phone", "new", history, 250L).changes)
        val days = payload("2026-11-02", "2026-12-03")["dailyHistory"]
        assertEquals(days, store.latest()!!.data["dailyHistory"])
        assertEquals(days, store.snapshot("new").data["dailyHistory"])
    }

    @Test fun apiRestoreOnlyUsesTheIdenticalVersionAndRequiresEveryDeclaredMonth() {
        seedApiHistory()
        docs.remove("$user/dailyHistory/2026-12")
        assertThrows(IllegalArgumentException::class.java) { store.snapshot("api") }
        for (change in listOf("lastModified" to 201L, "deviceId" to "other")) {
            docs[user] = docs.getValue(user) + mapOf("lastModified" to 200L, "deviceId" to "api") + change
            assertFalse("dailyHistory" in store.snapshot("api").data)
        }
    }

    @Test fun mixedWebJournalFormatsAreNormalizedOnReadAndOnTheNextUpload() {
        val entry = mapOf("text" to "以前の日記", "extra" to "保持")
        val modern = listOf(mapOf("text" to "朝"), mapOf("text" to "夜"))
        val old = mapOf("2026-12-01" to entry, "2026-12-02" to modern)
        val expected = old + ("2026-12-01" to listOf(entry))
        val body = payload() + ("journalHistory" to old)
        docs[user] = body + mapOf("deviceId" to "web", "lastModified" to 1L)
        docs["$history/old"] = mapOf("data" to body, "deviceId" to "web", "uploadedAt" to 1L)
        assertEquals(expected, store.latest()!!.data["journalHistory"])
        assertEquals(expected, store.snapshot("old").data["journalHistory"])
        assertEquals(expected, splitLocal(body).base["journalHistory"])
        assertThrows(IllegalArgumentException::class.java) { splitLocal(body + ("mealHistory" to old)) }
    }

    @Test fun casChecksExistenceTimestampAndDeviceAndAdvancesOnClockRollback() {
        val first = splitLocal(payload("2026-01-01"))
        val version = RemoteRevision(RemoteVersion(100, "web"), payload("2026-01-01").contentTag())
        assertThrows(RemoteChangedException::class.java) {
            store.upload(first, version, "phone", "s1", emptyList(), 100L)
        }
        apply(store.upload(first, null, "web", "s0", emptyList(), 100L).changes)
        for (wrong in listOf(null, version.copy(version = RemoteVersion(100, "other")),
            version.copy(version = RemoteVersion(99, "web")), version.copy(contentTag = "stale"))) {
            assertThrows(RemoteChangedException::class.java) {
                store.upload(first, wrong, "phone", "s1", emptyList(), 100L)
            }
        }
        val uploaded = store.upload(splitLocal(payload()), version, "phone", "s1", emptyList(), 50L)
        assertEquals(RemoteVersion(101, "phone"), uploaded.version)
        apply(uploaded.changes)
        assertFalse(docs.containsKey("$user/dailyHistory/2026-01"))
        assertTrue(docs.containsKey("$history/s0/dailyHistory/2026-01"))
    }

    private fun push(n: Int, previous: List<RemoteSnapshot>): RemoteSnapshot {
        val id = "s$n"
        val split = splitLocal(payload("2026-0$n-01"))
        val result = store.upload(split, store.latest()?.revision, "phone", id, previous, n.toLong())
        apply(result.changes)
        return RemoteSnapshot(id, n.toLong(), "phone")
    }

    @Test fun sixthUploadRemovesAllDocumentsOfTheOldestSnapshotOnly() {
        val existing = mutableListOf<RemoteSnapshot>()
        for (n in 1..6) existing.add(0, push(n, existing))
        assertFalse(docs.keys.any { it.startsWith("$history/s1") })
        for (n in 2..6) assertEquals(payload("2026-0$n-01"), store.snapshot("s$n").data)
        assertEquals(payload("2026-06-01"), store.latest()!!.data)
    }

    @Test fun deletionConfirmationBindsTheDisplayedHeadAndItsReplacement() {
        val old = push(1, emptyList())
        val recent = push(2, listOf(old))
        val shown = listOf(recent, old)
        val before = docs.toMap()
        assertThrows(RemoteChangedException::class.java) {
            store.delete(shown.deletionFor(old), listOf(old))
        }
        assertThrows(RemoteChangedException::class.java) {
            store.delete(shown.deletionFor(recent), listOf(recent))
        }
        assertThrows(RemoteChangedException::class.java) {
            store.delete(shown.deletionFor(recent), listOf(recent, old.copy(id = "replacement")))
        }
        assertThrows(RemoteChangedException::class.java) {
            store.delete(shown.deletionFor(recent), listOf(old))
        }
        assertEquals(before, docs)
    }

    @Test fun deletionAlsoChecksTheHeadInsideTheTransaction() {
        val old = push(1, emptyList())
        val recent = push(2, listOf(old))
        val shown = listOf(recent, old)
        docs["$history/s2"] = docs.getValue("$history/s2") + ("deviceId" to "other")
        assertThrows(RemoteChangedException::class.java) { store.delete(shown.deletionFor(old), shown) }
        assertTrue(docs.containsKey("$history/s1"))
    }

    private fun delete(target: RemoteSnapshot, history: List<RemoteSnapshot>) =
        store.delete(history.deletionFor(target), history)

    @Test fun deletingMostRecentPromotesThePreviousMonthAndLastDeletionRemovesLatest() {
        val old = push(1, emptyList())
        val recent = push(2, listOf(old))
        apply(delete(recent, listOf(recent, old)))
        assertEquals(RemoteVersion(1, "phone"), store.latest()!!.version)
        assertEquals(payload("2026-01-01"), store.latest()!!.data)
        assertFalse(docs.containsKey("$user/dailyHistory/2026-02"))
        assertFalse(docs.keys.any { it.startsWith("$history/s2") })
        apply(delete(old, listOf(old)))
        assertTrue(docs.isEmpty())
    }

    @Test fun deletingAnOlderOrDetachedSnapshotLeavesTheCurrentDocumentAlone() {
        val old = push(1, emptyList())
        val recent = push(2, listOf(old))
        assertThrows(RemoteChangedException::class.java) { listOf(recent, old).deletionFor(old.copy(id = "missing")) }
        apply(delete(old, listOf(recent, old)))
        assertFalse(docs.keys.any { it.startsWith("$history/s1") })
        assertEquals(payload("2026-02-01"), store.latest()!!.data)
        docs[user] = docs.getValue(user) + ("deviceId" to "other")
        apply(delete(recent, listOf(recent)))
        assertFalse(docs.keys.any { it.startsWith("$history/s2") })
        assertEquals(RemoteVersion(2, "other"), store.latest()!!.version)
        assertEquals(payload("2026-02-01"), store.latest()!!.data)
    }

    @Test fun concurrentChangeOrFailedPromotionLeavesTargetUntouched() {
        val old = push(1, emptyList())
        val recent = push(2, listOf(old))
        docs.remove("$history/s1/dailyHistory/2026-01")
        assertThrows(IllegalArgumentException::class.java) { delete(recent, listOf(recent, old)) }
        docs["$history/s2"] = docs.getValue("$history/s2") + ("uploadedAt" to 3)
        assertThrows(RemoteChangedException::class.java) { delete(recent, listOf(recent, old)) }
        assertEquals(payload("2026-02-01"), store.latest()!!.data)
    }

    @Test fun promotingPartialApiDataPreservesExistingMonthReferencesAndAbsentFields() {
        val recent = push(2, emptyList())
        val old = RemoteSnapshot("api", 1, "api")
        docs["$history/api"] = mapOf("deviceId" to "api", "uploadedAt" to 1,
            "data" to mapOf("dailyHistoryMonths" to listOf("1999-01"), "routines" to emptyList<Any>()))
        apply(delete(recent, listOf(recent, old)))
        assertEquals(listOf("2026-02"), docs.getValue(user)["dailyHistoryMonths"])
        assertEquals(payload("2026-02-01") + ("routines" to emptyList<Any>()), store.latest()!!.data)
        assertEquals(RemoteVersion(1, "api"), store.latest()!!.version)
    }

    @Test fun noLocalPreferencesOrSyncStateInWebDocuments() {
        val local = payload() + mapOf("local" to mapOf("timer" to 5), "remoteTime" to 50L, "token" to "private")
        val plan = store.upload(splitLocal(local), null, "phone", "s1", emptyList(), 100L)
        apply(plan.changes)
        assertFalse(docs.getValue(user).containsKey("local"))
        assertFalse(docs.getValue(user).containsKey("token"))
        assertFalse(docs.getValue(user).containsKey("remoteTime"))
        assertEquals(payload() - "dailyHistory", docs.getValue("$history/s1")["data"])
    }

    @Test fun changedApiSnapshotIsNotAppliedUsingAnOlderConfirmation() {
        val confirmed = RemoteSnapshot("api", 1, "api")
        docs["$history/api"] = mapOf("deviceId" to "api", "uploadedAt" to 2,
            "data" to mapOf("routines" to emptyList<Any>()))
        assertThrows(RemoteChangedException::class.java) { store.snapshot("api", confirmed) }
        assertThrows(RemoteChangedException::class.java) { delete(confirmed, listOf(confirmed)) }
        assertEquals(RemoteVersion(2, "api"), store.snapshot("api").version)
    }

    @Test fun detachedNewerHistoryCannotHideANewUploadAfterClockRollback() {
        val detached = RemoteSnapshot("future", 200L, "other")
        val version = store.upload(splitLocal(payload()), null, "phone", "s1", listOf(detached), 50L).version
        assertEquals(RemoteVersion(201, "phone"), version)
    }

    @Test fun declaredButMissingMonthsPreventAnUploadEvenOnAnExactVersionMatch() {
        docs[user] = mapOf("lastModified" to 9L, "deviceId" to "phone", "dailyHistoryMonths" to listOf("2026-01"))
        assertThrows(IllegalArgumentException::class.java) {
            store.upload(splitLocal(payload()), RemoteRevision(RemoteVersion(9, "phone"), "tag"), "phone", "s1", emptyList(), 10L)
        }
    }

    @Test fun oldInlineHistorySurvivesPromotionOfASnapshotWithoutHistory() {
        val old = RemoteSnapshot("api", 1, "api")
        val recent = RemoteSnapshot("new", 2, "web")
        docs[user] = payload("2026-01-01") + mapOf("deviceId" to "web", "lastModified" to 2)
        docs["$history/new"] = mapOf("deviceId" to "web", "uploadedAt" to 2, "data" to payload("2026-01-01"))
        docs["$history/api"] = mapOf("deviceId" to "api", "uploadedAt" to 1,
            "data" to mapOf("routines" to emptyList<Any>()))
        apply(delete(recent, listOf(recent, old)))
        assertFalse(docs.getValue(user).containsKey("dailyHistoryMonths"))
        assertEquals(payload("2026-01-01")["dailyHistory"], docs.getValue(user)["dailyHistory"])
    }

    @Test fun futureFieldsAlreadyOnTheServerStayThereWithoutBecomingLocalData() {
        val future = mapOf("items" to listOf("v2"))
        docs[user] = payload("old") + mapOf("lastModified" to 1, "deviceId" to "web", "futureFeature" to future)
        assertFalse(store.latest()!!.data.containsKey("futureFeature"))
        val plan = store.upload(splitLocal(payload()), store.latest()!!.revision, "phone", "s1", emptyList(), 2)
        apply(plan.changes)
        assertEquals(future, docs.getValue(user)["futureFeature"])
        assertFalse(docs.getValue(user).containsKey("dailyHistory"))
    }

    @Test fun emptyMonthDocumentIsDifferentFromAnExplicitEmptyManifest() {
        val base = mapOf("lastModified" to 1, "deviceId" to "web", "routines" to emptyList<Any>())
        docs[user] = base + ("dailyHistoryMonths" to listOf("2026-12"))
        docs["$user/dailyHistory/2026-12"] = mapOf("entries" to emptyMap<String, Any>())
        assertThrows(IllegalArgumentException::class.java) { store.latest() }
        docs[user] = base + ("dailyHistoryMonths" to emptyList<Any>())
        assertEquals(emptyMap<String, Any>(), store.latest()!!.data["dailyHistory"])
    }

    @Test fun emptySnapshotBodyMustNotSynthesizeAnEmptyHistory() {
        docs["$history/s1"] = mapOf("deviceId" to "web", "uploadedAt" to 1, "data" to emptyMap<String, Any>(),
            "dailyHistoryMonths" to emptyList<String>())
        assertThrows(IllegalArgumentException::class.java) { store.snapshot("s1") }
    }
}
