import SwiftUI
import XCTest
@testable import DailyRoutine

final class InsightTests: XCTestCase {
    private let monday = "2026-12-28"
    private let sunday = "2027-01-03"
    private let a: J = ["id": "a", "title": "朝の散歩", "category": "health", "startTime": "06:30"]
    private let b: J = ["id": "b", "title": "読書", "category": "study", "startTime": "09:00"]
    private let c: J = ["id": "c", "title": "朝食", "category": "life", "startTime": "07:30"]

    private func record(_ day: String, _ plans: [J], _ completed: [J]) -> J {
        ["date": .string(day), "routineSnapshots": .array(plans), "completedRoutineIds": .array(completed)]
    }

    func testUnplannedAndRepeatedChecksCannotInflateDailyPeriodOrCategoryRates() throws {
        var data = Payload.empty
        data["dailyHistory"][monday] = record(monday, [a, b, c], ["ghost", "a", "a"])
        data["dailyHistory"]["2026-12-29"] = record("2026-12-29", [a], ["ghost"])
        let summary = try Summary(data, on: sunday, today: sunday, period: .week)
        let week = summary.days.map(\.day)
        XCTAssertEqual(week.first, "2026-12-28")
        XCTAssertEqual(week.last, "2027-01-03")
        XCTAssertEqual(week.count, 7)
        XCTAssertEqual(summary.completed, 1)
        XCTAssertEqual(summary.total, 4)
        XCTAssertEqual(summary.average, 25)
        let day = try XCTUnwrap(summary.days.first)
        XCTAssertEqual(day.completed, 1)
        XCTAssertEqual(day.rate, 33.33333333333333, accuracy: 1e-10)
        let category = try XCTUnwrap(summary.categories.first { $0.category == .health })
        XCTAssertEqual(category.completed, 1)
        XCTAssertEqual(category.total, 2)
        XCTAssertEqual(category.rate, 50)
        XCTAssertEqual(summary.best?.day, monday)
        XCTAssertEqual(summary.worst?.day, "2026-12-29")
    }

    func testEmptyDaysHaveZeroRateAndNoExtremes() throws {
        var data = Payload.empty
        data["dailyHistory"][monday] = record(monday, [], ["a"])
        let summary = try Summary(data, on: monday, today: sunday, period: .week)
        XCTAssertEqual(summary.average, 0)
        XCTAssertEqual(summary.days.first?.rate, 0)
        XCTAssertEqual(summary.days.first?.recorded, true)
        XCTAssertEqual(summary.days.last?.recorded, false)
        XCTAssertNil(summary.best)
        XCTAssertNil(summary.worst)
        XCTAssertTrue(summary.categories.isEmpty)
    }

    func testTiesUseEarliestDayWithPlans() throws {
        var data = Payload.empty
        for key in ["2024-02-01", "2024-02-02", "2024-02-29"] {
            data["dailyHistory"][key] = record(key, [a, b], ["b"])
        }
        let summary = try Summary(data, on: "2024-02-29", today: monday, period: .month)
        XCTAssertEqual(summary.days.count, 29)
        XCTAssertEqual(summary.best?.day, "2024-02-01")
        XCTAssertEqual(summary.worst?.day, "2024-02-01")
    }
}

extension InsightTests {
    func testPastAndTodayUseSavedPlansIncludingExplicitlyEmptySnapshots() throws {
        var data = Payload.empty
        data["routines"] = [["id": "new", "title": "新しい予定", "startTime": "07:45", "daysOfWeek": [1, 2]]]
        data["dailyHistory"][monday] = record(monday, [a, c], ["a", "new"])
        data["dailyHistory"]["2026-12-29"] = record("2026-12-29", [b], ["b"])
        let summary = try Summary(data, on: monday, today: "2026-12-29", period: .week)
        XCTAssertEqual(summary.days.first?.entries.map(\.title), ["朝の散歩", "朝食"])
        XCTAssertEqual(summary.days[1].entries.first?.start, "09:00")
        XCTAssertEqual(summary.completed, 2)
        data["dailyHistory"]["2026-12-29"] = record("2026-12-29", [], ["new"])
        let empty = try Summary(data, on: monday, today: "2026-12-29", period: .week)
        XCTAssertEqual(empty.total, 2)
        XCTAssertEqual(empty.completed, 1)
        let earlier = try Summary(data, on: "2026-12-21", today: "2026-12-29", period: .week)
        XCTAssertEqual(earlier.total, 0)
    }

    func testMissingTodaySnapshotUsesHolidayPlanAndProgressOverHistory() throws {
        var data = Payload.empty
        data["routines"] = [
            ["id": "fri", "title": "金曜", "daysOfWeek": [5], "startTime": "07:45"],
            ["id": "off", "title": "祝日", "daysOfWeek": [7], "startTime": "09:00"]
        ]
        data["dailyHistory"]["2027-01-01"] = ["date": "2027-01-01", "completedRoutineIds": ["fri"]]
        data["dailyProgress"] = ["date": "2027-01-01", "completedRoutineIds": ["off", "fri"]]
        let stats = try Summary(data, on: sunday, today: "2027-01-01", period: .week)
        XCTAssertEqual(stats.days[4].entries.map(\.title), ["祝日"])
        XCTAssertTrue(stats.days[4].isHoliday)
        XCTAssertEqual(stats.days[4].checked, ["off"])
        XCTAssertEqual(stats.average, 100)
    }

    func testLeapDayAndMidnightRevealOnlyElapsedDaysAndFocus() throws {
        var data = Payload.empty
        let leap = "2024-02-29"
        data["dailyHistory"][leap] = record(leap, [a], ["a"])
        data["pomodoroHistory"][leap] = ["date": .string(leap), "completedPomodoros": 4]
        let before = try Summary(data, on: leap, today: "2024-02-28", period: .month)
        XCTAssertEqual(before.days.first?.weekday, 4)
        XCTAssertTrue(before.days[22].isHoliday)
        XCTAssertTrue(before.days[23].isWeekend)
        XCTAssertTrue(before.days[24].isWeekend)
        XCTAssertTrue(before.days[27].isToday)
        XCTAssertTrue(before.days[28].isFuture)
        XCTAssertEqual(before.days[28].pomodoros, 0)
        XCTAssertTrue(before.days[28].entries.isEmpty)
        XCTAssertEqual(before.completed, 0)
        XCTAssertEqual(before.total, 0)
        XCTAssertNil(before.best)
        XCTAssertTrue(before.categories.isEmpty)
        let after = try Summary(data, on: leap, today: leap, period: .month)
        XCTAssertFalse(after.days[27].isToday)
        XCTAssertTrue(after.days[28].isToday)
        XCTAssertFalse(after.days[28].isFuture)
        XCTAssertEqual(after.days[28].pomodoros, 4)
        XCTAssertEqual(after.average, 100)
        let future = try Summary(data, on: "2024-03-31", today: leap, period: .month)
        XCTAssertTrue(future.days.allSatisfy(\.isFuture))
        XCTAssertEqual(future.total, 0)
    }

    func testRejectsCorruptScheduleEvenOnAnotherWeekdayAndUnreadableSnapshots() {
        var data = Payload.empty
        data["routines"] = [
            ["id": "good", "title": "朝", "daysOfWeek": [1], "startTime": "08:00"],
            ["id": "bad", "title": "夜", "daysOfWeek": [3], "startTime": "25:00"]
        ]
        XCTAssertThrowsError(try Summary(data, on: monday, today: monday, period: .month))
        data["routines"] = []
        data["dailyHistory"][monday] = record(monday, [a, a], ["a"])
        XCTAssertThrowsError(try Summary(data, on: monday, today: sunday, period: .week))
        data["dailyHistory"][monday] = record(sunday, [b], [])
        XCTAssertThrowsError(try Summary(data, on: monday, today: sunday, period: .week))
        data["dailyHistory"] = [:]
        data["pomodoroHistory"][monday] = ["completedPomodoros": -1]
        XCTAssertThrowsError(try Summary(data, on: monday, today: sunday, period: .week))
    }
}

extension InsightTests {
    private func walking(_ id: String = "a", target: Int = 2,
                         started: String = "2026-12-06T15:00:00.000Z") -> J {
        var routine = a
        routine["id"] = .string(id)
        routine["groupId"] = "walk"
        routine["daysOfWeek"] = [1]
        routine["weeklyGoal"] = ["targetPerWeek": .int(target), "startedAt": .string(started)]
        return routine
    }

    func testPartialHistoryRestoreKeepsPastRatesAndStreaksStableAcrossRollover() throws {
        let yesterday = "2026-12-27"
        let goal = walking(target: 1)
        let now = try XCTUnwrap(JST.date(monday))
        for restoredComplete in [false, true] {
            var local = Payload.empty
            local["routines"] = [goal]
            local["dailyProgress"] = [
                "date": .string(yesterday),
                "completedRoutineIds": restoredComplete ? [] : ["a"]
            ]
            let remote: J = ["dailyHistory": [
                "2026-12-14": record("2026-12-14", [goal], ["a"]),
                yesterday: record(yesterday, [goal], restoredComplete ? ["a"] : [])
            ]]
            let restored = try Payload.merge(local: local, remote: remote)
            var rolled = restored
            try RoutineProgress.rollDay(&rolled, today: monday, now: now)
            XCTAssertEqual(rolled["dailyProgress"]["date"], .string(monday))
            XCTAssertEqual(rolled["dailyHistory"], remote["dailyHistory"])

            for data in [restored, rolled] {
                let previous = try Summary(data, on: yesterday, today: monday, period: .week)
                XCTAssertEqual(previous.days.last?.rate, restoredComplete ? 100 : 0)
                XCTAssertEqual(previous.average, restoredComplete ? 100 : 0)
                XCTAssertEqual(previous.goals.first?.completed, restoredComplete ? 1 : 0)
                let month = try Summary(data, on: yesterday, today: monday, period: .month)
                XCTAssertEqual(month.total, 3)
                XCTAssertEqual(month.completed, restoredComplete ? 2 : 1)
                XCTAssertEqual(month.categories.first?.completed, restoredComplete ? 2 : 1)
                let current = try Summary(data, on: monday, today: monday, period: .week)
                XCTAssertEqual(current.goals.first?.current, restoredComplete ? 2 : 0)
                XCTAssertEqual(current.goals.first?.longest, restoredComplete ? 2 : 1)
            }
        }
    }

    func testGoalCountsDatesOncePerGroupKeepsIncompleteCurrentWeekUntilMonday() throws {
        var data = Payload.empty
        let first = walking()
        let second = walking("second")
        data["routines"] = [first, second]
        for key in ["2026-12-07", "2026-12-08", "2026-12-14", "2026-12-15", "2026-12-21"] {
            data["dailyHistory"][key] = record(key, [first, second], ["a", "a", "second"])
        }
        data["dailyHistory"]["2026-12-22"] = record("2026-12-22", [c], ["second"])
        let before = try Summary(data, on: "2026-12-27", today: "2026-12-27", period: .week)
        let goal = try XCTUnwrap(before.goals.first)
        XCTAssertEqual(goal.id, "walk")
        XCTAssertEqual(goal.completed, 1)
        XCTAssertEqual(goal.remaining, 1)
        XCTAssertEqual(goal.current, 2)
        XCTAssertEqual(goal.longest, 2)
        let after = try Summary(data, on: "2026-12-27", today: monday, period: .week)
        XCTAssertEqual(after.goals.first?.current, 0)
        XCTAssertEqual(after.goals.first?.longest, 2)
        let next = try Summary(data, on: monday, today: monday, period: .week)
        XCTAssertEqual(next.goals.first?.current, 0)
        XCTAssertEqual(next.goals.first?.longest, 2)
    }

    func testLatestPastGoalPersistsThroughRemovalAndChangedGoalRestartsAtJSTMonday() throws {
        var data = Payload.empty
        let changed = walking(target: 1, started: "2026-12-27T15:00:00Z")
        let old = walking()
        var renamed = old
        renamed["title"] = "旧名"
        data["routines"] = [changed]
        data["dailyHistory"]["2026-12-21"] = record("2026-12-21", [old], ["a"])
        data["dailyHistory"]["2026-12-27"] = record("2026-12-27", [renamed], ["a"])
        data["dailyHistory"][monday] = record(monday, [old], ["a"])
        let past = try Summary(data, on: "2026-12-27", today: sunday, period: .week)
        XCTAssertEqual(past.goals.first?.target, 2)
        XCTAssertEqual(past.goals.first?.title, "旧名")
        XCTAssertEqual(past.goals.first?.current, 1)
        let current = try Summary(data, on: sunday, today: sunday, period: .week)
        XCTAssertEqual(current.goals.first?.target, 1)
        XCTAssertEqual(current.goals.first?.current, 1)
        XCTAssertEqual(current.goals.first?.longest, 1)
        for routines in [J.array([]), J.array([a]), J.array([walking(target: 8)]), J.array([walking(started: "invalid")])] {
            data["routines"] = routines
            let removed = try Summary(data, on: monday, today: sunday, period: .week)
            XCTAssertTrue(removed.goals.isEmpty)
            let historical = try Summary(data, on: "2026-12-27", today: sunday, period: .week)
            XCTAssertEqual(historical.goals.first?.title, "旧名")
        }
    }

    func testGroupFallbackForOlderSnapshotsAndFutureWeekCap() throws {
        var data = Payload.empty
        let goal = walking(target: 1, started: "2026-12-07")
        data["routines"] = [goal]
        for key in ["2026-12-07", "2026-12-14", "2026-12-28", "2026-12-29", "2027-01-04"] {
            data["dailyHistory"][key] = record(key, [a], ["a"])
        }
        let week = try Summary(data, on: sunday, today: monday, period: .week)
        XCTAssertEqual(week.goals.first?.completed, 1)
        XCTAssertEqual(week.goals.first?.remaining, 0)
        XCTAssertEqual(week.goals.first?.current, 1)
        XCTAssertEqual(week.goals.first?.longest, 2)
        let future = try Summary(data, on: "2027-01-04", today: monday, period: .week)
        XCTAssertEqual(future.goals.first?.completed, 0)
        XCTAssertEqual(future.goals.first?.current, 1)
    }
}

extension InsightTests {
    func testCalendarSelectionMonthEndAndResetFollowTheJSTDate() throws {
        var cursor = InsightSelection()
        let today = "2024-03-31"
        cursor.move(-1, period: .month, today: today)
        XCTAssertEqual(cursor.anchor, "2024-02-01")
        let february = try Summary(Payload.empty, on: "2024-02-01", today: today, period: .month)
        cursor.select(try XCTUnwrap(february.days.last))
        XCTAssertEqual(cursor.selected, "2024-02-29")
        cursor.move(1, period: .month, today: today)
        XCTAssertNil(cursor.selected)
        XCTAssertEqual(cursor.anchor, "2024-03-01")
        cursor.reset()
        XCTAssertNil(cursor.anchor)
        cursor.move(-1, period: .week, today: "2024-04-01")
        XCTAssertEqual(cursor.anchor, "2024-03-25")
        cursor.reset()
        let april = try Summary(Payload.empty, on: "2024-04-01", today: "2024-04-01", period: .month)
        cursor.select(april.days[1])
        XCTAssertNil(cursor.selected)
    }

    func testChartAndCalendarReadoutContainExactCountsAndJSTDay() throws {
        var data = Payload.empty
        data["dailyHistory"][monday] = record(monday, [a, b, c], ["a", "other", "a"])
        data["pomodoroHistory"][monday] = ["date": .string(monday), "completedPomodoros": 3]
        let result = try Summary(data, on: monday, today: monday, period: .week)
        let day = try XCTUnwrap(result.days.first)
        XCTAssertTrue(day.dateLabel.contains("12月28日"))
        XCTAssertTrue(day.dateLabel.contains("月"))
        XCTAssertTrue(day.readout.contains("33.3%"))
        XCTAssertTrue(day.readout.contains("3件中1件"))
        XCTAssertTrue(day.readout.contains("3回"))
        XCTAssertTrue(result.days[1].readout.contains("未来"))
        XCTAssertFalse(result.days[1].readout.contains("%"))
    }

    private func example() -> J {
        var data = Payload.empty
        data["routines"] = [walking()]
        for key in ["2026-12-01", "2026-12-03", "2026-12-12", "2026-12-21", "2026-12-25", "2026-12-28"] {
            data["dailyHistory"][key] = record(key, [walking(), b, c], ["a", "b"])
        }
        data["dailyHistory"]["2026-12-27"] = record("2026-12-27", [a, b], ["a", "b"])
        data["dailyHistory"]["2026-12-26"] = record("2026-12-26", [a, b], [])
        data["pomodoroHistory"][monday] = ["date": .string(monday), "completedPomodoros": 3]
        return data
    }
}

extension InsightTests {
    @MainActor
    func testCalendarAndChartsAdaptToNarrowLargeTextAndWideLayouts() throws {
        let data = example()
        let week = try Summary(data, on: monday, today: monday, period: .week)
        let month = try Summary(data, on: monday, today: monday, period: .month)
        var selection = InsightSelection()
        selection.select(month.days[27])
        let cursor = Binding.constant(selection)
        func render<V: View>(_ content: V, _ width: CGFloat, _ size: DynamicTypeSize,
                             _ theme: ColorScheme, name: String) throws -> CGFloat {
            let view = content
                .padding(16)
                .background(DailyTheme.background)
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.colorScheme, theme)
                .environment(\.dynamicTypeSize, size)
            // Picker と ProgressView も含め、UIKit で描画される実際のコントロールを確認する。
            let controller = UIHostingController(rootView: view)
            controller.safeAreaRegions = []
            controller.overrideUserInterfaceStyle = theme == .dark ? .dark : .light
            let target = try XCTUnwrap(controller.view)
            let fitted = controller.sizeThatFits(in: CGSize(width: width, height: 10_000))
            XCTAssertEqual(fitted.width, width, accuracy: 1, name)
            target.frame = CGRect(origin: .zero, size: fitted)
            target.layoutIfNeeded()
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: target.bounds, format: format).image { _ in
                target.drawHierarchy(in: target.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = name
            attachment.lifetime = .keepAlways
            add(attachment)
            return image.size.height
        }
        for layout: (CGFloat, DynamicTypeSize, ColorScheme, String) in [
            (320, .large, .light, "phone"), (320, .accessibility3, .dark, "a11y"), (810, .large, .light, "wide")
        ] {
            let (width, size, theme, name) = layout
            let calendar = VStack {
                InsightPeriodBar(cursor: cursor, period: .month, today: monday)
                AchievementCalendar(summary: month, cursor: cursor, wide: width >= 720)
            }
            let height = try render(calendar, width, size, theme, name: "calendar-" + name)
            XCTAssertGreaterThan(height, 300)
            for mode in InsightMode.allCases {
                let screen = VStack {
                    InsightModePicker(mode: .constant(mode))
                    InsightPeriodBar(cursor: cursor, period: mode.period, today: monday)
                    StatisticsReport(summary: mode == .week ? week : month, mode: mode, wide: width >= 720)
                }
                let height = try render(screen, width, size, theme, name: mode.rawValue + "-" + name)
                XCTAssertGreaterThan(height, 250)
            }
        }
    }

    @MainActor
    func testViewingInsightsAndMidnightDoNotPersistAnyRecords() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "preview", profiles: ProfileStore(directory: directory), access: .uiTest)
        let nextYear = try XCTUnwrap(JST.date("2027-01-01"))
        let navigation = AppNavigation()
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        for (page, target) in [("calendar", AnyView(CalendarView())), ("statistics", AnyView(StatisticsView()))] {
            store.refreshClock(nextYear.addingTimeInterval(-1))
            let root = NavigationStack { target }
                .environment(store).environment(navigation)
                .environment(\.locale, Locale(identifier: "ja_JP"))
            window.rootViewController = UIHostingController(rootView: root)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(100))
            store.refreshClock(nextYear)
            try await Task.sleep(for: .milliseconds(120))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = page + "-midnight"
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTAssertEqual(store.data, Payload.empty)
            XCTAssertEqual(store.revision, 0)
            XCTAssertEqual(store.local, [:])
        }
    }
}

extension InsightTests {
    @MainActor
    func testLargeTextAddsLinesForTimesWithCategoriesAndExtremesWithPercentages() throws {
        func height<Content: View>(_ content: Content) -> CGFloat {
            let controller = UIHostingController(rootView: content
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.dynamicTypeSize, .accessibility3))
            controller.safeAreaRegions = []
            return controller.sizeThatFits(in: CGSize(width: 288, height: 10_000)).height
        }
        let month = try Summary(example(), on: monday, today: monday, period: .month)
        let empty = try Summary(Payload.empty, on: monday, today: monday, period: .month)
        let complete = height(StatisticsTotals(summary: month, period: .month))
        let noExtremes = height(StatisticsTotals(summary: empty, period: .month))
        let extraLine = height(Text("補足").font(.subheadline))
        XCTAssertGreaterThanOrEqual(complete - noExtremes, extraLine * 2 - 2)
        var data = example()
        var short = a
        short.fields.removeValue(forKey: "startTime")
        data["dailyHistory"][monday] = record(monday, [short], ["a"])
        let legacy = try Summary(data, on: monday, today: monday, period: .month)
        data["dailyHistory"][monday] = record(monday, [a], ["a"])
        let modern = try Summary(data, on: monday, today: monday, period: .month)
        let cursor = Binding.constant(InsightSelection())
        let fullDetail = height(AchievementCalendar(summary: modern, cursor: cursor, wide: false))
        let shortDetail = height(AchievementCalendar(summary: legacy, cursor: cursor, wide: false))
        XCTAssertGreaterThanOrEqual(fullDetail - shortDetail, extraLine - 1)
    }
}

extension InsightTests {
    @MainActor
    func testDisabledFutureDateRemainsReadableOnLightAndDarkSurfaces() throws {
        let month = try Summary(Payload.empty, on: monday, today: monday, period: .month)
        let day = try XCTUnwrap(month.days.last)
        XCTAssertTrue(day.isFuture)
        for scheme in [ColorScheme.light, .dark] {
            let cell = CalendarCell(day: day, selected: false, choose: {})
                .frame(width: 44)
                .background(DailyTheme.surface)
                .environment(\.colorScheme, scheme)
            let renderer = ImageRenderer(content: cell)
            renderer.scale = 2
            let image = try XCTUnwrap(renderer.cgImage)
            // 無効化したボタンにシステムが重ねる透明度も含め、数字と背景の実際の明度を比べる。
            let context = try XCTUnwrap(CGContext(data: nil, width: image.width, height: image.height,
                bitsPerComponent: 8, bytesPerRow: image.width * 4, space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
            context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
            let rgba = try XCTUnwrap(context.data?.assumingMemoryBound(to: UInt8.self))
            func linear(_ component: UInt8) -> Double {
                let value = Double(component) / 255
                return value < 0.04045 ? value / 12.92 : pow((value + 0.055) / 1.055, 2.4)
            }
            var low = 1.0, high = 0.0
            for index in stride(from: 0, to: context.bytesPerRow * image.height, by: 4) {
                let luma = linear(rgba[index]) * 0.2126 + linear(rgba[index + 1]) * 0.7152 + linear(rgba[index + 2]) * 0.0722
                low = min(low, luma)
                high = max(high, luma)
            }
            XCTAssertGreaterThanOrEqual((high + 0.05) / (low + 0.05), 4.5, "\(scheme)")
        }
    }
}
