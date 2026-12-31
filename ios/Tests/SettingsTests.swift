import SwiftUI
import XCTest
@testable import DailyRoutine

final class SettingsTests: XCTestCase {
    func testHostBundlesAllWebMatrixCategoriesAndCases() throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let url = try XCTUnwrap(Bundle.main.url(forResource: "matrix", withExtension: "json"))
        let content = try JSONDocument.decode(Data(contentsOf: url))
        XCTAssertEqual(content["categories"].items.count, 30)
        XCTAssertEqual(content["categories"].items.flatMap { $0["items"].items }.count, 218)
        XCTAssertFalse(content["details"].fields.isEmpty)
    }
}

extension SettingsTests {
    private var all: Set<BackupGroup> { Set(BackupGroup.allCases) }

    func testWebBackupUsesExactlyThe21SharedKeysAndOnlyPresentProgress() throws {
        var data = Payload.empty
        data["dailyProgress"] = ["date": "2025-01-01", "completedRoutineIds": ["r"]]
        data["dailyHistory"] = ["2025-01-01": data["dailyProgress"]]
        data["shoppingItems"] = [["id": "a", "name": "卵", "note": "", "kind": "once",
                                  "schedule": .null, "done": false, "offers": [], "purchases": [], "updatedAt": 1]]
        data["private"] = "秘密"
        let exported = try Backup.export(data, groups: all)
        XCTAssertEqual(exported["version"], "3.0")
        XCTAssertNotNil(exported["exportDate"].string)
        XCTAssertEqual(Set(exported.fields.keys), [
            "version", "exportDate", "routines", "progress", "history", "settings", "journalHistory",
            "weeklyLogHistory", "weightHistory", "workoutRecordHistory", "workoutExercises", "mealHistory",
            "pomodoroHistory", "workSessionHistory", "workTemplates", "todoLists", "todoCategories",
            "shoppingItems", "budgetData", "budgetCategories", "budgetIncomeItems", "budgetExpenseItems", "presets"
        ])
        XCTAssertNil(try Backup.export(Payload.empty, groups: all).fields["progress"])
        var restored = Payload.empty
        let prepared = try Backup.prepare(exported, groups: all)
        try prepared.apply(to: &restored)
        try prepared.apply(to: &restored)
        data.fields["private"] = nil
        XCTAssertEqual(restored, data)
        XCTAssertThrowsError(try Backup.export(data, groups: []))
    }

    func testOldAndPartialBackupsPreserveMissingUnselectedAndNestedFields() throws {
        let file: J = ["version": "2.0", "settings": ["theme": "auto", "visibleFeatures": ["meal": false]],
                       "progress": .null, "todoLists": false, "presets": []]
        var data = Payload.empty
        data["settings"]["visibleFeatures"]["future"] = true
        data["dailyProgress"] = ["date": "2025-01-01", "completedRoutineIds": ["a"]]
        data["presets"] = [["name": "旧"]]
        data["workTemplates"] = [["id": "stay"]]
        var expected = data
        expected["settings"]["theme"] = "auto"
        expected["settings"]["visibleFeatures"]["meal"] = false
        expected["presets"] = []
        try Backup.prepare(file, groups: [.settings, .presets, .progress, .records]).apply(to: &data)
        XCTAssertEqual(data, expected)
        XCTAssertThrowsError(try Backup.prepare(file, groups: [.shoppingList]))
        let legacy: J = ["dailyProgress": ["date": "2025-01-02", "completedRoutineIds": []],
                         "dailyHistory": ["2025-01-01": expected["dailyProgress"]]]
        try Backup.prepare(legacy, groups: [.progress, .history]).apply(to: &data)
        XCTAssertEqual(data["dailyProgress"], legacy["dailyProgress"])
        XCTAssertEqual(data["dailyHistory"], legacy["dailyHistory"])
    }

    func testInvalidSelectedDataNeverReplacesEarlierGroups() {
        let routine: J = ["id": "r", "title": "朝", "startTime": "07:00", "daysOfWeek": [1]]
        let broken: [J] = [
            ["routines": [["id": "r"]]], ["routines": [routine, routine]],
            ["progress": ["date": "2025-02-30", "completedRoutineIds": []]],
            ["history": ["2025-01-01": []]], ["shoppingItems": .null], ["shoppingItems": [["id": "a"]]],
            ["todoLists": [["id": "a"]]], ["todoCategories": [["name": "項目"]]],
            ["budgetData": ["expenses": ["2026-09": [["id": "b", "amount": -1]]]]],
            ["presets": [["name": "週末", "routineTemplates": false]]],
            ["settings": ["menuOrder": [1]]], ["settings": ["pomodoroBreakMinutes": 31]],
            ["settings": ["visibleFeatures": ["meal": "yes"]]],
            ["progress": ["date": "2025-01-01", "completedRoutineIds": []], "dailyProgress": false]
        ]
        for var file in broken {
            file["settings"]["theme"] = "dark"
            var data = Payload.empty
            XCTAssertThrowsError(try Backup.prepare(file, groups: all).apply(to: &data), "\(file)")
            XCTAssertEqual(data, Payload.empty)
        }
    }

    func testLegacyDatesMoveOnceInSelectedFieldsOnlyWithoutOverwritingNextDay() throws {
        let first: J = ["weight": 61, "date": "2025-12-30", "createdAt": "2025-12-30T17:00:00Z"]
        let second: J = ["weight": 62, "date": "2025-12-31", "createdAt": "2025-12-31T17:00:00Z"]
        let meal: J = ["id": "a", "date": "2025-12-31", "createdAt": "2025-12-31T18:00:00Z", "extra": 7]
        var file: J = [
            "weightHistory": ["2025-12-30": first, "2025-12-31": second],
            "mealHistory": ["2025-12-31": [meal], "2026-01-01": [["id": "b"]]],
            "journalHistory": ["2025-12-31": ["text": "年末", "extra": true]],
            "presets": []
        ]
        var data = Payload.empty
        data["weightHistory"] = file["weightHistory"]
        try Backup.prepare(file, groups: [.presets]).apply(to: &data)
        XCTAssertEqual(data["weightHistory"], file["weightHistory"])
        try Backup.prepare(file, groups: [.records]).apply(to: &data)
        XCTAssertEqual(data["weightHistory"]["2026-01-01"]["weight"], 62)
        XCTAssertEqual(data["weightHistory"]["2025-12-31"]["weight"], 61)
        XCTAssertEqual(data["mealHistory"]["2026-01-01"].items.map { $0["id"] }, ["b", "a"])
        XCTAssertEqual(data["mealHistory"]["2026-01-01"].items.last?["extra"], 7)
        XCTAssertEqual(data["journalHistory"]["2025-12-31"].items.first?["extra"], true)
        let moved = data
        try Backup.prepare(Backup.export(data, groups: [.records]), groups: all).apply(to: &data)
        XCTAssertEqual(data, moved)
        file["weightHistory"]["2026-01-01"] = ["weight": 60]
        try Backup.prepare(file, groups: [.records]).apply(to: &data)
        XCTAssertEqual(data["weightHistory"], file["weightHistory"])
    }

    func testMenuPermissionOverridesVisibilityAndOrderPreservesHiddenSlots() throws {
        var data = Payload.empty
        data["todoLists"] = [["id": "a", "title": "本", "items": []],
                             ["id": "b", "title": "旅行", "items": [], "isHidden": true]]
        data["settings"]["visibleFeatures"]["journal"] = false
        data["settings"]["menuOrder"] = ["meal", "journal", "future", "budget", "meal", "todo-lists", "weather"]
        let guest = menuEntries(data: data, isAdmin: false).map(\.id)
        XCTAssertEqual(guest.prefix(5), ["home", "meal", "budget", "todo-list-a", "weather"])
        XCTAssertEqual(guest.last, "settings")
        XCTAssertTrue(Set(guest).isDisjoint(with: ["journal", "todo-list-b", "test-matrix", "account-admin"]))
        let all = menuEntries(data: data, isAdmin: true, includeHidden: true).map(\.id)
        XCTAssertTrue(Set(["journal", "todo-list-b", "test-matrix"]).isSubset(of: all))
        XCTAssertEqual(all.suffix(2), ["settings", "account-admin"])
        let before = Array(guest.dropFirst().dropLast())
        var after = before
        after.swapAt(0, 1)
        try MenuEntry.reorder(&data, isAdmin: false, expected: before, next: after)
        XCTAssertEqual(data["settings"]["menuOrder"].items.prefix(4), ["budget", "journal", "future", "meal"])
        XCTAssertThrowsError(try MenuEntry.reorder(&data, isAdmin: false, expected: before, next: after))
        data["settings"]["visibleFeatures"]["todoLists"] = false
        let hidden = menuEntries(data: data, isAdmin: false).map(\.id)
        XCTAssertFalse(hidden.contains("todo-list-a"))
        XCTAssertTrue(hidden.contains("todo-list-management"))
    }

    func testTimeSettingsValidateAllBoundariesAndRejectConflictingEdits() throws {
        let ranges = [(1, 1440), (0, 120), (1, 90), (1, 30), (0, 60)]
        XCTAssertEqual(TimeSetting.allCases.count, ranges.count)
        for (setting, range) in zip(TimeSetting.allCases, ranges) {
            XCTAssertEqual(setting.parse(String(range.0)), range.0)
            XCTAssertEqual(setting.parse(String(range.1)), range.1)
            for bad in ["", "1.5", String(range.0-1), String(range.1+1)] { XCTAssertNil(setting.parse(bad)) }
        }
        let old = Payload.empty["settings"]
        var settings = old
        settings["defaultDurationMinutes"] = 12
        try TimeSetting.apply([.focus: "45"], original: old, to: &settings)
        XCTAssertEqual(settings["defaultDurationMinutes"], 12)
        XCTAssertEqual(settings["pomodoroFocusMinutes"], 45)
        XCTAssertThrowsError(try TimeSetting.apply([.focus: "40"], original: old, to: &settings))
        XCTAssertEqual(settings["pomodoroFocusMinutes"], 45)
    }

    func testVersionUsesPositiveIntegerBuildAndRefusesUnpublishedOrInvalidResponses() {
        let info: J = ["version": "1.0", "build": 10]
        XCTAssertEqual(VersionCheck.compare(info, installed: 9), .update("1.0", 10))
        XCTAssertEqual(VersionCheck.compare(info, installed: 10), .current)
        XCTAssertEqual(VersionCheck.compare(info, installed: 11), .ahead)
        let invalidNumbers: [J] = ["10", 1.5, -1, 0, .int(Int.max), .null, true]
        for number in invalidNumbers {
            XCTAssertEqual(VersionCheck.compare(["build": number, "version": "1.0"], installed: 1), .unavailable)
        }
        for bad: J in [[:], ["build": 2], ["build": 2, "version": "hello"]] {
            XCTAssertEqual(VersionCheck.compare(bad, installed: 9), .unavailable)
        }
        XCTAssertEqual(VersionCheck.response(Data(#"{"version":"1.0","build":10}"#.utf8), status: 404, installed: 9),
                       .unavailable)
    }

    func testMatrixDetailAggregationFilteringAndLocalResults() throws {
        let matrix = try TestMatrix.load()
        XCTAssertEqual(matrix.categories.count, 30)
        XCTAssertEqual(matrix.categories.flatMap(\.items).flatMap(\.details).count, 547)
        let first = try XCTUnwrap(matrix.categories.first?.items.first)
        XCTAssertEqual(first.id, "1-1")
        XCTAssertEqual(first.details.first?.expected, "ログイン成功、ホーム画面に遷移")
        XCTAssertTrue(first.matches("存在しないメール", filter: nil, results: [:]))
        var local: J = ["other": true]
        let row = try XCTUnwrap(first.details.first)
        for status in [MatrixStatus.ok, .ng, .na, .unchecked] {
            try row.cycle(.pc, local: &local)
            XCTAssertEqual(row.status(.pc, results: local["testMatrix"]), status)
        }
        for detail in first.details { try detail.cycle(.pc, local: &local) }
        XCTAssertEqual(first.status(.pc, results: local["testMatrix"]), .ok)
        try row.cycle(.pc, local: &local)
        try row.note("確認中", replacing: "", local: &local)
        XCTAssertThrowsError(try row.note("古い編集", replacing: "", local: &local))
        XCTAssertTrue(first.matches("確認中", filter: .ng, results: local["testMatrix"]))
        let stats = MatrixStats([first], results: local["testMatrix"])
        XCTAssertEqual(stats.ng, 1)
        XCTAssertEqual(stats.unchecked, 1)
        XCTAssertEqual(stats.progress, 0)
        try row.cycle(.pc, local: &local)
        XCTAssertEqual(first.status(.pc, results: local["testMatrix"]), .unchecked)
        TestMatrix.reset(&local)
        XCTAssertEqual(local, ["other": true])
    }
}

extension SettingsTests {
    func testFutureProgressRejectsWholeBackupBeforeConfirmationButTodayAndYesterdayRestore() throws {
        let now = Date()
        let today = JST.day(now)
        let yesterday = JST.day(try XCTUnwrap(JST.calendar.date(byAdding: .day, value: -1, to: now)))
        let tomorrow = JST.day(try XCTUnwrap(JST.calendar.date(byAdding: .day, value: 1, to: now)))
        var data = Payload.empty
        for day in [yesterday, today] {
            let progress: J = ["date": .string(day), "completedRoutineIds": ["done"]]
            try Backup.prepare(["progress": progress], groups: [.progress]).apply(to: &data)
            XCTAssertEqual(data["dailyProgress"], progress)
            XCTAssertEqual(data["dailyHistory"][day]["completedRoutineIds"], ["done"])
        }

        let before = data
        let future: J = ["date": .string(tomorrow), "completedRoutineIds": []]
        let file: J = ["progress": future, "history": [:], "settings": ["theme": "dark"]]
        XCTAssertThrowsError(try Backup.prepare(["dailyProgress": future], groups: [.progress]))
        XCTAssertThrowsError(try Backup.prepare(file, groups: all).apply(to: &data))
        XCTAssertEqual(data, before)

        try Backup.prepare(file, groups: [.settings]).apply(to: &data)
        XCTAssertEqual(data["settings"]["theme"], "dark")
        XCTAssertEqual(data["dailyProgress"], before["dailyProgress"])
        XCTAssertEqual(data["dailyHistory"], before["dailyHistory"])
    }

    func testProgressAloneRecordsHistoryPreservingOtherDaysAndOldSnapshot() throws {
        let snapshot: J = ["id": "r", "title": "当時の題名", "future": true]
        let entry: J = ["date": "2025-02-03", "completedRoutineIds": [], "routineSnapshots": [snapshot]]
        let earlier: J = ["date": "2025-02-02", "completedRoutineIds": ["a"]]
        var data = Payload.empty
        data["dailyHistory"] = ["2025-02-02": earlier, "2025-02-03": entry]
        data["routines"] = [["id": "r", "title": "今の題名", "startTime": "07:00", "daysOfWeek": [1]],
                             ["id": "s", "title": "朝食", "startTime": "08:00", "daysOfWeek": [1]]]
        let file: J = ["progress": ["date": "2025-02-03", "completedRoutineIds": ["r"]], "history": [:]]
        let plan = try Backup.prepare(file, groups: [.progress])
        try plan.apply(to: &data)
        try plan.apply(to: &data)
        let result = data["dailyHistory"]["2025-02-03"]
        XCTAssertEqual(data["dailyHistory"]["2025-02-02"], earlier)
        XCTAssertEqual(result["completedRoutineIds"], ["r"])
        XCTAssertEqual(result["routineSnapshots"].items.first, snapshot)
        XCTAssertEqual(result["routineSnapshots"].items.map { $0["id"] }, ["r", "s"])
        try Backup.prepare(file, groups: [.progress, .history]).apply(to: &data)
        XCTAssertEqual(data["dailyHistory"], [:])
    }

    func testInvalidWorkAndPomodoroRecordsAndSnapshotsAbortTheBackupBeforeConfirmation() {
        let invalid: [J] = [
            ["workSessionHistory": ["2026-01-12": [["id": "bad"]]]],
            ["workTemplates": [["id": "w", "name": "仕事", "lastUsedAt": 123]]],
            ["pomodoroHistory": ["2026-01-12": ["completedPomodoros": -1]]],
            ["history": ["2026-01-12": ["date": "2026-01-12", "completedRoutineIds": [],
                                         "routineSnapshots": [["id": "same"], ["id": "same"]]]]]
        ]
        for part in invalid {
            XCTAssertThrowsError(try Backup.prepare(part, groups: all), "\(part)")
        }
    }

    @MainActor
    func testMatrixAccessIsRecheckedAtSaveAndResultsArePrivateToTheUser() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let profiles = ProfileStore(directory: directory)
        let user = try await DailyStore.open(uid: "owner", profiles: profiles)
        let row = try XCTUnwrap(TestMatrix.load().categories.first?.items.first?.details.first)
        XCTAssertFalse(menuEntries(for: user, includeHidden: true).contains { $0.id == "test-matrix" })
        user.isAdmin = true
        XCTAssertTrue(menuEntries(for: user).contains { $0.id == "test-matrix" })
        try await user.editMatrix { local in try row.cycle(.sp, local: &local) }
        XCTAssertEqual(user.revision, 0)
        user.isAdmin = false
        do {
            try await user.editMatrix { local in TestMatrix.reset(&local) }
            XCTFail("権限を失った後に判定を削除した")
        } catch ProfileError.inactive {}
        let other = try await DailyStore.open(uid: "second", profiles: profiles)
        XCTAssertEqual(other.local["testMatrix"], .null)
        user.invalidate()
        let reopened = try await DailyStore.open(uid: "owner", profiles: profiles)
        XCTAssertEqual(row.status(.sp, results: reopened.local["testMatrix"]), .ok)
        XCTAssertNil(try Backup.export(reopened.data, groups: all).fields["testMatrix"])
    }

    @MainActor
    func testOpeningScreensDoesNotWriteSettingsOrResults() async throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let profiles = ProfileStore(directory: directory)
        let session = SessionController(localDirectory: directory)
        let store = try await DailyStore.open(uid: "local", profiles: profiles, access: .localOnly)
        let admin = try await DailyStore.open(uid: "admin", profiles: profiles)
        admin.isAdmin = true
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        func show<V: View>(_ view: V, name: String, for user: DailyStore, narrow: Bool = false) async throws {
            let screen = view.environment(user).environment(session).environment(AppNavigation())
                .environment(SyncController(store: user))
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.dynamicTypeSize, narrow ? .accessibility1 : .large)
                .preferredColorScheme(narrow ? .dark : .light)
                .frame(width: narrow ? 320 : nil, height: narrow ? 720 : nil)
            window.rootViewController = UIHostingController(rootView: screen)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(250))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = "settings-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTAssertEqual(user.revision, 0)
            XCTAssertEqual(user.data, Payload.empty)
            XCTAssertEqual(user.local, [:])
        }
        try await show(NavigationStack { SettingsView() }, name: "local", for: store)
        try await show(NavigationStack { BackupView() }, name: "backup", for: store, narrow: true)
        try await show(MenuOrderEditor(entries: menuEntries(for: store), admin: false), name: "order", for: store)
        try await show(NavigationStack { MatrixView() }, name: "matrix", for: admin)
        let item = try XCTUnwrap(TestMatrix.load().categories.first?.items.first)
        try await show(MatrixDetailView(item: item, query: ""), name: "details", for: admin, narrow: true)
    }
}

extension SettingsTests {
    func testVersionFetchUsesAnonymousNoCacheRequestAndHandlesHTTPFailures() async {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [SettingsVersionProtocol.self]
        let success = await VersionCheck.check(installed: 1, configuration: configuration)
        XCTAssertEqual(success, .update("2.1", 12))
        let invalid = VersionCheck.response(Data(repeating: 32, count: 4097), status: 200, installed: 1)
        XCTAssertEqual(invalid, .unavailable)
        let duplicate = Data(#"{"version":"1.0","build":1,"build":2}"#.utf8)
        XCTAssertEqual(VersionCheck.response(duplicate, status: 200, installed: 1), .unavailable)
        let offline = await VersionCheck.check(installed: 1)
        XCTAssertEqual(offline, .unavailable)
    }
}

private final class SettingsVersionProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let url = request.url, url.absoluteString == "https://daily-routine-murex.vercel.app/ios-version.json",
              let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                             headerFields: ["Content-Type": "application/json"]) else {
            XCTFail("送信先が正しくありません")
            client?.urlProtocol(self, didFailWithError: URLError(.badURL))
            return
        }
        XCTAssertEqual(request.httpMethod, "GET")
        XCTAssertNil(request.value(forHTTPHeaderField: "Cookie"))
        XCTAssertNil(request.value(forHTTPHeaderField: "Authorization"))
        XCTAssertEqual(request.value(forHTTPHeaderField: "Cache-Control"), "no-cache")
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(#"{"version":"2.1","build":12}"#.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}

extension SettingsTests {
    func testMonthlyBudgetFileCannotEraseOtherMonthsCategoriesOrPurchaseLinks() throws {
        var data = Payload.empty
        data["budgetCategories"] = [["id": "food", "name": "食費"], ["id": "other", "name": "雑費"]]
        let purchase: J = ["id": "p", "date": "2026-11-01", "amount": 200, "name": "牛乳",
                           "store": "市場", "product": "", "kind": "once", "before": .null, "after": .null,
                           "budget": "posted"]
        data["shoppingItems"] = [["id": "milk", "name": "牛乳", "note": "", "kind": "once",
                                  "schedule": .null, "done": true, "offers": [], "purchases": [purchase], "updatedAt": 1]]
        data["budgetData"]["expenses"] = [
            "2026-11": [["id": "n", "date": "2026-11-01", "amount": 200, "origin": "shopping",
                         "createdAt": "2026-11-01T00:00:00Z",
                         "categoryId": "food", "purchaseLinks": [["purchaseId": "p", "date": "2026-11-01", "amount": 200]]]],
            "2026-12": [["id": "d", "date": "2026-12-01", "amount": 500, "categoryId": "other",
                         "createdAt": "2026-12-01T00:00:00Z"]]
        ]
        let before = data
        let file = try BudgetFiles.exportMonth(data, month: "2026-12")
        XCTAssertEqual(file["budgetCategories"].items.map { $0["id"] }, ["other"])
        XCTAssertThrowsError(try Backup.prepare(file, groups: all).apply(to: &data)) { error in
            XCTAssertTrue(error.localizedDescription.contains("月別"))
        }
        XCTAssertEqual(data["budgetData"], before["budgetData"])
        XCTAssertEqual(data["budgetCategories"], before["budgetCategories"])
        XCTAssertEqual(data["shoppingItems"], before["shoppingItems"])
        let backup = try Backup.export(before, groups: [.budget, .shoppingList])
        var restored = Payload.empty
        try Backup.prepare(backup, groups: all).apply(to: &restored)
        XCTAssertEqual(restored, before)
    }

    func testBudgetWarningOnlyNamesSelectedReplacementsIncludingEmptyData() throws {
        let ledger: J = ["expenses": [:]]
        let expenses = try Backup.prepare(["budgetData": ledger], groups: all)
        XCTAssertTrue(expenses.summary.contains("全月の支出"))
        XCTAssertTrue(expenses.summary.contains("削除"))
        XCTAssertFalse(expenses.summary.contains("全カテゴリ"))
        let categories = try Backup.prepare(["budgetCategories": []], groups: all)
        XCTAssertTrue(categories.summary.contains("全カテゴリ"))
        XCTAssertTrue(categories.summary.contains("削除"))
        XCTAssertFalse(categories.summary.contains("全月"))
        let legacy: J = ["version": "2.0", "budgetData": ["expenses": ["2026-11": []]],
                         "budgetCategories": [], "settings": ["theme": "dark"]]
        let plan = try Backup.prepare(legacy, groups: all)
        XCTAssertTrue(plan.summary.contains("全月の支出"))
        XCTAssertTrue(plan.summary.contains("全カテゴリ"))
        var data = Payload.empty
        try plan.apply(to: &data)
        XCTAssertEqual(data["budgetData"], legacy["budgetData"])
        let skipped = try Backup.prepare(legacy, groups: [.settings])
        XCTAssertFalse(skipped.summary.contains("全月"))
        XCTAssertFalse(skipped.summary.contains("全カテゴリ"))
    }

    func testRejectsAmbiguousDailyEntriesBeforeConfirmationButAcceptsLegacyDiaryAndOtherDays() throws {
        let first: J = ["id": "same", "title": "朝"]
        let second: J = ["id": "same", "title": "夕"]
        for key in ["journalHistory", "mealHistory", "workoutRecordHistory"] {
            let file: J = [key: ["2025-03-01": [first, second]], "settings": ["theme": "dark"]]
            XCTAssertThrowsError(try Backup.prepare(file, groups: all), key)
            XCTAssertNoThrow(try Backup.prepare(file, groups: [.settings]))
            XCTAssertNoThrow(try Backup.prepare([key: ["2025-03-01": [first], "2025-03-02": [second]]], groups: all))
        }
        let old: J = ["journalHistory": ["2025-03-01": ["title": "古い日記"]]]
        var data = Payload.empty
        try Backup.prepare(old, groups: [.records]).apply(to: &data)
        let entry = try XCTUnwrap(DailyRecords.entries(.journal, in: data).first)
        try DailyRecords.delete(entry, in: &data)
        XCTAssertEqual(data["journalHistory"], [:])
    }

    func testBackupChecksSnapshotTitleIdentifierAndOptionalTimeJustLikeStatistics() throws {
        func file(_ row: J) -> J {
            ["history": ["2025-03-01": ["date": "2025-03-01", "completedRoutineIds": [], "routineSnapshots": [row]]]]
        }
        for row: J in [["id": "a"], ["id": " ", "title": "朝"], ["id": "a", "title": "朝", "startTime": "25:99"]] {
            XCTAssertThrowsError(try Backup.prepare(file(row), groups: [.history]))
        }
        var data = Payload.empty
        try Backup.prepare(file(["id": "a", "title": "朝"]), groups: [.history]).apply(to: &data)
        let history = try InsightHistory(data, today: "2025-03-02")
        XCTAssertEqual(try history.plans(on: "2025-03-01").map(\.id), ["a"])
    }
}

extension SettingsTests {
    func testPurchaseAndProgressShareOneBackupDateAtNewYearInJapan() throws {
        let midnight = try XCTUnwrap(JST.date("2027-01-01"))
        let purchase: J = ["id": "p", "date": "2027-01-01", "amount": 200, "name": "牛乳",
                           "store": "市場", "product": "", "kind": "once", "before": .null, "after": .null]
        let file: J = [
            "progress": ["date": "2027-01-01", "completedRoutineIds": []],
            "shoppingItems": [["id": "milk", "name": "牛乳", "note": "", "kind": "once",
                               "schedule": .null, "done": true, "offers": [], "purchases": [purchase], "updatedAt": 1]]
        ]
        for groups: Set<BackupGroup> in [[.progress], [.shoppingList], [.progress, .shoppingList]] {
            XCTAssertThrowsError(try Backup.prepare(file, groups: groups, now: midnight - 1))
            XCTAssertNoThrow(try Backup.prepare(file, groups: groups, now: midnight))
        }
    }
}

extension SettingsTests {
    func testInvalidWorkoutsCannotReplaceAnySelectedGroup() throws {
        let strength: J = ["id": "a", "label": "strength", "weightKg": 40.5, "reps": 10, "exerciseName": "スクワット"]
        let run: J = ["id": "b", "label": "running", "caloriesBurned": 210, "exerciseName": "ラン"]
        func file(_ entries: [J]) -> J {
            ["workoutRecordHistory": ["2026-12-20": .array(entries)], "settings": ["theme": "dark"]]
        }
        XCTAssertNoThrow(try Backup.prepare(file([strength, run]), groups: all))
        for (original, key, value): (J, String, J) in [
            (strength, "label", "invalid"), (strength, "label", 1), (strength, "sets", 0),
            (strength, "weightKg", -2), (strength, "reps", "x"), (run, "caloriesBurned", 0)
        ] {
            var invalid = original
            invalid[key] = value
            XCTAssertThrowsError(try Backup.prepare(file([invalid]), groups: all))
            XCTAssertNoThrow(try Backup.prepare(file([invalid]), groups: [.settings]))
        }
    }
}

extension SettingsTests {
    func testFullWidthPomodoroMinutesMatchTheTimerEditor() throws {
        let original = Payload.empty["settings"]
        var settings = original
        try TimeSetting.apply([.focus: " ２５ ", .rest: "０５"], original: original, to: &settings)
        XCTAssertEqual(settings[TimeSetting.focus.id], 25)
        XCTAssertEqual(settings[TimeSetting.rest.id], 5)
        XCTAssertNil(TimeSetting.focus.parse("９１"))
        XCTAssertNil(TimeSetting.rest.parse("３１"))
        XCTAssertNil(TimeSetting.focus.parse("+25"))
        XCTAssertNil(TimeSetting.focus.parse("2 5"))
    }
}

extension SettingsTests {
    func testMealRestoreValidatesSuppliedFieldsBeforeReplacingAnyGroup() throws {
        func file(_ row: J) -> J {
            ["mealHistory": ["2026-01-01": [row]], "settings": ["theme": "dark"]]
        }
        let meal: J = ["id": "a", "mealType": "lunch", "time": "12:30", "calories": 0]
        var data = Payload.empty
        data["mealHistory"] = ["2026-01-01": [["id": "old"]]]
        let before = data
        for (key, value): (String, J) in [
            ("mealType", "invalid"), ("mealType", 1), ("time", "25:00"),
            ("time", false), ("calories", -100), ("calories", "200")
        ] {
            var invalid = meal
            invalid[key] = value
            XCTAssertThrowsError(try Backup.prepare(file(invalid), groups: all).apply(to: &data))
            XCTAssertEqual(data, before)
            XCTAssertNoThrow(try Backup.prepare(file(invalid), groups: [.settings]))
        }
        for row: J in [meal, ["id": "old"], ["id": "web", "time": "", "calories": 12.5]] {
            try Backup.prepare(file(row), groups: all).apply(to: &data)
            XCTAssertEqual(data["mealHistory"]["2026-01-01"], [row])
        }
    }
}

extension SettingsTests {
    func testExerciseRestoreRejectsInvalidOverridesAndKeepsDeletedDefaults() throws {
        var row = try XCTUnwrap(WorkoutExercises.defaults.first)
        func file(_ item: J) -> J {
            ["workoutExercises": [item], "settings": ["theme": "dark"]]
        }
        var data = Payload.empty
        let before = data
        for (key, value): (String, J?) in [
            ("label", "other"), ("label", nil), ("name", " 　"), ("name", "")
        ] {
            var invalid = row
            invalid.fields[key] = value
            XCTAssertThrowsError(try Backup.prepare(file(invalid), groups: all).apply(to: &data))
            XCTAssertEqual(data, before)
        }
        row["deleted"] = true
        try Backup.prepare(file(row), groups: all).apply(to: &data)
        XCTAssertEqual(data["workoutExercises"], [row])
        XCTAssertFalse(WorkoutExercises.merged([row]).contains { $0["id"] == row["id"] })
    }
}
