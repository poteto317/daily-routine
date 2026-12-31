import XCTest

#if targetEnvironment(simulator)
@MainActor
final class DailyRoutineUITests: XCTestCase {
    private func launch(reset: Bool = true, extra: [String] = []) -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-UITestSession", "-AppleLanguages", "(ja)", "-AppleLocale", "ja_JP"] + extra
        if reset { app.launchArguments.append("-UITestReset") }
        app.launch()
        XCTAssertTrue(app.navigationBars["ルーティン"].waitForExistence(timeout: 12))
        return app
    }

    private func tap(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.exists || element.waitForExistence(timeout: 5), "\(element)", file: file, line: line)
        element.tap()
    }

    private func open(_ id: String, in app: XCUIApplication) {
        let button = app.buttons["shell.menu"]
        if button.exists { button.tap() }
        let row = app.buttons["menu." + id]
        let list = app.collectionViews["shell.list"]
        if !row.exists && (list.exists || list.waitForExistence(timeout: 2)) {
            for _ in 0..<4 {
                if row.exists { break }
                list.swipeUp()
            }
            for _ in 0..<4 {
                if row.exists { break }
                list.swipeDown()
            }
        }
        tap(row)
    }

    private func input(_ id: String, _ text: String, in app: XCUIApplication) {
        let input = app.descendants(matching: .any)[id].firstMatch
        tap(input)
        input.typeText(text)
    }

    private func capture(_ name: String) {
        // 判定は各テストで完了済み。証跡には画面遷移中のフレームを残さない。
        Thread.sleep(forTimeInterval: 0.5)
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    func testHomeIsFirstScreen() {
        let app = launch()
        XCTAssertTrue(app.navigationBars["ルーティン"].exists)
        capture("home")
        open("settings", in: app)
        XCTAssertTrue(app.buttons["バックアップ"].waitForExistence(timeout: 6))
        #if !DEBUG
        // Local は永続データを使用するため、専用シミュレータでも初期化や書き込みをしない。
        XCTAssertTrue(app.staticTexts["端末版"].firstMatch.exists)
        #endif
    }

    #if DEBUG
    func testFailedSyncReconnectsAndLoadsHistory() {
        let app = launch(extra: ["-UITestRecovery"])
        open("sync-management", in: app)
        let failure = app.descendants(matching: .any)["sync.failure"].firstMatch
        XCTAssertTrue(failure.waitForExistence(timeout: 6))
        XCTAssertTrue(failure.label.contains("時間切れ"), failure.label)
        tap(app.buttons["再接続して確認"])
        XCTAssertTrue(app.staticTexts["同期履歴はありません"].waitForExistence(timeout: 6))
        XCTAssertFalse(failure.exists)
        XCTAssertTrue(app.buttons["sync.smart"].isEnabled)
    }

    func testNotificationDenialRefreshAndRetryAfterFailedReservation() {
        let app = launch(extra: ["-UITestRecovery"])
        open("settings", in: app)
        tap(app.buttons["settings.notifications"])
        tap(app.buttons["通知を許可"])
        let denied = app.staticTexts["「端末の通知設定」で通知を許可してから戻ってください。"]
        XCTAssertTrue(denied.waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["notifications.test"].isEnabled)
        tap(app.buttons["予約を更新"])
        tap(app.buttons["notifications.test"])
        let error = app.descendants(matching: .any)["notifications.issue"].firstMatch
        XCTAssertTrue(error.waitForExistence(timeout: 4))
        XCTAssertTrue(error.label.contains("予約できません"), error.label)
        tap(app.buttons["notifications.test"])
        XCTAssertTrue(app.descendants(matching: .any)["notifications.result"].firstMatch.waitForExistence(timeout: 5))
        XCTAssertFalse(error.exists)
    }

    func testZeroMinuteRefreshCrossesMidnightInOpenHome() {
        let app = launch(extra: ["-UITestMidnight"])
        let old = app.buttons["routine.toggle.eve"]
        let fresh = app.buttons["routine.toggle.holiday"]
        XCTAssertTrue(old.waitForExistence(timeout: 4))
        XCTAssertEqual(old.value as? String, "完了")
        XCTAssertFalse(fresh.exists)
        let progress = app.descendants(matching: .any)["今日の進捗"].firstMatch
        XCTAssertTrue((progress.value as? String)?.contains("1件中1件") == true)
        XCTAssertTrue(fresh.waitForExistence(timeout: 20))
        XCTAssertFalse(old.exists)
        XCTAssertTrue((progress.value as? String)?.contains("1件中0件") == true)
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS '1月1日'")).firstMatch.exists)
        capture("midnight")
    }

    func testUnauthenticatedSimulatorDoesNotOpenRecords() {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.staticTexts["ログインできません"].waitForExistence(timeout: 8))
        XCTAssertFalse(app.navigationBars["ルーティン"].exists)
    }

    func testRoutinePersistsAndChangedSwipeActionEditsIt() {
        var app = launch()
        tap(app.buttons["routine.add"])
        input("routine.title", "Morning", in: app)
        tap(app.buttons["保存"])
        let name = NSPredicate(format: "label CONTAINS 'Morning'")
        XCTAssertTrue(app.buttons.matching(name).firstMatch.waitForExistence(timeout: 6))
        open("settings", in: app)
        tap(app.buttons["settings.theme"])
        tap(app.buttons["ダーク"])
        tap(app.buttons["settings.swipe"])
        tap(app.buttons["編集"])
        capture("settings-dark")
        app.terminate()
        app = launch(reset: false)
        let row = app.buttons.matching(name).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 5))
        row.swipeLeft()
        tap(app.buttons["編集"])
        input("routine.title", "Walk", in: app)
        tap(app.buttons["保存"])
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS 'Walk'")).firstMatch.waitForExistence(timeout: 5))
    }

    func testPurchaseSurvivesRestartAndCountsOnceInBudget() {
        var app = launch()
        open("shopping-list", in: app)
        tap(app.buttons["shopping.add"])
        input("shopping.name", "Coffee", in: app)
        tap(app.buttons["保存"])
        tap(app.buttons["shopping.buy"])
        input("shopping.purchase.amount", "480", in: app)
        tap(app.buttons["保存"])
        XCTAssertTrue(app.buttons["shopping.tab.history"].waitForExistence(timeout: 5))
        tap(app.buttons["shopping.tab.history"])
        tap(app.buttons["shopping.detail"])
        tap(app.buttons["shopping.correct"])
        let amount = app.descendants(matching: .any)["shopping.purchase.amount"].firstMatch
        tap(amount)
        amount.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 3) + "510")
        tap(app.buttons["保存"])
        XCTAssertTrue(app.buttons["shopping.correct"].waitForExistence(timeout: 6))
        app.terminate()
        app = launch(reset: false)
        open("budget", in: app)
        let remaining = app.staticTexts["budget.remaining"]
        XCTAssertTrue(remaining.waitForExistence(timeout: 6))
        XCTAssertTrue(remaining.label.contains("-510"), remaining.label)
        capture("corrected-expense")
    }

    func testMenuAndAdminDestinations() {
        let app = launch(extra: ["-UITestAdmin"])
        let screens = [
            ("journal", "ジャーナル"), ("weekly-log", "週ごとの業務日誌"), ("weight-tracker", "体重記録"),
            ("workout-tracker", "運動記録"), ("pomodoro", "ポモドーロ"), ("worktracker", "作業記録"),
            ("meal", "食事記録"), ("budget", "家計簿"), ("shopping-list", "買い物リスト"),
            ("weather", "天気予報"), ("calendar", "達成カレンダー"), ("statistics", "統計・レポート"),
            ("preset", "プリセット"), ("todo-list-management", "Todo管理"), ("bug-report", "報告・問い合わせ"),
            ("test-matrix", "テストマトリクス"), ("account-admin", "アカウント管理")
        ]
        for (id, title) in screens {
            open(id, in: app)
            XCTAssertTrue(app.staticTexts[title].firstMatch.waitForExistence(timeout: 6), id)
        }
        open("sync-management", in: app)
        XCTAssertTrue(app.descendants(matching: .any)["sync.unavailable"].firstMatch.waitForExistence(timeout: 6))
        open("home", in: app)
        XCTAssertTrue(app.buttons["routine.add"].waitForExistence(timeout: 6))
    }

    func testSettingsRoutesAndBack() {
        let app = launch()
        open("settings", in: app)
        for (id, title) in [("notifications", "通知設定"), ("exercises", "運動の種目"), ("location", "天気の地域"),
                            ("train", "電車遅延通知"), ("api-key", "API キー")] {
            let form = app.collectionViews["settings.form"]
            XCTAssertTrue(form.exists || form.waitForExistence(timeout: 4))
            let target = app.buttons["settings." + id]
            for _ in 0..<3 {
                if target.exists { break }
                form.swipeUp(velocity: .slow)
            }
            tap(target)
            XCTAssertTrue(app.staticTexts[title].firstMatch.waitForExistence(timeout: 5))
            if id == "notifications" {
                XCTAssertTrue(app.staticTexts["検証用のセッションでは、端末への通知は送信しません。"].exists)
            }
            tap(app.navigationBars.buttons.element(boundBy: 0))
        }
    }

    func testBudgetLinksHaveVisibleTapTargets() {
        let app = launch()
        open("budget", in: app)
        for title in ["月次サマリー", "お小遣い設定", "カテゴリ管理"] {
            let link = app.buttons[title].firstMatch
            XCTAssertTrue(link.waitForExistence(timeout: 5))
            XCTAssertGreaterThanOrEqual(link.frame.height, 44)
            tap(link)
            XCTAssertTrue(app.staticTexts[title].firstMatch.waitForExistence(timeout: 5))
            tap(app.navigationBars.buttons.element(boundBy: 0))
        }
    }

    func testNewListOpensFromManagementAndItsOwnMenuItem() {
        let app = launch()
        open("todo-list-management", in: app)
        tap(app.buttons["todo.list.new"])
        input("todo.name", "Books", in: app)
        tap(app.buttons["保存"])
        let row = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'todo.list.open.'")).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 5))
        let id = String(row.identifier.dropFirst("todo.list.open.".count))
        tap(row)
        tap(app.buttons["todo.actions"])
        tap(app.buttons["カテゴリ管理"])
        XCTAssertTrue(app.buttons["todo.category.new"].waitForExistence(timeout: 5))
        open("todo-list-" + id, in: app)
        XCTAssertTrue(app.staticTexts["Books"].firstMatch.waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["todo.actions"].exists)
    }

    func testLargeTypeAndRotation() {
        let app = launch(extra: ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXL"])
        defer { XCUIDevice.shared.orientation = .portrait }
        open("todo-list-management", in: app)
        tap(app.buttons["todo.management.section"])
        tap(app.buttons["カテゴリ"])
        XCTAssertTrue(app.buttons["todo.category.new"].waitForExistence(timeout: 4))
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(app.buttons["todo.category.new"].waitForExistence(timeout: 4))
        capture("todo-landscape-large")
    }
    #endif
}
#endif
