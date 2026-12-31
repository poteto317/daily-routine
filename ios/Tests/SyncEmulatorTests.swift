#if DEBUG && targetEnvironment(simulator)
import FirebaseFirestore
import XCTest
@testable import DailyRoutine

final class SyncEmulatorTests: XCTestCase {
    private func records(_ key: String, title: J = "読書") -> J {
        var body = Payload.empty
        body["routines"] = [["id": "r", "title": title, "daysOfWeek": [0, 7], "extra": 1.5]]
        body["dailyHistory"][key] = ["date": .string(key), "completedRoutineIds": ["r"], "routineSnapshots": []]
        body["journalHistory"]["2026-01-02"] = ["content": "以前の日記", "unknown": true]
        return body
    }

    @MainActor
    func testTwoUIDsRoundTripAndRejectCrossAccountReadsWritesAndDeletes() async throws {
        try await FirebaseEmulator.withSession { first in
            let owner = try await first.login()
            let original = SyncController(store: owner)
            try await owner.edit { $0 = records("2026-02-12") }
            await original.start(session: first.session)
            await original.request(.upload)
            await original.confirm()
            let ownerAccess = try first.session.requireCloud(for: owner)
            let a = try SyncRepository(cloud: ownerAccess)
            let firstHistory = try await a.history()
            let saved = try XCTUnwrap(firstHistory.entries.first)
            XCTAssertEqual(saved.record.data["journalHistory"]["2026-01-02"], [["content": "以前の日記", "unknown": true]])
            let latest = try await a.latest()
            XCTAssertEqual(latest?.data["dailyHistory"], owner.data["dailyHistory"])
            XCTAssertFalse(owner.hasLocalChanges)
            let parent = "users/\(owner.uid)/syncSnapshots/\(saved.id)"
            let snapshot = try await ownerAccess.read(ownerAccess.document(parent))
            XCTAssertTrue(snapshot.data()?["updatedAt"] is Timestamp)
            let main = try await ownerAccess.read(ownerAccess.document(parent + "/payload/main"))
            XCTAssertEqual(main.data()?["dailyHistoryMonths"] as? [String], ["2026-02"])
            XCTAssertNotNil(snapshot.data()?["data"])
            XCTAssertNotNil(main.data()?["data"])
            try await FirebaseEmulator.withSession { second in
                let other = try await second.login()
                XCTAssertFalse(other.uid == owner.uid)
                let cloud = try second.session.requireCloud(for: other)
                let b = try SyncRepository(cloud: cloud)
                let request = try SyncUpload(data: records("2026-03-01"), expected: nil, deviceID: other.sync.deviceID)
                _ = try await b.upload(request, allowLarge: false, check: {})
                let copy = try await b.latest()
                XCTAssertEqual(copy?.data["dailyHistory"]["2026-03-01"]["completedRoutineIds"], ["r"])
                for path in ["users/" + owner.uid, parent, parent + "/payload/main", parent + "/dailyHistory/2026-02"] {
                    let ref = try cloud.document(path)
                    do {
                        _ = try await cloud.read(ref)
                        XCTFail("他の利用者の記録を取得できた")
                    } catch { XCTAssertEqual((error as NSError).code, FirestoreErrorCode.Code.permissionDenied.rawValue) }
                    for deleting in [true, false] {
                        do {
                            try await cloud.transaction { tx -> Void in
                                if deleting { tx.deleteDocument(ref) }
                                else { tx.setData(["attempt": true], forDocument: ref) }
                            }
                            XCTFail("他の利用者の記録を変更できた")
                        } catch { XCTAssertEqual((error as NSError).code, FirestoreErrorCode.Code.permissionDenied.rawValue) }
                    }
                }
            }
            let after = try await a.history()
            XCTAssertTrue(after == firstHistory)
            original.stop()
        }
    }

    @MainActor
    func testTwoDevicesCannotOverwriteOrDeleteAnotherDevicesNewVersion() async throws {
        try await FirebaseEmulator.withSession { first in
            let email = UUID().uuidString.lowercased() + "@example.com"
            let password = UUID().uuidString
            let owner = try await first.login(LoginCredentials(email: email, password: password, register: true))
            let a = try SyncRepository(cloud: first.session.requireCloud(for: owner))
            let one = try SyncUpload(data: records("2026-01-01"), expected: nil, deviceID: owner.sync.deviceID)
            let version = try await a.upload(one, allowLarge: false, check: {})
            try await FirebaseEmulator.withSession { second in
                let sibling = try await second.login(LoginCredentials(email: email, password: password, register: false))
                XCTAssertTrue(sibling.uid == owner.uid)
                let b = try SyncRepository(cloud: second.session.requireCloud(for: sibling))
                let sync = SyncController(store: sibling)
                await sync.start(session: second.session)
                XCTAssertNil(sync.issue)
                XCTAssertFalse(sync.busy)
                XCTAssertTrue(sibling.sync.remoteTag == version.contentTag)
                XCTAssertEqual(sibling.revision, 1)
                XCTAssertGreaterThan(sibling.sync.syncedAt, 0)
                XCTAssertEqual(sibling.data["dailyHistory"]["2026-01-01"]["completedRoutineIds"], ["r"])
                let shown = try await b.history()
                let target = try XCTUnwrap(shown.entries.first)
                let stale = try SyncUpload(data: records("2026-02-02"), expected: version, deviceID: sibling.sync.deviceID)
                let newer = try SyncUpload(data: records("2026-03-03"), expected: version, deviceID: owner.sync.deviceID)
                let current = try await a.upload(newer, allowLarge: false, check: {})
                try await second.waitFor { sync.hasRemoteChanges }
                do {
                    _ = try await b.upload(stale, allowLarge: false, check: {})
                    XCTFail("古い送信が成功した")
                } catch { XCTAssertEqual(error as? SyncError, .changed) }
                do {
                    try await b.delete(target, confirmed: shown, check: {})
                    XCTFail("古い削除が成功した")
                } catch { XCTAssertEqual(error as? SyncError, .changed) }
                let after = try await b.history()
                XCTAssertEqual(after.entries.count, 2)
                XCTAssertTrue(after.latest == current)
                XCTAssertEqual(after.entries.first?.record.data["dailyHistory"]["2026-03-03"]["completedRoutineIds"], ["r"])
                XCTAssertNil(sibling.data["dailyHistory"].fields["2026-03-03"])
                sync.stop()
            }
        }
    }

    @MainActor
    func testSixUploadsPruneAndAtomicPromotionRemovesObsoleteMonthsThenLast() async throws {
        try await FirebaseEmulator.withSession { emulator in
            let store = try await emulator.login()
            let cloud = try emulator.session.requireCloud(for: store)
            let root = "users/" + store.uid
            let remote = try SyncRepository(cloud: cloud)
            var expected: RemoteRevision?
            for n in 1...6 {
                let request = try SyncUpload(data: records("2026-0\(n)-01"), expected: expected,
                                             deviceID: store.sync.deviceID, id: "v\(n)")
                expected = try await remote.upload(request, allowLarge: false, check: {})
            }
            let six = try await remote.history()
            XCTAssertEqual(six.entries.map(\.id), ["v6", "v5", "v4", "v3", "v2"])
            for path in ["/syncSnapshots/v1", "/syncSnapshots/v1/payload/main", "/syncSnapshots/v1/dailyHistory/2026-01",
                         "/dailyHistory/2026-05"] {
                let missing = try await cloud.read(cloud.document(root + path))
                XCTAssertFalse(missing.exists, path)
            }
            for n in (2...6).reversed() {
                let shown = try await remote.history()
                let target = try XCTUnwrap(shown.entries.first)
                XCTAssertEqual(target.id, "v\(n)")
                try await remote.delete(target, confirmed: shown, check: {})
                let months = try await cloud.read(cloud.collection(root + "/dailyHistory"))
                XCTAssertEqual(months.map(\.documentID), n > 2 ? ["2026-0\(n - 1)"] : [])
            }
            let empty = try await remote.history()
            XCTAssertTrue(empty.entries.isEmpty)
            XCTAssertNil(empty.latest)
        }
    }
}
#endif

#if DEBUG && targetEnvironment(simulator)
extension SyncEmulatorTests {
    @MainActor
    func testPromotedProgressRemainsOnLatestUntilLastSnapshotDeletion() async throws {
        try await FirebaseEmulator.withSession { emu in
            let store = try await emu.login()
            let cloud = try emu.session.requireCloud(for: store)
            let remote = try SyncRepository(cloud: cloud)
            let first = try SyncUpload(data: records("2025-02-01"), expected: nil, deviceID: store.sync.deviceID, id: "A")
            let revision = try await remote.upload(first, allowLarge: false, check: {})
            let parent = try cloud.document("users/\(store.uid)/syncSnapshots/A")
            try await cloud.transaction { tx -> Void in
                tx.updateData(["extension": ["raw": 1]], forDocument: parent)
            }
            var data = records("2025-03-01")
            data["dailyProgress"] = ["date": "2025-03-01", "completedRoutineIds": ["r"]]
            let second = try SyncUpload(data: data, expected: revision, deviceID: store.sync.deviceID, id: "B")
            _ = try await remote.upload(second, allowLarge: false, check: {})
            let two = try await remote.history()
            try await remote.delete(try XCTUnwrap(two.entries.first), confirmed: two, check: {})
            let latest = try await remote.latest()
            XCTAssertEqual(latest?.data["dailyProgress"], data["dailyProgress"])
            let rawParent = try await cloud.read(parent)
            XCTAssertEqual(rawParent.data()?["extension"] as? [String: Int], ["raw": 1])
            XCTAssertTrue((rawParent.data()?["data"] as? [String: Any])?["dailyProgress"] is NSNull)
            let one = try await remote.history()
            let last = try XCTUnwrap(one.entries.first)
            XCTAssertEqual(one.impact(of: last), .clearCloud)
            try await remote.delete(last, confirmed: one, check: {})
            let end = try await remote.latest()
            let days = try await cloud.read(cloud.collection("users/\(store.uid)/dailyHistory"))
            XCTAssertTrue(end == nil)
            XCTAssertTrue(days.isEmpty)
        }
    }

    @MainActor
    func testPartialAPIRestoreKeepsLocalProgressButDownloadAppliesPromotedLatest() async throws {
        try await FirebaseEmulator.withSession { emu in
            let store = try await emu.login()
            let cloud = try emu.session.requireCloud(for: store)
            let remote = try SyncRepository(cloud: cloud)
            let parent = try cloud.document("users/\(store.uid)/syncSnapshots/api")
            try await cloud.transaction { tx -> Void in
                tx.setData(["uploadedAt": 1, "deviceId": "api",
                            "data": ["routines": [["id": "r"]], "dailyProgress": NSNull()] as [String: Any]],
                           forDocument: parent)
            }
            var web = records("2025-03-01")
            web["dailyProgress"] = ["date": "2025-03-01", "completedRoutineIds": ["r"]]
            let newer = try SyncUpload(data: web, expected: nil, deviceID: "web", id: "B")
            _ = try await remote.upload(newer, allowLarge: false, check: {})
            let two = try await remote.history()
            try await remote.delete(try XCTUnwrap(two.entries.first), confirmed: two, check: {})
            let local: J = ["date": "2025-03-02", "completedRoutineIds": ["mine"]]
            try await store.edit { $0["dailyProgress"] = local }
            let sync = SyncController(store: store, gateway: remote)
            await sync.list()
            let entry = try XCTUnwrap(sync.history?.entries.first)
            XCTAssertEqual(entry.id, "api")
            sync.ask(entry, deleting: false)
            await sync.confirm()
            XCTAssertNil(sync.issue)
            XCTAssertEqual(store.data["dailyProgress"], local)
            XCTAssertEqual(store.data["dailyHistory"], web["dailyHistory"])
            XCTAssertEqual(store.sync.remoteTag, entry.effectiveRevision.contentTag)
            XCTAssertFalse(sync.hasRemoteChanges)
            await sync.request(.download)
            XCTAssertEqual(sync.pending?.action, .download)
            await sync.confirm()
            XCTAssertNil(sync.issue)
            XCTAssertEqual(store.data["dailyProgress"], web["dailyProgress"])
            XCTAssertEqual(store.sync.remoteTag, entry.effectiveRevision.contentTag)
            XCTAssertFalse(sync.hasRemoteChanges)
            sync.ask(entry, deleting: true)
            await sync.confirm()
            XCTAssertNil(sync.issue)
            let empty = try await remote.history()
            XCTAssertTrue(empty.entries.isEmpty)
            XCTAssertNil(empty.latest)
        }
    }
}
#endif
