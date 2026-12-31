import SwiftUI
import XCTest
@testable import DailyRoutine

@MainActor
final class ShellTests: XCTestCase {
    func testUnknownDestinationCannotReplaceHome() async {
        let navigation = AppNavigation()
        navigation.open("unknown")
        XCTAssertEqual(navigation.selection, "home")
    }

    func testTintReadableOnBorderedButtons() async {
        let traits = UITraitCollection(userInterfaceStyle: .light)
        XCTAssertGreaterThanOrEqual(contrast(.accentColor, Color(white: 233 / 255), traits), 4.5)
    }

    private func contrast(_ ink: Color, _ paper: Color, _ traits: UITraitCollection) -> CGFloat {
        func luminance(_ color: Color) -> CGFloat {
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
            XCTAssertTrue(UIColor(color).resolvedColor(with: traits).getRed(&r, green: &g, blue: &b, alpha: &a))
            XCTAssertEqual(a, 1)
            func linear(_ n: CGFloat) -> CGFloat {
                n <= 0.04045 ? n / 12.92 : pow((n + 0.055) / 1.055, 2.4)
            }
            return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
        }
        let a = luminance(ink), b = luminance(paper)
        return (max(a, b) + 0.05) / (min(a, b) + 0.05)
    }
}

extension ShellTests {
    // Web の VALID_PAGES と Android AppPage の下層。個別 Todo は管理画面からも開ける。
    func testWebAndDeviceDestinationsRequireVisibleParentAndConfirmedGrant() async {
        let all = ["home", "journal", "weekly-log", "settings", "calendar", "statistics", "pomodoro",
                   "worktracker", "weight-tracker", "workout-tracker", "weather", "meal", "shopping-list",
                   "budget", "budget-category-management", "budget-allowance-settings", "budget-summary",
                   "preset", "todo-lists", "todo-list-management", "todo-category-management",
                   "sync-management", "test-matrix", "account-admin", "bug-report",
                   "notifications", "location", "train", "exercises", "api-key"]
        var data = Payload.empty
        let routes = AppRoutes(data: data, admin: true, local: false)
        XCTAssertEqual(all.filter { !routes.contains($0) }, [])
        XCTAssertFalse(routes.contains("todo-list-missing"))
        XCTAssertFalse(routes.contains("unknown"))
        data["settings"]["visibleFeatures"]["weather"] = false
        data["settings"]["visibleFeatures"]["budget"] = false
        data["settings"]["visibleFeatures"]["workoutTracker"] = false
        let limited = AppRoutes(data: data, admin: false, local: false)
        for id in ["weather", "location", "exercises", "budget-summary", "budget-allowance-settings",
                   "budget", "budget-category-management", "account-admin", "test-matrix"] {
            XCTAssertFalse(limited.contains(id), id)
        }
        let local = AppRoutes(data: data, admin: true, local: true)
        for id in ["account-admin", "test-matrix", "api-key"] { XCTAssertFalse(local.contains(id)) }
        XCTAssertTrue(local.contains("notifications"))
        XCTAssertTrue(local.contains("shopping-list"))
    }

    func testBackAndRevocationRemoveInaccessibleHistory() async {
        let navigation = AppNavigation()
        navigation.open("settings")
        navigation.open("train")
        navigation.back(to: ["settings"])
        XCTAssertEqual(navigation.selection, "settings")
        navigation.open("test-matrix")
        navigation.reconcile(AppRoutes(data: Payload.empty, admin: false, local: false))
        XCTAssertEqual(navigation.selection, "home")
        navigation.open("weather")
        navigation.open("location")
        navigation.open("weather")
        XCTAssertEqual(navigation.path, ["weather"])
        navigation.select("calendar")
        XCTAssertEqual(navigation.path, ["calendar"])
    }

    func testMidnightAlwaysRefreshesEvenWhenPeriodicUpdatesAreDisabled() async {
        let midnight = Date(timeIntervalSince1970: 1_798_729_200)
        let disabled = DisplayClock(settings: ["backgroundRefreshIntervalMinutes": 0])
        XCTAssertEqual(disabled.next(after: midnight - 17_000), midnight)
        XCTAssertEqual(disabled.next(after: midnight), midnight + 86_400)
        let frequent = DisplayClock(settings: ["backgroundRefreshIntervalMinutes": 5])
        XCTAssertEqual(frequent.next(after: midnight - 10), midnight)
        XCTAssertEqual(frequent.next(after: midnight), midnight + 300)
        XCTAssertEqual(DisplayClock(settings: [:]).next(after: midnight), midnight + 1_800)
    }

    func testTextAndButtonColorsAcrossAppearances() async {
        for appearance in [UIUserInterfaceStyle.light, .dark] {
            for mode in [UIAccessibilityContrast.normal, .high] {
                let traits = UITraitCollection {
                    $0.userInterfaceStyle = appearance
                    $0.accessibilityContrast = mode
                }
                for paper in [DailyTheme.surface, DailyTheme.background] {
                    for ink in [DailyTheme.caption, DailyTheme.destructive, DailyTheme.blue, DailyTheme.teal] {
                        XCTAssertGreaterThanOrEqual(contrast(ink, paper, traits), 4.5)
                    }
                }
                XCTAssertGreaterThanOrEqual(contrast(.accentColor, DailyTheme.surface, traits), 4.5)
            }
        }
    }
}

extension ShellTests {
    func testMidnightRefreshesAgendaAndNotificationInputWithoutEditingAndStopsAtLogout() async throws {
        let temp = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: temp) }
        let store = try await DailyStore.open(uid: "midnight", profiles: ProfileStore(directory: temp))
        let midnight = Date(timeIntervalSince1970: 1_798_729_200)
        var now = midnight - 10
        var days: [String] = []
        var delays: [TimeInterval] = []
        let clock = DisplayClock(settings: ["backgroundRefreshIntervalMinutes": 0])
        await clock.run(store: store, now: { now }) { delay in
            delays.append(delay)
            days.append(NotificationInput(store).day)
            let agenda = try RoutineAgenda(store.data, local: store.local, now: store.now, selection: "", session: store.sessionID)
            XCTAssertEqual(agenda.date, days.last)
            if delays.count == 1 { now = midnight } else { store.invalidate() }
        }
        XCTAssertEqual(delays, [10, 86_400])
        XCTAssertEqual(days, ["2026-12-31", "2027-01-01"])
        XCTAssertEqual(store.revision, 0)
        XCTAssertEqual(store.data, Payload.empty)
    }
}

extension ShellTests {
    func testHiddenTodoRemainsOpenableFromManagementUntilDeleted() async {
        var data = Payload.empty
        data["todoLists"] = [["id": "shop", "title": "買うもの", "items": [], "isHidden": true]]
        let routes = AppRoutes(data: data, admin: false, local: true)
        XCTAssertFalse(routes.menu.contains { $0.id == "todo-list-shop" })
        XCTAssertTrue(routes.contains("todo-list-shop"))
        let navigation = AppNavigation()
        navigation.open("todo-list-management")
        navigation.open("todo-list-shop")
        navigation.reconcile(routes)
        XCTAssertEqual(navigation.selection, "todo-list-shop")
        data["todoLists"] = []
        navigation.reconcile(AppRoutes(data: data, admin: false, local: true))
        XCTAssertEqual(navigation.selection, "home")
    }

    func testInvalidOtherWeekdayIsNotAnEmptyAgendaOrPartialNotificationPlan() async throws {
        var data = Payload.empty
        let day = "2027-01-01"
        let now = try XCTUnwrap(JST.date(day))
        let row: J = ["id": "a", "title": "祝日", "daysOfWeek": [7], "startTime": "08:00", "notificationMinutes": 5]
        data["routines"] = [row]
        XCTAssertEqual(try NotificationSchedule.rules(data, on: day).count, 1)
        XCTAssertNoThrow(try InsightHistory(data, today: day))
        data["routines"] = [row, ["id": "b", "title": "月曜", "daysOfWeek": [1], "startTime": "25:30"]]
        XCTAssertThrowsError(try RoutineAgenda(data, local: [:], now: now, selection: "", session: UUID()))
        XCTAssertThrowsError(try InsightHistory(data, today: day))
        XCTAssertThrowsError(try NotificationSchedule.rules(data, on: day))
    }
}

#if DEBUG && targetEnvironment(simulator)
extension ShellTests {
    func testEachOpenWindowLeavesProtectedPageWhenPermissionIsLost() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let session = SessionController(uiTestDirectory: directory, reset: false, admin: true, anonymous: false)
        await session.start()
        let store = try XCTUnwrap(session.store)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let first = AppNavigation(), second = AppNavigation()
        func show(_ navigation: AppNavigation) -> UIWindow {
            let window = UIWindow(windowScene: scene)
            // UIHostingController は SwiftUI App の SceneStorage を持たないためホームは XCUITest で検証する。
            let view = RoutedPages { routes in
                NavigationStack {
                    if routes.contains(navigation.selection) {
                        if navigation.selection == "account-admin" { AccountAdminView() }
                        if navigation.selection == "test-matrix" { MatrixView() }
                    }
                }
            }
            .environment(store).environment(session).environment(navigation)
            window.rootViewController = UIHostingController(rootView: view)
            window.isHidden = false
            window.layoutIfNeeded()
            return window
        }
        let windows = [show(first), show(second)]
        defer { windows.forEach { $0.isHidden = true } }
        first.open("account-admin")
        second.open("test-matrix")
        try await Task.sleep(for: .milliseconds(500))
        XCTAssertEqual(first.selection, "account-admin")
        XCTAssertEqual(second.selection, "test-matrix")
        store.isAdmin = false
        for _ in 0..<100 {
            if first.path.isEmpty && second.path.isEmpty { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        XCTAssertEqual(first.selection, "home")
        XCTAssertEqual(second.selection, "home")
        XCTAssertFalse(store.canUseCloud)
    }
}
#endif

extension ShellTests {
    func testTodoInputSurvivesDeletionOrCorruptionInAnotherWindowUntilDiscarded() async throws {
        for replacement: J in [[], [["id": "main", "items": "broken"]]] {
            let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
            defer { try? FileManager.default.removeItem(at: directory) }
            let store = try await DailyStore.open(uid: "editor", profiles: ProfileStore(directory: directory))
            try await store.edit { $0["todoLists"] = [["id": "main", "title": "買い物", "items": []]] }
            let navigation = AppNavigation()
            navigation.open("todo-list-main")
            let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
            let window = UIWindow(windowScene: scene)
            defer { window.isHidden = true }
            let root = RoutedPages { routes in
                NavigationStack {
                    if navigation.shows("todo-list-main", in: routes) { TodoView(listID: "main") }
                }
            }
            .environment(store).environment(navigation)
            window.rootViewController = UIHostingController(rootView: root)
            window.isHidden = false
            window.layoutIfNeeded()
            func field(_ view: UIView) -> UITextField? {
                if let field = view as? UITextField { return field }
                return view.subviews.compactMap(field).first
            }
            try await Task.sleep(for: .milliseconds(350))
            let input = try XCTUnwrap(field(window))
            input.becomeFirstResponder()
            input.insertText("牛乳を買う")
            input.resignFirstResponder()
            XCTAssertEqual(input.text, "牛乳を買う")
            try await store.edit { $0["todoLists"] = replacement }
            try await Task.sleep(for: .milliseconds(250))
            let routes = AppRoutes(store: store)
            XCTAssertEqual(navigation.selection, "todo-list-main")
            XCTAssertFalse(routes.menu.contains { $0.id == "todo-list-main" })
            XCTAssertTrue(navigation.shows("todo-list-main", in: routes))
            XCTAssertNil(field(window))
            let snapshot = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: snapshot)
            attachment.name = replacement == [] ? "Todo削除後の入力" : "Todo破損後の入力"
            attachment.lifetime = .keepAlways
            add(attachment)
            navigation.protectTodo("main", editing: false)
            try await Task.sleep(for: .milliseconds(150))
            XCTAssertEqual(navigation.selection, "home")
            XCTAssertFalse(navigation.shows("todo-list-main", in: routes))
            XCTAssertEqual(store.data["todoLists"], replacement)
        }
    }
}

extension ShellTests {
    func testProtectedInputNeverKeepsRevokedAdminHistoryOrReopensDeletedTodo() async {
        let navigation = AppNavigation()
        let routes = AppRoutes(data: Payload.empty, admin: false, local: false)
        navigation.open("account-admin")
        navigation.open("todo-list-editor")
        navigation.protectTodo("editor", editing: true)
        navigation.reconcile(routes)
        XCTAssertEqual(navigation.selection, "home")
        XCTAssertNil(navigation.protectedTodo)
        XCTAssertFalse(navigation.shows("todo-list-editor", in: routes))

        navigation.open("todo-list-old")
        navigation.open("todo-list-editor")
        navigation.protectTodo("editor", editing: true)
        navigation.reconcile(routes)
        XCTAssertTrue(navigation.shows("todo-list-editor", in: routes))
        XCTAssertFalse(navigation.shows("todo-list-old", in: routes))
        navigation.select("journal")
        XCTAssertNil(navigation.protectedTodo)
        navigation.open("todo-list-editor")
        navigation.reconcile(routes)
        XCTAssertEqual(navigation.selection, "home")
    }
}

extension ShellTests {
    func testJournalDraftSurvivesVisibilityChangeOnlyInEditingWindow() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "diary", profiles: ProfileStore(directory: directory))
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let navigation = AppNavigation()
        navigation.open("journal")
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        let view = RoutedPages { routes in
            if store.isCurrent && navigation.shows("journal", in: routes) {
                JournalEditor(initial: JournalDraft(original: nil)) { _ in }
            }
        }
        .environment(store).environment(navigation)
        window.rootViewController = UIHostingController(rootView: view)
        window.isHidden = false
        window.layoutIfNeeded()
        func field(_ view: UIView) -> UITextView? {
            if let input = view as? UITextView, input.isEditable { return input }
            return view.subviews.compactMap(field).first
        }
        for _ in 0..<100 {
            if field(window) != nil { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        let input = try XCTUnwrap(field(window))
        input.becomeFirstResponder()
        input.insertText("書きかけの日記")
        input.resignFirstResponder()
        XCTAssertEqual(input.text, "書きかけの日記")
        let remote = try SyncRecord(data: ["settings": ["visibleFeatures": ["journal": false]]],
                                    lastModified: 1, deviceID: "web")
        try await store.receive(remote, expected: 0, stillCurrent: { store.isCurrent })
        XCTAssertFalse(store.hasLocalChanges)
        let routes = AppRoutes(store: store)
        let other = AppNavigation()
        other.open("journal")
        other.reconcile(routes)
        XCTAssertEqual(other.selection, "home")
        XCTAssertFalse(routes.contains("journal"))
        try await Task.sleep(for: .milliseconds(200))
        XCTAssertEqual(navigation.selection, "journal")
        XCTAssertEqual(field(window)?.text, "書きかけの日記")
        XCTAssertEqual(store.data["journalHistory"], [:])
        navigation.select("settings")
        navigation.reconcile(routes)
        XCTAssertFalse(navigation.shows("journal", in: routes))
        navigation.select("journal")
        navigation.reconcile(routes)
        XCTAssertEqual(navigation.selection, "home")
    }
}

extension ShellTests {
    func testDraftOnHiddenBudgetSubpageLastsUntilDismissal() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "nested", profiles: ProfileStore(directory: directory))
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let navigation = AppNavigation()
        navigation.open("budget")
        navigation.open("budget-category-management")
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        let editing = DraftVisibility()
        let view = RoutedPages { routes in
            if editing.visible && navigation.shows(navigation.selection, in: routes) {
                RecordEditor("カテゴリ", isDirty: true, save: {}) { Text("編集中") }
                    .onAppear { editing.appeared = true }
            }
        }
        .environment(store).environment(navigation)
        window.rootViewController = UIHostingController(rootView: view)
        window.isHidden = false
        window.layoutIfNeeded()
        for _ in 0..<100 {
            if editing.appeared { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        XCTAssertTrue(editing.appeared)
        try await store.edit { $0["settings"]["visibleFeatures"]["budget"] = false }
        let routes = AppRoutes(store: store)
        navigation.reconcile(routes)
        XCTAssertEqual(navigation.selection, "budget-category-management")
        XCTAssertTrue(navigation.shows("budget-category-management", in: routes))
        XCTAssertFalse(navigation.shows("budget", in: routes))
        editing.visible = false
        for _ in 0..<100 {
            if navigation.path.isEmpty { break }
            try await Task.sleep(for: .milliseconds(20))
        }
        XCTAssertEqual(navigation.selection, "home")
    }
}

@MainActor @Observable
private final class DraftVisibility {
    var visible = true
    var appeared = false
}

extension ShellTests {
    func testDraftNeverOverridesAdminRevocationOrSurvivesSelectionChange() async {
        let routes = AppRoutes(data: Payload.empty, admin: false, local: false)
        for page in ["account-admin", "test-matrix"] {
            let navigation = AppNavigation()
            navigation.open(page)
            navigation.protectDraft(UUID(), page: page, editing: true)
            XCTAssertFalse(navigation.shows(page, in: routes))
            navigation.reconcile(routes)
            XCTAssertEqual(navigation.selection, "home")
            navigation.open(page)
            navigation.open("journal")
            navigation.protectDraft(UUID(), page: "journal", editing: true)
            navigation.reconcile(routes)
            XCTAssertEqual(navigation.selection, "home")
            XCTAssertFalse(navigation.protectingDraft)
        }
    }
}
