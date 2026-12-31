import XCTest
@testable import DailyRoutine

final class SyncTests: XCTestCase {
    func testRootMetadataIsNotAPayloadAttributeButNestedTimestampsAre() throws {
        let body: J = ["lastModified": 99, "deviceId": "web", "updatedAt": 123,
                       "dailyHistoryMonths": ["2026-03"], "shoppingItems": [["updatedAt": 42]]]
        let merged = try Payload.merge(local: Payload.empty, remote: body)
        for key in ["updatedAt", "lastModified", "deviceId", "dailyHistoryMonths"] {
            XCTAssertNil(merged.fields[key], key)
        }
        XCTAssertEqual(merged["shoppingItems"].items.first?["updatedAt"], 42)
    }
}

private let owner = "users/owner"
private let snapshots = "users/owner/syncSnapshots"

private func day(_ key: String = "2026-02-14", routine: J = "read") -> J {
    ["date": .string(key), "completedRoutineIds": [routine], "routineSnapshots": []]
}

private func dataFor(_ date: String, title: J = "読書") -> J {
    var data = Payload.empty
    data["routines"] = [["id": "read", "title": title, "extra": ["new": 9.5]]]
    data["dailyHistory"] = .object([date: day(date)])
    return data
}

/// Firestore との境界だけをメモリ上で置き換え、計画中はどの変更も適用しない。
private final class SyncFixture {
    var files: [String: J] = [:]
    var documents: SyncDocuments {
        get throws { try SyncDocuments(uid: "owner") { self.files[$0] } }
    }

    var ids: [String] {
        files.keys.filter { $0.hasPrefix(snapshots + "/") && $0.split(separator: "/").count == 4 }
            .compactMap { $0.split(separator: "/").last.map(String.init) }
    }

    func save(_ batch: SyncBatch) {
        for (path, change) in batch.changes {
            switch change {
            case .set(let document): files[path] = document
            case .promotion(let metadata): files[path]?["iosPromotion"] = metadata
            case .delete: files.removeValue(forKey: path)
            }
        }
    }

    @discardableResult
    func send(_ data: J, id: String, now: Int = 100) throws -> RemoteRevision {
        let upload = try SyncUpload(data: data, expected: documents.latest()?.revision, deviceID: "phone", id: id)
        let result = try documents.upload(upload, ids: ids, now: now)
        save(result)
        return try XCTUnwrap(result.latest)
    }

    func history() throws -> SyncHistory { try documents.history(ids: ids) }

    func delete(_ entry: SyncEntry, from shown: SyncHistory) throws {
        try save(documents.delete(entry, confirmed: shown, ids: ids))
    }
}

extension SyncTests {
    func testMissingDamagedOrMisfiledMonthStopsReadingAndWriting() throws {
        let fixture = SyncFixture()
        try fixture.send(dataFor("2026-02-14"), id: "A")
        let current = try XCTUnwrap(fixture.documents.latest())
        let send = try SyncUpload(data: Payload.empty, expected: current.revision, deviceID: "phone")
        for malformed: J? in [nil, [:], ["entries": [:]], ["entries": []],
                              ["entries": ["2026-02-14": ["date": "2026-02-14"]]],
                              ["entries": ["2026-02-14": day("2026-03-14")]],
                              ["entries": ["2026-03-01": day("2026-03-01")]]] {
            fixture.files[owner + "/dailyHistory/2026-02"] = malformed
            XCTAssertThrowsError(try fixture.documents.latest())
            XCTAssertThrowsError(try fixture.documents.upload(send, ids: fixture.ids, now: 200))
        }
    }

    func testManifestAndIDsAreValidatedBeforeBuildingPaths() throws {
        let fixture = SyncFixture()
        XCTAssertNil(try fixture.documents.latest())
        for id in ["", ".", "..", "/x", "x/y", "__name__", String(repeating: "あ", count: 501)] {
            XCTAssertThrowsError(try SyncDocuments(uid: id) { _ in nil })
            XCTAssertThrowsError(try fixture.documents.snapshot(id))
        }
        for months: J in [.null, 1, "2026-02", [true], [".."], ["x/y"], ["__name__"], ["2026-02", "2026-02"]] {
            fixture.files[owner] = ["routines": [], "lastModified": 1, "deviceId": "api", "dailyHistoryMonths": months]
            XCTAssertThrowsError(try fixture.documents.latest())
            fixture.files[snapshots + "/old"] = [
                "uploadedAt": 1, "deviceId": "api", "data": ["routines": []], "dailyHistoryMonths": months
            ]
            XCTAssertThrowsError(try fixture.documents.snapshot("old"))
        }
    }

    func testMetadataAndNestedCorruptionNeverBecomeAnEmptyRecord() throws {
        let fixture = SyncFixture()
        let malformed: [J] = [
            [:], ["dailyHistoryMonths": []], ["dailyProgress": false], ["journalHistory": ["day": [1]]],
            ["shoppingItems": [["id": "a", "offers": [2]]]], ["shoppingItems": .null],
            ["budgetData": ["expenses": ["2026-02": [["purchaseLinks": 0]]]]],
            ["todoLists": [["id": "x", "items": "bad"]]], ["presets": [["routineTemplates": [false]]]],
            ["routines": [["daysOfWeek": [8]]]], ["settings": ["theme": "light", "invalid": [[1]]]],
        ]
        for var data in malformed {
            data["lastModified"] = 1
            data["deviceId"] = "web"
            fixture.files[owner] = data
            XCTAssertThrowsError(try fixture.documents.latest(), "\(data.fields.keys)")
        }
        for bad: J in [-1, 1.1, 8_640_000_000_000_001, "invalid", true] {
            fixture.files[owner] = ["routines": [], "lastModified": bad, "deviceId": "web"]
            XCTAssertThrowsError(try fixture.documents.latest())
        }
        fixture.files[snapshots + "/bad"] = [
            "uploadedAt": 1, "deviceId": "web", "data": [:], "dailyHistoryMonths": []
        ]
        XCTAssertThrowsError(try fixture.documents.snapshot("bad"))
    }

    func testContentTagDistinguishesSameTimeAndNormalizesNumbersAndKeyOrder() throws {
        let fixture = SyncFixture()
        fixture.files[owner] = ["lastModified": 100, "deviceId": "api", "settings": ["a": 1, "b": ["1", true]]]
        let first = try XCTUnwrap(fixture.documents.latest()?.revision)
        fixture.files[owner]?["settings"] = ["b": ["1", true], "a": 1.0]
        XCTAssertEqual(try fixture.documents.latest()?.revision, first)
        for changed: J in [["a": "1", "b": ["1", true]], ["a": 1, "b": [true, "1"]], ["a": true, "b": ["1", true]]] {
            fixture.files[owner]?["settings"] = changed
            let next = try XCTUnwrap(fixture.documents.latest()?.revision)
            XCTAssertNotEqual(first.contentTag, next.contentTag)
            let write = try SyncUpload(data: Payload.empty, expected: first, deviceID: "phone")
            XCTAssertThrowsError(try fixture.documents.upload(write, ids: [], now: 101))
        }
    }

    func testWebRoundTripLegacyJournalMetadataAndUnknownFields() throws {
        let fixture = SyncFixture()
        let entry: J = ["content": "旧日記", "extra": ["value": 1.5]]
        fixture.files[owner] = [
            "lastModified": "1970-01-01T00:00:01Z", "deviceId": "web", "updatedAt": 999,
            "journalHistory": ["2026-02-14": entry, "2026-02-15": [["content": "朝"], ["content": "夜"]]],
            "futureFeature": ["value": true], "dailyHistory": ["legacy": day("legacy")]
        ]
        let web = try XCTUnwrap(fixture.documents.latest())
        XCTAssertEqual(web.revision.lastModified, 1000)
        XCTAssertNil(web.data.fields["futureFeature"])
        XCTAssertNil(web.data.fields["updatedAt"])
        XCTAssertNil(web.data.fields["shoppingItems"])
        XCTAssertEqual(web.data["journalHistory"]["2026-02-14"], [entry])
        var local = try Payload.merge(local: Payload.empty, remote: web.data)
        local["dailyHistory"]["2026-02-14"] = day()
        local["local"] = ["timer": 3]
        local["token"] = "private"
        let revision = try fixture.send(local, id: "A", now: 2)
        XCTAssertEqual(revision.lastModified, 1001)
        let latest = try XCTUnwrap(fixture.files[owner])
        XCTAssertEqual(latest["futureFeature"], ["value": true])
        XCTAssertEqual(latest["dailyHistoryMonths"], ["2026-02", "other"])
        for key in ["token", "local", "dailyHistory"] { XCTAssertNil(latest.fields[key]) }
        let main = try XCTUnwrap(fixture.files[snapshots + "/A/payload/main"])
        XCTAssertEqual(main["data"]["journalHistory"]["2026-02-14"], [entry])
        XCTAssertEqual(main["data"]["journalHistory"]["2026-02-15"], [["content": "朝"], ["content": "夜"]])
        XCTAssertEqual(main["dailyHistoryMonths"], ["2026-02", "other"])
        XCTAssertEqual(main["data"], fixture.files[snapshots + "/A"]?["data"])
        XCTAssertEqual(main["data"].fields.count, 20)
        XCTAssertEqual(fixture.files[snapshots + "/A/dailyHistory/other"], ["entries": ["legacy": day("legacy")]])
        XCTAssertEqual(try fixture.documents.snapshot("A").record.revision, revision)
    }

    func testMainOverridesLegacyBodyAndManifestAndExplicitEmptyClears() throws {
        let fixture = SyncFixture()
        let parent = snapshots + "/A"
        fixture.files[parent] = [
            "uploadedAt": 10, "deviceId": "web", "data": ["routines": [["id": "old"]]], "dailyHistoryMonths": ["2026-02"]
        ]
        fixture.files[parent + "/dailyHistory/2026-02"] = ["entries": ["2026-02-14": day()]]
        XCTAssertEqual(try fixture.documents.snapshot("A").record.data["dailyHistory"], ["2026-02-14": day()])
        fixture.files[parent + "/payload/main"] = ["data": ["routines": []], "dailyHistoryMonths": []]
        XCTAssertEqual(try fixture.documents.snapshot("A").record.data, ["routines": [], "dailyHistory": [:]])
        fixture.files[parent + "/payload/main"]?["dailyHistoryMonths"] = .null
        XCTAssertThrowsError(try fixture.documents.snapshot("A"))
    }

    func testPartialApiSnapshotPreservesDaysAndRestoresFromIdenticalVersionOnly() throws {
        let fixture = SyncFixture()
        try fixture.send(dataFor("2026-02-14"), id: "old")
        fixture.files[owner]?["deviceId"] = "api"
        fixture.files[owner]?["lastModified"] = 200
        let api = snapshots + "/api"
        fixture.files[api] = [
            "deviceId": "api", "uploadedAt": 200,
            "data": ["routines": [["id": "read", "title": "読書", "extra": ["new": 9.5]]],
                     "dailyHistoryMonths": ["1999-12"]]
        ]
        let restored = try fixture.documents.snapshot("api").record
        XCTAssertEqual(restored.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertNil(restored.data.fields["dailyHistoryMonths"])
        fixture.files[owner]?["lastModified"] = 201
        fixture.files[api]?["dailyHistoryMonths"] = ["2026-01", "2026-02"]
        let detached = try fixture.documents.snapshot("api").record
        XCTAssertNil(detached.data.fields["dailyHistory"])
        let merged = try Payload.merge(local: dataFor("2026-03-28"), remote: detached.data)
        XCTAssertEqual(merged["dailyHistory"], ["2026-03-28": day("2026-03-28")])
        fixture.files[api + "/dailyHistory/2026-02"] = ["entries": ["2026-02-14": day()]]
        XCTAssertThrowsError(try fixture.documents.snapshot("api"))
    }

    func testSixthUploadPrunesAllOldDocumentsAndDeletionPromotesThenRemovesLast() throws {
        let fixture = SyncFixture()
        for n in 1...6 { try fixture.send(dataFor("2026-0\(n)-01"), id: "v\(n)") }
        var shown = try fixture.history()
        XCTAssertEqual(shown.entries.count, 5)
        XCTAssertEqual(shown.entries.map(\.id), ["v6", "v5", "v4", "v3", "v2"])
        XCTAssertFalse(fixture.files.keys.contains { $0.hasPrefix(snapshots + "/v1") })
        XCTAssertNil(fixture.files[owner + "/dailyHistory/2026-05"])
        try fixture.delete(shown.entries[0], from: shown)
        XCTAssertNil(fixture.files[owner + "/dailyHistory/2026-06"])
        XCTAssertEqual(try fixture.documents.latest()?.data["dailyHistory"], ["2026-05-01": day("2026-05-01")])
        shown = try fixture.history()
        try fixture.delete(try XCTUnwrap(shown.entries.last), from: shown)
        XCTAssertEqual(try fixture.documents.latest()?.revision, shown.entries[0].record.revision)
        while let head = try fixture.history().entries.first { try fixture.delete(head, from: fixture.history()) }
        XCTAssertTrue(fixture.files.isEmpty)
    }

    func testPromotionOfApiKeepsCurrentMonthsAndUnspecifiedFields() throws {
        let fixture = SyncFixture()
        try fixture.send(dataFor("2026-02-14"), id: "A")
        fixture.files[snapshots + "/api"] = [
            "deviceId": "api", "uploadedAt": 10, "data": ["dailyHistoryMonths": ["1999-01"], "settings": ["theme": "dark"]]
        ]
        let shown = try fixture.history()
        try fixture.delete(shown.entries[0], from: shown)
        let promoted = try XCTUnwrap(fixture.documents.latest())
        XCTAssertEqual(promoted.revision.deviceID, "api")
        XCTAssertEqual(promoted.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertEqual(promoted.data["settings"]["theme"], "dark")
        XCTAssertEqual(promoted.data["routines"].items.first?["title"], "読書")
    }

    func testDeleteRevalidatesHeadReplacementAndCurrentContent() throws {
        let fixture = SyncFixture()
        try fixture.send(dataFor("2026-01-01"), id: "A")
        try fixture.send(dataFor("2026-02-14"), id: "B")
        let shown = try fixture.history()
        let original = fixture.files
        for path in [snapshots + "/A/payload/main", snapshots + "/B/payload/main"] {
            fixture.files[path]?["data"]["routines"] = []
            XCTAssertThrowsError(try fixture.delete(shown.entries[0], from: shown))
            fixture.files = original
        }
        fixture.files[owner + "/dailyHistory/2026-02"]?["entries"]["2026-02-14"] = day(routine: "new")
        XCTAssertThrowsError(try fixture.delete(shown.entries[0], from: shown))
        let detached = try fixture.history()
        try fixture.delete(detached.entries[0], from: detached)
        XCTAssertEqual(try fixture.documents.latest()?.data["dailyHistory"]["2026-02-14"], day(routine: "new"))
        XCTAssertNotNil(fixture.files[snapshots + "/A"])
    }
}

extension SyncTests {
    func testLargestIndividualDocumentIsMeasuredInUTF8BytesBeforeUpload() throws {
        let emptyMonth = #"{"entries":{"2026-02-14":{"date":"2026-02-14","completedRoutineIds":[],"note":""}}}"#
        func sized(_ bytes: Int) throws -> SyncUpload {
            var data = Payload.empty
            let count = bytes - emptyMonth.utf8.count
            let note = String(repeating: "あ", count: count / 3) + String(repeating: "x", count: count % 3)
            data["dailyHistory"]["2026-02-14"] = ["date": "2026-02-14", "completedRoutineIds": [], "note": .string(note)]
            return try SyncUpload(data: data, expected: nil, deviceID: "phone")
        }
        XCTAssertNil(try sized(786_431).warningBytes)
        XCTAssertEqual(try sized(786_432).warningBytes, 786_432)
        XCTAssertThrowsError(try sized(1_048_576))
        var split = dataFor("2026-02-14")
        split["dailyHistory"]["2026-03-01"] = day("2026-03-01")
        for key in ["2026-02-14", "2026-03-01"] {
            split["dailyHistory"][key]["note"] = .string(String(repeating: "あ", count: 160_000))
        }
        XCTAssertNil(try SyncUpload(data: split, expected: nil, deviceID: "phone").warningBytes)
        split["settings"]["large"] = .string(String(repeating: "あ", count: 270_000))
        XCTAssertNotNil(try SyncUpload(data: split, expected: nil, deviceID: "phone").warningBytes)
    }
}

@MainActor
private final class SyncTestGateway: SyncGateway {
    let fixture = SyncFixture()
    var readFailure: Error?
    var afterRead: (() async throws -> Void)?
    var observations = 0
    var beforeUpload: (() async throws -> Void)?
    var afterUpload: (() async throws -> Void)?
    var beforeDeletion: (() async throws -> Void)?
    var receive: (@MainActor (Bool) -> Void)?

    func latest() async throws -> SyncRecord? {
        if let readFailure { throw readFailure }
        let value = try fixture.documents.latest()
        try await afterRead?()
        return value
    }

    func history() async throws -> SyncHistory {
        if let readFailure { throw readFailure }
        return try fixture.history()
    }

    func upload(_ request: SyncUpload, allowLarge: Bool,
                check: @escaping @Sendable () throws -> Void) async throws -> RemoteRevision {
        try await beforeUpload?()
        let batch = try fixture.documents.upload(request, ids: fixture.ids, now: 200, allowLarge: allowLarge)
        try check()
        fixture.save(batch)
        try await afterUpload?()
        return try XCTUnwrap(batch.latest)
    }

    func delete(_ entry: SyncEntry, confirmed: SyncHistory, check: @escaping @Sendable () throws -> Void) async throws {
        try await beforeDeletion?()
        try check()
        try fixture.delete(entry, from: confirmed)
    }

    func observe(_ receive: @escaping @MainActor (Bool) -> Void) throws -> () -> Void {
        observations += 1
        self.receive = receive
        return { self.receive = nil }
    }
}

extension SyncTests {
    @MainActor
    private func newProfile() throws -> ProfileStore {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        addTeardownBlock { try FileManager.default.removeItem(at: directory) }
        return ProfileStore(directory: directory)
    }

    @MainActor
    func testInitialDownloadOccursOncePersistsBaselineAndKeepsLocalOnlyState() async throws {
        let profiles = try newProfile()
        let store = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        try await store.editLocal { $0["timer"] = 10 }
        let gateway = SyncTestGateway()
        let saved = try gateway.fixture.send(dataFor("2026-02-14"), id: "one")
        let sync = SyncController(store: store, gateway: gateway)
        await sync.start()
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertEqual(store.local["timer"], 10)
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertEqual(store.sync.remoteTag, saved.contentTag)
        XCTAssertFalse(sync.hasRemoteChanges)
        _ = try gateway.fixture.send(dataFor("2026-03-01"), id: "two")
        await sync.refresh()
        XCTAssertTrue(sync.hasRemoteChanges)
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        let reopened = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        XCTAssertEqual(reopened.sync, store.sync)
        XCTAssertEqual(reopened.data, store.data)
        await SyncController(store: reopened, gateway: gateway).start()
        XCTAssertEqual(reopened.data["dailyHistory"], ["2026-02-14": day()])
    }

    @MainActor
    func testInitialCannotReplaceEditOrExpiredSessionDuringRead() async throws {
        for invalidate in [true, false] {
            let profiles = try newProfile()
            let store = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
            let gateway = SyncTestGateway()
            try gateway.fixture.send(dataFor("2026-02-14"), id: "one")
            gateway.afterRead = {
                if invalidate { store.invalidate() }
                else { try await store.edit { $0["settings"]["theme"] = "dark" } }
            }
            let sync = SyncController(store: store, gateway: gateway)
            await sync.start()
            let reopened = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
            XCTAssertEqual(reopened.data["dailyHistory"], [:])
            XCTAssertEqual(reopened.sync.syncedAt, 0)
            XCTAssertEqual(reopened.data["settings"]["theme"], invalidate ? "light" : "dark")
        }
    }

    @MainActor
    func testOfflineRetryAndSameTimeTwoSidedConflictRequireExplicitChoice() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        let gateway = SyncTestGateway()
        try gateway.fixture.send(dataFor("2026-02-14"), id: "original")
        gateway.readFailure = CloudError.timeout
        let sync = SyncController(store: store, gateway: gateway)
        await sync.start()
        XCTAssertNotNil(sync.issue)
        XCTAssertEqual(store.revision, 0)
        gateway.readFailure = nil
        await sync.refresh()
        XCTAssertNil(sync.issue)
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        try await store.edit { $0["settings"]["theme"] = "dark" }
        gateway.fixture.files[owner]?["routines"] = []
        await sync.request(.smart)
        XCTAssertEqual(sync.pending?.action, .choose)
        sync.cancel()
        XCTAssertTrue(store.hasLocalChanges)
        XCTAssertEqual(try gateway.fixture.documents.latest()?.data["routines"], [])
        XCTAssertEqual(store.data["routines"].items.first?["title"], "読書")
        await sync.request(.upload)
        XCTAssertEqual(sync.pending?.action, .choose)
        await sync.confirm(.download)
        XCTAssertEqual(store.data["routines"], [])
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertFalse(sync.hasRemoteChanges)
    }

    @MainActor
    func testConfirmationCannotDownloadDifferentContentOrOverwriteAnInterveningEdit() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        let gateway = SyncTestGateway()
        try await store.edit { $0["settings"]["theme"] = "dark" }
        try gateway.fixture.send(dataFor("2026-02-14"), id: "other")
        let sync = SyncController(store: store, gateway: gateway)
        await sync.start()
        XCTAssertEqual(store.data["dailyHistory"], [:])
        await sync.request(.download)
        gateway.fixture.files[owner]?["routines"] = []
        await sync.confirm(.download)
        XCTAssertNotNil(sync.issue)
        XCTAssertTrue(store.hasLocalChanges)
        await sync.request(.smart)
        gateway.afterRead = { try await store.edit { $0["settings"]["theme"] = "auto" } }
        await sync.confirm(.download)
        XCTAssertEqual(store.data["settings"]["theme"], "auto")
        XCTAssertTrue(store.hasLocalChanges)
        XCTAssertEqual(store.data["dailyHistory"], [:])
    }

    @MainActor
    func testEditAfterServerCommitStaysUnsyncedAndNoLocalStateIsTransmitted() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        let gateway = SyncTestGateway()
        let sync = SyncController(store: store, gateway: gateway)
        try await store.editBoth { data, local in
            data["settings"]["theme"] = "dark"
            local["clock"] = 30
        }
        await sync.request(.smart)
        XCTAssertEqual(sync.pending?.action, .upload)
        gateway.afterUpload = { try await store.edit { $0["settings"]["theme"] = "auto" } }
        await sync.confirm()
        XCTAssertEqual(try gateway.fixture.documents.latest()?.data["settings"]["theme"], "dark")
        XCTAssertNil(gateway.fixture.files[owner]?.fields["clock"])
        XCTAssertEqual(store.data["settings"]["theme"], "auto")
        XCTAssertEqual(store.sync.syncedRevision, 1)
        XCTAssertEqual(store.revision, 2)
        XCTAssertTrue(store.hasLocalChanges)
    }

    @MainActor
    func testTimedOutUploadIsReconciledBySnapshotIDAfterReopeningWithoutRetry() async throws {
        let profiles = try newProfile()
        let store = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        try await store.edit { $0["settings"]["theme"] = "dark" }
        let gateway = SyncTestGateway()
        let sync = SyncController(store: store, gateway: gateway)
        gateway.afterUpload = { throw CloudError.timeout }
        await sync.request(.upload)
        await sync.confirm()
        XCTAssertTrue(store.hasLocalChanges)
        XCTAssertNotNil(store.sync.unconfirmed)
        XCTAssertNotNil(sync.issue)
        store.invalidate()
        let again = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        let fresh = SyncController(store: again, gateway: gateway)
        await fresh.start()
        XCTAssertNil(again.sync.unconfirmed)
        XCTAssertFalse(again.hasLocalChanges)
        XCTAssertEqual(again.sync.remoteTag, try gateway.fixture.documents.latest()?.revision.contentTag)
        await fresh.request(.smart)
        XCTAssertNil(fresh.pending)
        XCTAssertEqual(gateway.fixture.ids.count, 1)
    }

    @MainActor
    func testExplicitLargeUploadNeedsApprovalAndRespectEditsBeforeApproval() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        try await store.edit { $0["settings"]["memo"] = .string(String(repeating: "あ", count: 270_000)) }
        let gateway = SyncTestGateway()
        let sync = SyncController(store: store, gateway: gateway)
        await sync.request(.upload)
        await sync.confirm()
        guard case .large = sync.pending?.action else { return XCTFail("容量の警告がない") }
        sync.cancel()
        XCTAssertTrue(gateway.fixture.files.isEmpty)
        await sync.request(.upload)
        await sync.confirm()
        try await store.edit { $0["settings"]["theme"] = "dark" }
        await sync.confirm()
        XCTAssertTrue(gateway.fixture.files.isEmpty)
        XCTAssertNotNil(sync.issue)
        await sync.request(.upload)
        await sync.confirm()
        await sync.confirm()
        XCTAssertEqual(gateway.fixture.ids.count, 1)
        XCTAssertFalse(store.hasLocalChanges)
    }

    @MainActor
    func testRestoreAndDeleteBindSelectedHistoryAndLocalGeneration() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        let gateway = SyncTestGateway()
        try gateway.fixture.send(dataFor("2026-02-14"), id: "earlier")
        try gateway.fixture.send(dataFor("2026-03-01"), id: "newer")
        let sync = SyncController(store: store, gateway: gateway)
        await sync.start()
        await sync.list()
        let older = try XCTUnwrap(sync.history?.entries.last)
        sync.ask(older, deleting: false)
        await sync.confirm()
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertTrue(sync.hasRemoteChanges)
        let current = try XCTUnwrap(sync.history?.entries.first)
        sync.ask(current, deleting: true)
        gateway.beforeDeletion = { try await store.edit { $0["settings"]["theme"] = "dark" } }
        await sync.confirm()
        XCTAssertNotNil(sync.issue)
        XCTAssertEqual(gateway.fixture.ids.count, 2)
        gateway.beforeDeletion = nil
        await sync.list()
        sync.ask(current, deleting: true)
        await sync.confirm()
        XCTAssertEqual(gateway.fixture.ids.count, 1)
        XCTAssertEqual(store.data["settings"]["theme"], "dark")
        XCTAssertTrue(store.hasLocalChanges)
    }

    @MainActor
    func testLocalEditionCannotEnterGatewayAndOldProfilesLoadWithoutPendingUpload() async throws {
        let json = #"{"deviceID":"old","syncedRevision":1,"editedAt":123,"syncedAt":111,"remoteTime":101,"remoteDevice":"web"}"#
        let oldSync = try JSONDecoder().decode(ProfileSync.self, from: Data(json.utf8))
        XCTAssertNil(oldSync.unconfirmed)
        XCTAssertEqual(oldSync.syncedRevision, 1)
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .localOnly)
        let gateway = SyncTestGateway()
        try gateway.fixture.send(dataFor("2026-02-14"), id: "other")
        let sync = SyncController(store: store, gateway: gateway)
        await sync.start()
        await sync.request(.upload)
        await sync.list()
        XCTAssertEqual(store.revision, 0)
        XCTAssertNil(sync.pending)
        XCTAssertNil(sync.history)
        XCTAssertNil(gateway.receive)
    }
}

extension SyncTests {
    func testHistoryPreviewCountsItemsRatherThanDaysOrListsAndUnderstandsLegacyJournals() throws {
        let fixture = SyncFixture()
        fixture.files[snapshots + "/legacy"] = [
            "uploadedAt": 9, "deviceId": "web", "data": [
                "routines": [["id": "1"]],
                "budgetData": ["expenses": ["2026-01": [
                    ["id": "a", "date": "2026-01-01", "amount": 100, "createdAt": "2026-01-01T00:00:00Z"],
                    ["id": "b", "date": "2026-01-02", "amount": 200, "createdAt": "2026-01-02T00:00:00Z"]
                ]]],
                "todoLists": [["items": [["title": "一"], ["title": "二"]]], ["items": []]],
                "workoutRecordHistory": ["2026-01-01": [["id": "a"], ["id": "b"], ["id": "c"]]],
                "journalHistory": ["2026-01-01": ["content": "旧日記"], "2026-01-02": [["content": "新日記"]]]
            ]
        ]
        let summary = try fixture.documents.snapshot("legacy").summary
        XCTAssertEqual(summary.routines, 1)
        XCTAssertEqual(summary.expenses, 2)
        XCTAssertEqual(summary.todoItems, 2)
        XCTAssertEqual(summary.workouts, 3)
        XCTAssertEqual(summary.journals, 2)
    }

    @MainActor
    func testNotificationWhileFetchingPreventsOlderInitialResultFromReplacingNewerContent() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        let gateway = SyncTestGateway()
        let sync = SyncController(store: store, gateway: gateway)
        try gateway.fixture.send(dataFor("2026-01-01"), id: "old")
        gateway.afterRead = {
            gateway.afterRead = nil
            try gateway.fixture.send(dataFor("2026-02-14"), id: "fresh")
            gateway.receive?(true)
        }
        await sync.start()
        for _ in 0..<100 where store.revision == 0 { try await Task.sleep(for: .milliseconds(5)) }
        XCTAssertEqual(store.revision, 1)
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertFalse(sync.hasRemoteChanges)
        sync.stop()
    }
}

extension SyncTests {
    @MainActor
    func testInitialEchoMustSettleBeforeStartReturnsWithoutFalseConflictOrEmptyUpload() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        let gateway = SyncTestGateway()
        let sync = SyncController(store: store, gateway: gateway)
        try gateway.fixture.send(dataFor("2026-02-14"), id: "web")
        gateway.afterRead = {
            gateway.afterRead = nil
            gateway.receive?(true)
        }
        await sync.start()
        XCTAssertNil(sync.issue)
        XCTAssertFalse(sync.busy)
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertGreaterThan(store.sync.syncedAt, 0)
        XCTAssertEqual(store.revision, 1)
        sync.stop()
    }

    @MainActor
    func testUneditedNewDeviceCannotUploadDefaultValuesOverExistingCloudData() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        let gateway = SyncTestGateway()
        let sync = SyncController(store: store, gateway: gateway)
        try gateway.fixture.send(dataFor("2026-02-14"), id: "web")
        await sync.request(.upload)
        XCTAssertEqual(sync.pending?.action, .download)
        await sync.confirm()
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertEqual(gateway.fixture.ids, ["web"])
    }
}

extension SyncTests {
    func testLegacyNullFieldsPreserveLocalAndPromotedDataButModernUploadMustBeComplete() throws {
        let fixture = SyncFixture()
        var initial = dataFor("2026-02-14")
        initial["todoLists"] = [["id": "todos", "items": [["title": "牛乳"]]]]
        initial["workoutExercises"] = [["id": "running"]]
        initial["budgetCategories"] = [["id": "food"]]
        initial["dailyProgress"] = ["date": "2026-02-14", "completedRoutineIds": ["read"]]
        let old: J = ["todoLists": .null, "dailyHistory": .null, "routines": [], "workoutExercises": .null,
                      "budgetCategories": .null, "dailyProgress": .null, "settings": .null]
        fixture.files[owner] = old
        fixture.files[owner]?["deviceId"] = "web"
        fixture.files[owner]?["lastModified"] = 1
        let legacy = try XCTUnwrap(fixture.documents.latest())
        let merged = try Payload.merge(local: initial, remote: legacy.data)
        XCTAssertEqual(merged["todoLists"], initial["todoLists"])
        XCTAssertEqual(merged["dailyHistory"], initial["dailyHistory"])
        XCTAssertEqual(merged["workoutExercises"], initial["workoutExercises"])
        XCTAssertEqual(merged["budgetCategories"], initial["budgetCategories"])
        XCTAssertEqual(merged["dailyProgress"], initial["dailyProgress"])
        XCTAssertEqual(merged["routines"], [])
        fixture.files[snapshots + "/legacy"] = ["deviceId": "web", "uploadedAt": 1, "data": old]
        try fixture.send(initial, id: "new")
        let shown = try fixture.history()
        try fixture.delete(shown.entries[0], from: shown)
        let promoted = try XCTUnwrap(fixture.documents.latest())
        XCTAssertEqual(promoted.data["todoLists"], initial["todoLists"])
        XCTAssertEqual(promoted.data["dailyHistory"], initial["dailyHistory"])
        XCTAssertEqual(promoted.data["dailyProgress"], initial["dailyProgress"])
        XCTAssertEqual(promoted.data["routines"], [])
        initial["todoLists"] = .null
        XCTAssertThrowsError(try SyncUpload(data: initial, expected: nil, deviceID: "phone"))
        fixture.files[owner]?["shoppingItems"] = .null
        XCTAssertThrowsError(try fixture.documents.latest())
    }
}

extension SyncTests {
    func testInvalidDateCannotCreateAnUnreadableMonthOnUpload() throws {
        for key in ["2026-13-01", "2026-02-29"] {
            XCTAssertThrowsError(try SyncUpload(data: dataFor(key), expected: nil, deviceID: "phone"))
        }
    }

    func testPromotingPartialSettingsKeepsUnknownPreferencesInsideNestedMaps() throws {
        let fixture = SyncFixture()
        var current = dataFor("2026-02-14")
        current["settings"]["trainDelay"]["future"] = ["new": 7]
        current["settings"]["visibleFeatures"]["other"] = false
        try fixture.send(current, id: "web")
        fixture.files[snapshots + "/old"] = [
            "deviceId": "api", "uploadedAt": 1,
            "data": ["settings": ["trainDelay": ["enabled": true], "theme": "auto"]]
        ]
        let history = try fixture.history()
        try fixture.delete(history.entries[0], from: history)
        let settings = try XCTUnwrap(fixture.documents.latest()?.data["settings"])
        XCTAssertEqual(settings["theme"], "auto")
        XCTAssertEqual(settings["trainDelay"]["enabled"], true)
        XCTAssertEqual(settings["trainDelay"]["future"], ["new": 7])
        XCTAssertEqual(settings["visibleFeatures"]["other"], false)
    }
}

extension SyncTests {
    func testSameTimestampAPIMismatchCannotBorrowEmptyOrNewerHistory() throws {
        let fixture = SyncFixture()
        let cloud: J = [
            "deviceId": "api", "lastModified": 700, "dailyHistoryMonths": [],
            "routines": [["id": "different"]], "settings": ["theme": "light"]
        ]
        fixture.files[owner] = cloud
        fixture.files[snapshots + "/api"] = [
            "deviceId": "api", "uploadedAt": 700,
            "data": ["routines": [["id": "original"]], "settings": ["theme": "light"]]
        ]
        let snapshot = try fixture.documents.snapshot("api")
        XCTAssertNil(snapshot.record.data.fields["dailyHistory"])
        let restored = try Payload.merge(local: dataFor("2026-02-14"), remote: snapshot.record.data)
        XCTAssertEqual(restored["dailyHistory"], ["2026-02-14": day()])
        let shown = try fixture.history()
        try fixture.delete(snapshot, from: shown)
        XCTAssertEqual(fixture.files[owner], cloud)
    }

    private func promoteWithProgress() throws -> SyncFixture {
        let fixture = SyncFixture()
        let a = dataFor("2026-02-14")
        var b = dataFor("2026-03-01")
        b["dailyProgress"] = day("2026-03-01")
        try fixture.send(a, id: "A")
        fixture.files[snapshots + "/A"]?["future"] = ["untouched": true]
        try fixture.send(b, id: "B")
        let shown = try fixture.history()
        try fixture.delete(shown.entries[0], from: shown)
        return fixture
    }

    func testPromotedNullProgressKeepsEffectiveVersionUntilLastDeletionWithoutRewritingHistory() throws {
        let fixture = try promoteWithProgress()
        let latest = try XCTUnwrap(fixture.documents.latest())
        XCTAssertEqual(latest.data["dailyProgress"], day("2026-03-01"))
        XCTAssertEqual(latest.data["dailyHistory"], ["2026-02-14": day()])
        let history = try fixture.history()
        let last = try XCTUnwrap(history.entries.first)
        XCTAssertEqual(last.id, "A")
        XCTAssertEqual(fixture.files[snapshots + "/A"]?["future"], ["untouched": true])
        XCTAssertEqual(fixture.files[snapshots + "/A"]?["data"]["dailyProgress"], .null)
        XCTAssertEqual(fixture.files[snapshots + "/A/payload/main"]?["data"]["dailyProgress"], .null)
        XCTAssertEqual(history.impact(of: last), .clearCloud)
        try fixture.delete(last, from: history)
        XCTAssertTrue(fixture.files.isEmpty)
    }

    func testPromotionWitnessDoesNotAuthorizeChangedSourceTargetTimeOrAnotherID() throws {
        for change in ["source", "current", "time", "device", "id", "marker"] {
            let fixture = try promoteWithProgress()
            let shown = try fixture.history()
            let p = snapshots + "/A"
            switch change {
            case "source": fixture.files[p + "/payload/main"]?["data"]["routines"] = []
            case "current": fixture.files[owner]?["dailyProgress"] = day("2026-03-01", routine: "new")
            case "time":
                fixture.files[p]?["uploadedAt"] = 101
                fixture.files[owner]?["lastModified"] = 101
            case "device":
                fixture.files[p]?["deviceId"] = "other"
                fixture.files[owner]?["deviceId"] = "other"
            case "id":
                fixture.files[snapshots + "/X"] = fixture.files.removeValue(forKey: p)
                fixture.files[snapshots + "/X"]?["id"] = "X"
                for suffix in ["/payload/main", "/dailyHistory/2026-02"] {
                    fixture.files[snapshots + "/X" + suffix] = fixture.files.removeValue(forKey: p + suffix)
                }
            default: fixture.files[p]?["iosPromotion"] = ["tampered": true]
            }
            let cloud = fixture.files[owner]
            XCTAssertThrowsError(try fixture.delete(shown.entries[0], from: shown), change)
            let fresh = try fixture.history()
            let head = try XCTUnwrap(fresh.entries.first)
            XCTAssertEqual(fresh.impact(of: head), .historyOnly, change)
            try fixture.delete(head, from: fresh)
            XCTAssertEqual(fixture.files[owner], cloud, change)
        }
    }

    func testPromotionOfPartialAPICannotAdoptLaterEditsAtIdenticalTime() throws {
        let fixture = SyncFixture()
        try fixture.send(dataFor("2026-02-14"), id: "web")
        fixture.files[snapshots + "/api"] = ["uploadedAt": 9, "deviceId": "api", "data": ["routines": []]]
        let before = try fixture.history()
        try fixture.delete(before.entries[0], from: before)
        let promoted = try fixture.history()
        XCTAssertEqual(promoted.impact(of: promoted.entries[0]), .clearCloud)
        fixture.files[owner + "/dailyHistory/2026-02"]?["entries"]["2026-02-14"] = day(routine: "other")
        let changed = try fixture.history()
        XCTAssertEqual(changed.impact(of: changed.entries[0]), .historyOnly)
        try fixture.delete(changed.entries[0], from: changed)
        XCTAssertEqual(try fixture.documents.latest()?.data["dailyHistory"]["2026-02-14"], day(routine: "other"))
    }

    private var legacyPurchase: J {
        ["id": "p", "date": "2025-01-01", "name": "洗剤", "kind": "once", "amount": 0,
         "product": "", "store": "", "before": .null, "after": .null, "unknown": 1]
    }

    private var validItem: J {
        ["id": "A", "name": "洗剤", "note": "", "kind": "once", "schedule": .null, "updatedAt": 0,
         "done": false, "offers": [["id": "o", "product": "洗剤", "store": "", "note": "",
                                     "url": "https://example.com/商品", "amount": .null]], "purchases": [legacyPurchase]]
    }

    private func assertInvalidSyncField(_ key: String, _ invalid: J, line: UInt = #line) throws {
        let fixture = SyncFixture()
        var data = Payload.empty
        data[key] = invalid
        XCTAssertThrowsError(try SyncUpload(data: data, expected: nil, deviceID: "phone"), line: line)
        fixture.files[owner] = ["deviceId": "web", "lastModified": 1]
        fixture.files[owner]?[key] = invalid
        XCTAssertThrowsError(try fixture.documents.latest(), line: line)
        fixture.files[owner] = nil
        try fixture.send(dataFor("2026-02-14"), id: "current")
        let shown = try fixture.history()
        fixture.files[snapshots + "/legacy"] = ["uploadedAt": 1, "deviceId": "api", "data": .object([key: invalid])]
        XCTAssertThrowsError(try fixture.documents.snapshot("legacy"), line: line)
        let previous = fixture.files
        XCTAssertThrowsError(try fixture.delete(shown.entries[0], from: shown), line: line)
        XCTAssertEqual(fixture.files, previous, line: line)
    }

    func testInvalidShoppingIsRejectedOnUploadReceiveRestoreAndPromotion() throws {
        var duplicate = validItem
        duplicate["id"] = "B"
        try assertInvalidSyncField("shoppingItems", [[:]])
        try assertInvalidSyncField("shoppingItems", [validItem, duplicate])
        for (key, invalid): (String, J) in [("date", "2025-02-29"), ("date", "9999-01-01"),
                                          ("amount", 9_007_199_254_740_992), ("budget", "unknown"),
                                          ("amount", 1.5), ("before", [:])] {
            var item = validItem
            item["purchases"].items[0][key] = invalid
            try assertInvalidSyncField("shoppingItems", [item])
        }
        var bad = validItem
        bad["offers"].items[0]["url"] = "https://user@example.com/商品"
        try assertInvalidSyncField("shoppingItems", [bad])
        bad = validItem
        bad["purchases"].items[0].fields.removeValue(forKey: "amount")
        try assertInvalidSyncField("shoppingItems", [bad])
        bad = validItem
        bad["kind"] = "repeat"
        bad["schedule"] = ["days": 3651, "automatic": true, "deferred": false, "due": "2025-01-01"]
        try assertInvalidSyncField("shoppingItems", [bad])
        bad = validItem
        var later = legacyPurchase
        later["date"] = "2025-01-02"
        later["id"] = "p2"
        bad["purchases"] = [legacyPurchase, later]
        try assertInvalidSyncField("shoppingItems", [bad])
    }

    func testMissingExpenseAmountAndDuplicateLinksAreRejectedButLegacyDecimalsSurvive() throws {
        var expense: J = ["id": "food", "date": "2025-01-01", "createdAt": "2025-01-01T00:00:00Z"]
        try assertInvalidSyncField("budgetData", ["expenses": ["2025-01": [expense]]])
        expense["amount"] = 123.5
        var data = Payload.empty
        data["budgetData"] = ["expenses": ["2025-01": [expense]]]
        data["shoppingItems"] = [validItem]
        let fixture = SyncFixture()
        try fixture.send(data, id: "web")
        let saved = try fixture.documents.snapshot("web")
        XCTAssertEqual(saved.record.data["budgetData"], data["budgetData"])
        XCTAssertEqual(saved.record.data["shoppingItems"], [validItem])
        let link: J = ["purchaseId": "p", "date": "2025-01-01", "amount": 10]
        expense["purchaseLinks"] = [link, link]
        try assertInvalidSyncField("budgetData", ["expenses": ["2025-01": [expense]]])
        expense["origin"] = "manual"
        expense["purchaseLinks"] = [link]
        try assertInvalidSyncField("budgetData", ["expenses": ["2025-01": [expense]]])
    }
}

extension SyncTests {
    func testTamperingWithPromotionTimestampCannotMasqueradeAsNewAPIUpdate() throws {
        let fixture = SyncFixture()
        try fixture.send(dataFor("2026-02-14"), id: "web")
        fixture.files[snapshots + "/api"] = ["uploadedAt": 9, "deviceId": "api", "data": ["routines": []]]
        let before = try fixture.history()
        try fixture.delete(before.entries[0], from: before)
        let valid = fixture.files
        fixture.files[owner + "/dailyHistory/2026-02"]?["entries"]["2026-02-14"] = day(routine: "changed")
        fixture.files[snapshots + "/api"]?["iosPromotion"]["uploadedAt"] = 8
        let tampered = try fixture.history()
        XCTAssertEqual(tampered.impact(of: tampered.entries[0]), .historyOnly)
        XCTAssertNil(tampered.entries.first?.record.data.fields["dailyHistory"])

        // API が同じ親を上書きしたときは、古い結び付けを無視して新しい版の共通項目を照合する。
        fixture.files = valid
        fixture.files[snapshots + "/api"]?["uploadedAt"] = 110
        fixture.files[snapshots + "/api"]?["data"]["routines"] = [["id": "new"]]
        fixture.files[owner]?["lastModified"] = 110
        fixture.files[owner]?["routines"] = [["id": "new"]]
        let hot = try fixture.history()
        XCTAssertEqual(hot.impact(of: hot.entries[0]), .clearCloud)
        XCTAssertEqual(hot.entries[0].record.data["dailyHistory"], ["2026-02-14": day()])
    }
}

extension SyncTests {
    @MainActor
    private func promotedAPIWithPartialFields() throws -> SyncTestGateway {
        let gateway = SyncTestGateway()
        var web = dataFor("2026-02-14")
        web["dailyProgress"] = day("2026-03-01", routine: "other")
        web["todoLists"] = [["id": "cloud", "items": [["title": "返信"]]]]
        web["settings"]["trainDelay"]["future"] = "別の端末"
        try gateway.fixture.send(web, id: "B")
        gateway.fixture.files[snapshots + "/A"] = [
            "uploadedAt": 9, "deviceId": "api",
            "data": ["routines": [["id": "restored"]], "dailyProgress": .null, "settings": ["theme": "dark"]]
        ]
        let before = try gateway.fixture.history()
        try gateway.fixture.delete(before.entries[0], from: before)
        return gateway
    }

    @MainActor
    func testPromotedAPIRestoreMergesOnlyMissingDaysAndUsesEffectiveRevisionForLastDeletion() async throws {
        let profiles = try newProfile()
        let store = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        let ownProgress = day("2026-03-01", routine: "mine")
        let ownTodos: J = [["id": "mine", "items": [["title": "読書"]]]]
        try await store.edit {
            $0["dailyProgress"] = ownProgress
            $0["todoLists"] = ownTodos
            $0["settings"]["trainDelay"]["future"] = "この端末"
        }
        let gateway = try promotedAPIWithPartialFields()
        let sync = SyncController(store: store, gateway: gateway)
        await sync.list()
        let history = try XCTUnwrap(sync.history)
        let target = try XCTUnwrap(history.entries.first)
        XCTAssertEqual(target.record.data.fields["dailyProgress"], .null)
        XCTAssertNil(target.record.data.fields["todoLists"])
        XCTAssertEqual(target.record.data["settings"], ["theme": "dark"])
        XCTAssertEqual(target.record.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertNotEqual(target.record.revision.contentTag, target.effectiveRevision.contentTag)
        XCTAssertEqual(history.impact(of: target), .clearCloud)
        sync.ask(target, deleting: false)
        await sync.confirm()
        XCTAssertNil(sync.issue)
        XCTAssertEqual(store.data["dailyProgress"], ownProgress)
        XCTAssertEqual(store.data["todoLists"], ownTodos)
        XCTAssertEqual(store.data["settings"]["trainDelay"]["future"], "この端末")
        XCTAssertEqual(store.data["settings"]["theme"], "dark")
        XCTAssertEqual(store.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertEqual(store.data["routines"], [["id": "restored"]])
        XCTAssertEqual(store.sync.remoteTag, history.latest?.contentTag)
        XCTAssertFalse(sync.hasRemoteChanges)
        let reopened = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        XCTAssertEqual(reopened.sync.remoteTag, history.latest?.contentTag)
        XCTAssertEqual(reopened.data["dailyProgress"], ownProgress)
        sync.ask(target, deleting: true)
        await sync.confirm()
        XCTAssertNil(sync.issue)
        XCTAssertTrue(gateway.fixture.files.isEmpty)
        XCTAssertEqual(store.data["dailyProgress"], ownProgress)
        XCTAssertEqual(store.data["todoLists"], ownTodos)
    }

    @MainActor
    func testEditingAfterPartialAPIRestoreChecksEffectiveVersionAndUploadsPreservedLocalFields() async throws {
        let store = try await DailyStore.open(uid: "owner", profiles: newProfile(), access: .firebase)
        try await store.edit { $0["dailyProgress"] = day("2026-03-01", routine: "mine") }
        let gateway = try promotedAPIWithPartialFields()
        let sync = SyncController(store: store, gateway: gateway)
        await sync.list()
        let target = try XCTUnwrap(sync.history?.entries.first)
        sync.ask(target, deleting: false)
        await sync.confirm()
        try await store.edit { $0["settings"]["theme"] = "auto" }
        await sync.request(.smart)
        XCTAssertEqual(sync.pending?.action, .upload)
        await sync.confirm()
        let saved = try XCTUnwrap(gateway.fixture.documents.latest())
        XCTAssertNil(sync.issue)
        XCTAssertEqual(saved.data["dailyProgress"], day("2026-03-01", routine: "mine"))
        XCTAssertEqual(saved.data["settings"]["theme"], "auto")
        XCTAssertEqual(saved.data["dailyHistory"], ["2026-02-14": day()])
        XCTAssertEqual(store.sync.remoteTag, saved.revision.contentTag)
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertFalse(sync.hasRemoteChanges)
    }

    func testUnpromotedAPIRestoreFillsOnlyDailyHistoryFromMatchingLatest() throws {
        let fixture = SyncFixture()
        fixture.files[owner] = [
            "deviceId": "api", "lastModified": 100, "routines": [], "todoLists": [["id": "web", "items": []]],
            "dailyHistory": ["2026-02-14": day()], "dailyProgress": day()
        ]
        fixture.files[snapshots + "/A"] = ["uploadedAt": 100, "deviceId": "api", "data": ["routines": []]]
        let entry = try fixture.documents.snapshot("A")
        XCTAssertEqual(entry.record.data, ["routines": [], "dailyHistory": ["2026-02-14": day()]])
        XCTAssertEqual(entry.effectiveRevision, try fixture.documents.latest()?.revision)
        fixture.files[owner]?.fields.removeValue(forKey: "dailyHistory")
        let missing = try fixture.documents.snapshot("A")
        XCTAssertEqual(missing.record.data, ["routines": []])
    }
}

extension SyncTests {
    func testPromotionOfAlreadySupplementedAPIUsesOriginalBodyForSubsequentDeletion() throws {
        let fixture = SyncFixture()
        let fields: J = ["routines": [], "dailyHistory": ["2026-02-14": day()], "dailyProgress": day()]
        fixture.files[owner] = fields
        fixture.files[owner]?["deviceId"] = "api"
        fixture.files[owner]?["lastModified"] = 100
        fixture.files[snapshots + "/B"] = ["uploadedAt": 100, "deviceId": "api", "data": fields]
        fixture.files[snapshots + "/A"] = ["uploadedAt": 100, "deviceId": "api", "data": ["routines": []]]
        let shown = try fixture.history()
        XCTAssertEqual(shown.entries[1].record.data["dailyHistory"], fields["dailyHistory"])
        try fixture.delete(shown.entries[0], from: shown)
        let last = try fixture.history()
        XCTAssertEqual(last.entries[0].record.data, ["routines": [], "dailyHistory": fields["dailyHistory"]])
        XCTAssertEqual(last.impact(of: last.entries[0]), .clearCloud)
        try fixture.delete(last.entries[0], from: last)
        XCTAssertTrue(fixture.files.isEmpty)
    }
}

@MainActor
private final class WindowSyncBackend: SessionBackend {
    let gateway = SyncTestGateway()
    let user = SessionUser(uid: "owner", email: nil, isAnonymous: false)
    var currentUser: SessionUser?
    var emit: ((SessionUser?) -> Void)?

    func observe(_ changed: @escaping (SessionUser?) -> Void) -> () -> Void {
        emit = changed
        return { [weak self] in self?.emit = nil }
    }

    func login(_ credentials: LoginCredentials?) async throws -> SessionUser {
        currentUser = user
        emit?(user)
        return user
    }

    func logout() throws { currentUser = nil; emit?(nil) }
    func verifyApp() async throws {}
    func services(for store: DailyStore) throws -> SessionServices {
        SessionServices(cloud: nil, ensureProfile: {}, watchGrant: { _ in {} }, syncGateway: gateway)
    }
}

extension SyncTests {
    @MainActor
    func testSessionWindowsShareOneUploadAndListenerUntilSignOut() async throws {
        let backend = WindowSyncBackend()
        let gateway = backend.gateway
        let session = SessionController(backend: backend, profiles: try newProfile())
        await session.start()
        backend.currentUser = backend.user
        backend.emit?(backend.user)
        for _ in 0..<100 {
            if session.store != nil { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        let store = try XCTUnwrap(session.store)
        let first = try XCTUnwrap(session.syncController)
        let a = UUID(), b = UUID()
        await first.attach(a, session: session)
        let second = try XCTUnwrap(session.syncController)
        await second.attach(b, session: session)
        XCTAssertEqual(gateway.observations, 1)
        try await store.edit { $0["settings"]["theme"] = "dark" }
        await first.request(.upload, window: a)
        let prompt = try XCTUnwrap(first.pending)
        XCTAssertEqual(prompt.window, a)
        XCTAssertEqual(second.pending?.id, prompt.id)
        gateway.beforeUpload = {
            let receipt = try XCTUnwrap(store.sync.unconfirmed)
            await second.request(.upload, window: b)
            await second.refresh()
            XCTAssertNil(second.pending)
            XCTAssertEqual(store.sync.unconfirmed, receipt)
            first.detach(a)
            XCTAssertNotNil(gateway.receive)
        }
        defer { gateway.beforeUpload = nil }
        await first.confirm(id: prompt.id)
        XCTAssertNil(store.sync.unconfirmed)
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertNil(first.issue)
        XCTAssertEqual(gateway.fixture.ids.count, 1)
        XCTAssertEqual(try gateway.fixture.documents.latest()?.data["settings"]["theme"], "dark")
        let late = try XCTUnwrap(gateway.receive)
        try gateway.fixture.send(dataFor("2026-02-14"), id: "other", now: 300)
        late(true)
        for _ in 0..<100 {
            if second.hasRemoteChanges && !second.busy { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        XCTAssertTrue(second.hasRemoteChanges)
        await second.request(.download, window: b)
        XCTAssertEqual(second.pending?.window, b)
        first.cancel(id: prompt.id)
        XCTAssertEqual(second.pending?.window, b)
        second.detach(b)
        XCTAssertNil(second.pending)
        XCTAssertTrue(session.logout())
        XCTAssertNil(session.syncController)
        XCTAssertNil(gateway.receive)
        late(true)
        XCTAssertFalse(store.isCurrent)
        XCTAssertEqual(store.data["settings"]["theme"], "dark")
    }
}

extension SyncTests {
    @MainActor
    func testBadProgressDateCannotReplaceRecordsOrAdvanceSync() async throws {
        let profiles = try newProfile()
        let store = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        let gateway = SyncTestGateway()
        try gateway.fixture.send(dataFor("2026-02-14"), id: "current")
        let sync = SyncController(store: store, gateway: gateway)
        await sync.start()
        let data = store.data
        let baseline = store.sync
        XCTAssertEqual(data["dailyHistory"], ["2026-02-14": day()])
        for date in ["2026-02-30", "9999-01-01"] {
            try assertInvalidSyncField("dailyProgress", day(date))
            gateway.fixture.files[owner] = ["lastModified": 9999999999999, "deviceId": "web",
                                            "dailyProgress": day(date), "settings": ["theme": "dark"]]
            await sync.refresh()
            XCTAssertNotNil(sync.issue)
            XCTAssertEqual(store.data, data)
            XCTAssertEqual(store.sync, baseline)
        }
        let reopened = try await DailyStore.open(uid: "owner", profiles: profiles, access: .firebase)
        XCTAssertEqual(reopened.data, data)
        XCTAssertEqual(reopened.sync, baseline)
    }
}
