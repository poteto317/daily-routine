import XCTest
@testable import DailyRoutine

final class CoreTests: XCTestCase {
    func testEmptyPayloadHasEveryWebFieldAndNoSeededRecords() throws {
        let data = Payload.empty
        XCTAssertEqual(data.fields.count, 21)
        XCTAssertEqual(data.fields["dailyProgress"], .null)
        XCTAssertEqual(data["settings"]["defaultDurationMinutes"], 30)
        XCTAssertEqual(data["settings"]["visibleFeatures"]["shoppingList"], true)
        XCTAssertEqual(data["workoutExercises"], [])
        XCTAssertEqual(data["budgetData"]["expenses"], [:])
        XCTAssertNoThrow(try Payload.validate(data))
    }

    func testJapanDayAtMidnightAndLeapYear() throws {
        let midnight = Date(timeIntervalSince1970: 54_000)
        XCTAssertEqual(JST.day(midnight.addingTimeInterval(-1)), "1970-01-01")
        XCTAssertEqual(JST.day(midnight), "1970-01-02")
        XCTAssertEqual(JST.date("1970-01-02"), midnight)
        XCTAssertEqual(JST.iso(midnight), "1970-01-01T15:00:00.000Z")
        XCTAssertEqual(JST.day(Date(timeIntervalSince1970: 1_767_193_200)), "2026-01-01")
        XCTAssertEqual(JST.day(try XCTUnwrap(JST.date("2024-02-29"))), "2024-02-29")
        for invalid in ["2025-02-29", "2024-4-01", "2024-04-31", "2024/04/01", "0000-01-01", "2024-03-00"] {
            XCTAssertNil(JST.date(invalid), invalid)
        }
    }
}

extension CoreTests {
    func testJSONRoundTripDistinguishesNullMissingAndExactIntegers() throws {
        let value: J = ["a": [true, 5.25, "朝", 9_007_199_254_740_993], "b": .null, "c": false]
        let decoded = try JSONDecoder().decode(J.self, from: JSONEncoder().encode(value))
        XCTAssertEqual(decoded, value)
        XCTAssertEqual(decoded["a"].items.map(\.string), [nil, nil, "朝", nil])
        XCTAssertEqual(decoded["a"].items.last?.int, 9_007_199_254_740_993)
        XCTAssertEqual(decoded["c"].bool, false)
        XCTAssertEqual(decoded.fields["b"], .null)
        XCTAssertNil(decoded.fields["missing"])
        XCTAssertEqual(J.double(1), J.int(1))
        XCTAssertNotEqual(J.double(9_007_199_254_740_992), J.int(9_007_199_254_740_993))
        XCTAssertNil(J.double(.infinity).int)
        XCTAssertThrowsError(try JSONEncoder().encode(J.double(.nan)))
    }

    func testPayloadRejectsMissingAndInvalidStructures() {
        var missing = Payload.empty
        missing.fields.removeValue(forKey: "dailyProgress")
        XCTAssertThrowsError(try Payload.validate(missing))
        let invalid: [String: J] = [
            "routines": [1], "settings": ["visibleFeatures": false],
            "workoutExercises": .null, "dailyHistory": ["2026-04-10": []],
            "mealHistory": ["2026-04-10": [false]], "budgetData": ["expenses": ["2026-04": ""]]
        ]
        for (key, value) in invalid {
            var data = Payload.empty
            data[key] = value
            XCTAssertThrowsError(try Payload.validate(data), key)
        }
        XCTAssertThrowsError(try Payload.merge(local: Payload.empty, remote: []))
    }

    func testLegacyMergeHonorsExplicitEmptyAndUnknownAttributes() throws {
        var local = Payload.empty
        local["settings"]["visibleFeatures"]["nextFeature"] = false
        local["settings"]["trainDelay"]["extra"] = "残す"
        local["workoutExercises"] = [["id": "squat"]]
        local["shoppingItems"] = [["id": "coffee"]]
        local["dailyProgress"] = ["date": "2026-04-01", "completedRoutineIds": ["r"]]
        let remote: J = [
            "shoppingItems": [], "dailyProgress": .null,
            "settings": ["trainDelay": ["enabled": true], "visibleFeatures": ["journal": false]],
            "newField": ["extra": 8], "deviceId": "remote", "lastModified": 5,
        ]
        let data = try Payload.merge(local: local, remote: remote)
        XCTAssertEqual(data["settings"]["visibleFeatures"]["nextFeature"], false)
        XCTAssertEqual(data["settings"]["visibleFeatures"]["journal"], false)
        XCTAssertEqual(data["settings"]["trainDelay"]["enabled"], true)
        XCTAssertEqual(data["settings"]["trainDelay"]["extra"], "残す")
        XCTAssertEqual(data["dailyProgress"]["date"], "2026-04-01")
        XCTAssertEqual(data["workoutExercises"], [["id": "squat"]])
        XCTAssertEqual(data["shoppingItems"], [])
        XCTAssertEqual(data["newField"]["extra"], 8)
        XCTAssertNil(data.fields["deviceId"])
        XCTAssertNil(data.fields["lastModified"])
        XCTAssertEqual(local["shoppingItems"], [["id": "coffee"]])
    }
}

extension CoreTests {
    private func directory() throws -> URL {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        addTeardownBlock { try FileManager.default.removeItem(at: directory) }
        return directory
    }

    private func files(_ directory: URL) throws -> [URL] {
        try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
    }

    @MainActor
    func testOpeningOrSavingDefaultsDoesNotCreateARecord() async throws {
        let root = try directory()
        let store = try await DailyStore.open(uid: "first", profiles: ProfileStore(directory: root))
        XCTAssertEqual(store.data.fields.count, 21)
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertFalse(store.isAdmin)
        try await store.edit { $0["settings"]["theme"] = "light" }
        XCTAssertEqual(store.revision, 0)
        XCTAssertEqual(try files(root), [])
        store.refreshClock(Date(timeIntervalSince1970: 53_999))
        XCTAssertEqual(store.today, "1970-01-01")
        store.refreshClock(Date(timeIntervalSince1970: 54_000))
        XCTAssertEqual(store.today, "1970-01-02")
    }

    @MainActor
    func testLocalEditsDoNotBecomeUnsyncedDataEvenOnReopen() async throws {
        let folder = try directory()
        let store = try await DailyStore.open(uid: "me", profiles: ProfileStore(directory: folder))
        try await store.editLocal { $0["timer"] = ["until": 1_767_193_200] }
        let reopened = try await DailyStore.open(uid: "me", profiles: ProfileStore(directory: folder))
        XCTAssertEqual(reopened.local["timer"]["until"], 1_767_193_200)
        XCTAssertNil(reopened.data.fields["timer"])
        XCTAssertEqual(reopened.revision, 0)
        XCTAssertFalse(reopened.hasLocalChanges)
        XCTAssertTrue(reopened.sync.deviceID == store.sync.deviceID)
    }

    @MainActor
    func testRapidEditsApplyToLatestSavedCopyWithoutLosingUnknownAttributes() async throws {
        let folder = try directory()
        let store = try await DailyStore.open(uid: "one", profiles: ProfileStore(directory: folder))
        try await store.edit { $0["settings"]["future"] = ["value": 6] }
        try await withThrowingTaskGroup(of: Void.self) { group in
            for index in 0..<16 {
                group.addTask {
                    try await store.editBoth { data, local in
                        data["settings"]["count"] = .int((data["settings"]["count"].int ?? 0) + 1)
                        local["entries"].items.append(.int(index))
                    }
                }
            }
            try await group.waitForAll()
        }
        let reopened = try await DailyStore.open(uid: "one", profiles: ProfileStore(directory: folder))
        XCTAssertEqual(store.data, reopened.data)
        XCTAssertEqual(reopened.data["settings"]["future"]["value"], 6)
        XCTAssertEqual(reopened.data["settings"]["count"], 16)
        XCTAssertEqual(reopened.local["entries"].items.compactMap(\.int).sorted(), Array(0..<16))
        XCTAssertTrue(reopened.hasLocalChanges)
        XCTAssertEqual(reopened.revision, 17)
    }

    @MainActor
    func testWriteRefusalKeepsBothCopiesAndPermitsRetry() async throws {
        let folder = try directory()
        let root = folder.appending(path: "blocked", directoryHint: .isDirectory)
        let store = try await DailyStore.open(uid: "me", profiles: ProfileStore(directory: root))
        let marker = Data("残す".utf8)
        try marker.write(to: root)
        do {
            try await store.editBoth { data, local in
                data["settings"]["theme"] = "dark"
                local["key"] = "unsaved"
            }
            XCTFail("保存失敗を呼び出し元へ返さなかった")
        } catch {
            XCTAssertEqual(store.data["settings"]["theme"], "light")
            XCTAssertNil(store.local.fields["key"])
            XCTAssertEqual(store.revision, 0)
            XCTAssertFalse(store.hasLocalChanges)
            XCTAssertEqual(try Data(contentsOf: root), marker)
        }
        try FileManager.default.removeItem(at: root)
        try await store.edit { $0["settings"]["theme"] = "dark" }
        XCTAssertEqual(store.revision, 1)
    }

    @MainActor
    func testCorruptionOrAConcurrentFileChangeCannotBeOverwritten() async throws {
        let folder = try directory()
        let profiles = ProfileStore(directory: folder)
        let store = try await DailyStore.open(uid: "one", profiles: profiles)
        try await store.editLocal { $0["key"] = "first" }
        let file = try XCTUnwrap(try files(folder).first)
        let marker = Data("{".utf8)
        try marker.write(to: file)
        do {
            _ = try await DailyStore.open(uid: "one", profiles: profiles)
            XCTFail("破損したファイルを開いた")
        } catch {
            XCTAssertEqual(try Data(contentsOf: file), marker)
        }
        do {
            try await store.editLocal { $0["key"] = "second" }
            XCTFail("破損したファイルを上書きした")
        } catch {
            XCTAssertEqual(try Data(contentsOf: file), marker)
            XCTAssertEqual(store.local["key"], "first")
        }
    }

    @MainActor
    func testInvalidEditDoesNotCommitAnyPartOfTheChange() async throws {
        let root = try directory()
        let store = try await DailyStore.open(uid: "one", profiles: ProfileStore(directory: root))
        do {
            try await store.editBoth { data, local in
                data.fields.removeValue(forKey: "dailyHistory")
                local["filter"] = "new"
            }
            XCTFail("欠損した本文を保存した")
        } catch {
            XCTAssertNil(store.local.fields["filter"])
            XCTAssertEqual(store.data["dailyHistory"], [:])
            XCTAssertEqual(try files(root), [])
        }
    }

    @MainActor
    func testProfilesAreIsolatedAndOldSessionIsRejectedAfterReturningToSameUID() async throws {
        let root = try directory()
        let profiles = ProfileStore(directory: root)
        let first = try await DailyStore.open(uid: "../one", profiles: profiles)
        try await first.editLocal { $0["owner"] = "one" }
        first.invalidate()
        let other = try await DailyStore.open(uid: "two", profiles: profiles)
        XCTAssertNil(other.local.fields["owner"])
        try await other.editLocal { $0["owner"] = "two" }
        other.invalidate()
        let latest = try await DailyStore.open(uid: "../one", profiles: profiles)
        XCTAssertEqual(latest.local["owner"], "one")
        XCTAssertNotEqual(first.sessionID, latest.sessionID)
        XCTAssertTrue(latest.isCurrent)
        XCTAssertFalse(first.isCurrent)
        XCTAssertEqual(try files(root).count, 2)
        do {
            try await first.editLocal { _ in XCTFail("終了した世代で編集された") }
            XCTFail("終了したセッションの呼び出しが成功した")
        } catch {
            let reopened = try await DailyStore.open(uid: "../one", profiles: profiles)
            XCTAssertEqual(reopened.local["owner"], "one")
        }
    }

    @MainActor
    func testNavigationUsesWebPageIDs() async {
        let navigation = AppNavigation()
        XCTAssertEqual(navigation.selection, "home")
        navigation.open("todo-list-abc")
        XCTAssertEqual(navigation.selection, "todo-list-abc")
    }
}

extension CoreTests {
    @MainActor
    func testInvalidationRejectsDelayedPermissionAndWriteInProgress() async throws {
        let root = try directory()
        let store = try await DailyStore.open(uid: "old", profiles: ProfileStore(directory: root))
        store.isAdmin = true
        XCTAssertTrue(store.isAdmin)
        do {
            try await store.editLocal { local in
                local["filter"] = "更新"
                store.invalidate()
            }
            XCTFail("失効した書き込みを受理した")
        } catch ProfileError.inactive {
            XCTAssertFalse(store.isAdmin)
            store.isAdmin = true
            XCTAssertFalse(store.isAdmin)
            XCTAssertEqual(try files(root), [])
            XCTAssertNil(store.local.fields["filter"])
        }
    }

    func testIndependentWritersCannotReplaceTheSameSnapshotTwice() async throws {
        let root = try directory()
        let profiles = (0..<8).map { _ in ProfileStore(directory: root) }
        let snapshot = try await profiles[0].load(uid: "a")
        let results = try await withThrowingTaskGroup(of: Int?.self) { group in
            for (index, files) in profiles.enumerated() {
                group.addTask {
                    var copy = snapshot.profile
                    copy.local["winner"] = .int(index)
                    do {
                        _ = try await files.save(copy, uid: "a", session: ProfileSession(), replacing: nil)
                        return index
                    } catch ProfileError.conflict { return nil }
                }
            }
            var winners: [Int] = []
            for try await result in group {
                if let result { winners.append(result) }
            }
            return winners
        }
        XCTAssertEqual(results.count, 1)
        let saved = try await profiles[0].load(uid: "a")
        XCTAssertEqual(saved.profile.local["winner"].int, results.first)
    }

    @MainActor
    func testDamagedSyncMarkerCannotBeReopenedAsPristine() async throws {
        let folder = try directory()
        let profiles = ProfileStore(directory: folder)
        let store = try await DailyStore.open(uid: "me", profiles: profiles)
        try await store.edit { $0["settings"]["theme"] = "dark" }
        let file = try XCTUnwrap(try files(folder).first)
        var document = try JSONDecoder().decode(J.self, from: Data(contentsOf: file))
        document["sync"]["syncedRevision"] = 2
        let corrupt = try JSONEncoder().encode(document)
        try corrupt.write(to: file)
        do {
            _ = try await DailyStore.open(uid: "me", profiles: profiles)
            XCTFail("本文より先の同期番号が読み込まれた")
        } catch ProfileError.corrupt {
            XCTAssertEqual(try Data(contentsOf: file), corrupt)
        }
    }
}

extension CoreTests {
    func testLegacyNullHistoryKeepsLocalButShoppingNullIsInvalid() throws {
        var local = Payload.empty
        local["weeklyLogHistory"] = ["2026-12-28": ["content": "記録"]]
        local["todoLists"] = [["id": "one"]]
        let remote: J = ["weeklyLogHistory": .null, "todoLists": .null, "future": .null]
        let merged = try Payload.merge(local: local, remote: remote)
        XCTAssertEqual(merged["weeklyLogHistory"]["2026-12-28"]["content"], "記録")
        XCTAssertEqual(merged["todoLists"], [["id": "one"]])
        XCTAssertEqual(merged.fields["future"], .null)
        XCTAssertThrowsError(try Payload.merge(local: local, remote: ["shoppingItems": .null]))
        let cleared = try Payload.merge(local: local, remote: ["weeklyLogHistory": [:]])
        XCTAssertEqual(cleared["weeklyLogHistory"], [:])
    }
}

extension CoreTests {
    func testMergeRejectsBrokenProgressAndEachHistoryDay() throws {
        let day: J = ["date": "2026-12-28", "completedRoutineIds": ["a"], "routineSnapshots": [["id": "a"]]]
        let malformed: [J] = [
            ["completedRoutineIds": []],
            ["date": false, "completedRoutineIds": []],
            ["date": "2026-12-29"],
            ["date": "2026-12-29", "completedRoutineIds": false],
            ["date": "2026-12-29", "completedRoutineIds": ["a", 1]],
            ["date": "2026-12-29", "completedRoutineIds": [], "routineSnapshots": .null],
            ["date": "2026-12-29", "completedRoutineIds": [], "routineSnapshots": [["id": "a"], false]],
        ]
        for broken in malformed {
            XCTAssertThrowsError(try Payload.merge(local: Payload.empty, remote: ["dailyProgress": broken]))
            let history: J = ["2026-12-28": day, "2026-12-29": broken]
            XCTAssertThrowsError(try Payload.merge(local: Payload.empty, remote: ["dailyHistory": history]))
        }
        let legacy: J = ["date": "2026-12-29", "completedRoutineIds": []]
        let merged = try Payload.merge(local: Payload.empty, remote: [
            "dailyProgress": legacy, "dailyHistory": ["2026-12-28": day, "2026-12-29": legacy],
        ])
        XCTAssertEqual(merged["dailyHistory"]["2026-12-28"]["routineSnapshots"], [["id": "a"]])
        XCTAssertEqual(merged["dailyProgress"]["completedRoutineIds"], [])
    }

    @MainActor
    func testInvalidDayCannotReplaceExistingFileOrDisplayedRecord() async throws {
        let root = try directory()
        let profiles = ProfileStore(directory: root)
        let store = try await DailyStore.open(uid: "a", profiles: profiles)
        let day: J = ["date": "2026-12-28", "completedRoutineIds": ["keep"]]
        try await store.edit { data in
            data["dailyHistory"]["2026-12-28"] = day
            data["dailyProgress"] = day
        }
        let file = try XCTUnwrap(try files(root).first)
        let before = try Data(contentsOf: file)
        for key in ["dailyProgress", "dailyHistory"] {
            do {
                try await store.editBoth { data, local in
                    let broken: J = ["date": "2026-12-28", "completedRoutineIds": false]
                    data[key] = key == "dailyProgress" ? broken : ["2026-12-28": broken]
                    local["pending"] = true
                }
                XCTFail("破損した日次記録を保存した")
            } catch is Payload.Invalid {}
            XCTAssertEqual(store.data["dailyProgress"]["completedRoutineIds"], ["keep"])
            XCTAssertEqual(store.data["dailyHistory"]["2026-12-28"]["completedRoutineIds"], ["keep"])
            XCTAssertNil(store.local.fields["pending"])
            XCTAssertEqual(store.revision, 1)
            XCTAssertEqual(try Data(contentsOf: file), before)
        }
    }

    @MainActor
    func testLegacyJournalMergeAndAppendPreservesEveryEntryAndUnknownFields() async throws {
        let root = try directory()
        let profiles = ProfileStore(directory: root)
        let store = try await DailyStore.open(uid: "a", profiles: profiles)
        let original: J = ["id": "first", "content": "朝", "future": ["color": "青"]]
        let second: J = ["id": "second", "content": "夕"]
        let history: J = ["2026-12-28": original, "2026-12-29": [second, original]]
        let merged = try Payload.merge(local: store.data, remote: ["journalHistory": history])
        XCTAssertEqual(merged["journalHistory"]["2026-12-28"].items, [original])
        try await store.edit { $0 = merged }
        try await store.edit { $0["journalHistory"]["2026-12-28"].items.append(second) }
        let reopened = try await DailyStore.open(uid: "a", profiles: profiles)
        XCTAssertEqual(reopened.data["journalHistory"]["2026-12-28"], [original, second])
        XCTAssertEqual(reopened.data["journalHistory"]["2026-12-29"], [second, original])
        XCTAssertTrue(original.items.isEmpty)
    }

    @MainActor
    func testOpeningLegacyJournalNormalizesInMemoryWithoutWritingOnRead() async throws {
        let root = try directory()
        let profiles = ProfileStore(directory: root)
        let store = try await DailyStore.open(uid: "a", profiles: profiles)
        try await store.editLocal { $0["local"] = true }
        let file = try XCTUnwrap(try files(root).first)
        let original: J = ["id": "first", "content": "本文", "future": 1]
        var document = try JSONDecoder().decode(J.self, from: Data(contentsOf: file))
        document["data"]["journalHistory"]["2026-12-28"] = original
        let bytes = try JSONEncoder().encode(document)
        try bytes.write(to: file)
        let reopened = try await DailyStore.open(uid: "a", profiles: profiles)
        XCTAssertEqual(reopened.data["journalHistory"]["2026-12-28"].items, [original])
        XCTAssertFalse(reopened.hasLocalChanges)
        XCTAssertEqual(try Data(contentsOf: file), bytes)
    }
}
