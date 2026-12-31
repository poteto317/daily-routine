import SwiftUI
import XCTest
@testable import DailyRoutine

final class RoutineTests: XCTestCase {
    private let monday = "2026-12-28"
    private let holiday = "2027-01-01"

    private func item(_ id: String, _ days: [J], _ time: String = "09:00", _ length: Int = 30) -> J {
        ["id": .string(id), "title": .string(id), "daysOfWeek": .array(days),
         "category": "life", "startTime": .string(time), "duration": .int(length)]
    }

    func testHolidaySupersedesWeekdayAndDayStripTracksJSTMidnight() throws {
        var data = Payload.empty
        data["routines"] = [item("金曜", [5]), item("祝日", [7]), item("月曜", [1])]
        XCTAssertEqual(Schedule.planned(data, on: holiday).map { $0["id"] }, ["祝日"])
        XCTAssertEqual(Schedule.planned(data, on: monday).map { $0["id"] }, ["月曜"])
        XCTAssertEqual(Schedule.planned(data, on: "2026-02-29"), [])
        let newYear = try XCTUnwrap(JST.date(holiday))
        XCTAssertEqual(Schedule.orderedDays(newYear.addingTimeInterval(-1)), [4, 5, 6, 0, 1, 2, 3, 7])
        XCTAssertEqual(Schedule.orderedDays(newYear), [7, 5, 6, 0, 1, 2, 3, 4])
        for date in ["2026-03-20", "2026-09-23", "2026-10-12", "2025-02-24", "2027-01-11"] {
            XCTAssertEqual(Schedule.dayIndex(date), 7, date)
        }
        XCTAssertEqual(Schedule.dayIndex("2027-01-10"), 0)
        XCTAssertEqual(Schedule.dayIndex("2027-01-09"), 6)
    }

    func testHistoryUsesSnapshotsEvenWhenEmptyAndDoesNotInventPastPlans() {
        var data = Payload.empty
        data["routines"] = [item("現行", [1])]
        data["dailyHistory"][monday] = ["date": .string(monday), "completedRoutineIds": ["old"],
            "routineSnapshots": [["id": "old", "title": "旧予定"]]]
        XCTAssertEqual(Schedule.planned(data, on: monday).first?["id"], "現行")
        XCTAssertEqual(Schedule.forHistory(data, on: monday, today: holiday).first?["id"], "old")
        data["dailyHistory"][monday]["routineSnapshots"] = []
        XCTAssertEqual(Schedule.forHistory(data, on: monday, today: holiday), [])
        XCTAssertEqual(Schedule.forHistory(data, on: "2026-12-21", today: holiday), [])
        XCTAssertEqual(Schedule.forHistory(data, on: monday, today: monday).first?["id"], "現行")
    }

    func testLegacyDayPrecedenceAndInvalidExplicitDays() {
        var row: J = ["sets": ["weekday", "holiday"], "holidayMode": "exclude", "showOnHoliday": true]
        XCTAssertEqual(Schedule.days(row), [1, 2, 3, 4, 5])
        row.fields.removeValue(forKey: "holidayMode")
        XCTAssertEqual(Schedule.days(row), [1, 2, 3, 4, 5, 7])
        row["isHolidayPriority"] = true
        XCTAssertEqual(Schedule.days(row), [7])
        XCTAssertEqual(Schedule.days(["sets": ["weekend"], "holidayBehavior": "show"]), [0, 6, 7])
        XCTAssertEqual(Schedule.days(["daysOfWeek": [6, 0, 7], "holidayMode": "include"]), [6, 0, 7])
        XCTAssertEqual(Schedule.days(["daysOfWeek": [0, 1], "holidayMode": "only"]), [7])
        for bad: J in [[], .null, "1", [1, 8], [0, "7"]] {
            XCTAssertEqual(Schedule.days(["daysOfWeek": bad]), [])
        }
    }

    func testTimeBoundariesAndCommonFreeSlot() {
        let rows = [item("a", [1, 3]), item("b", [3], "09:30"), item("c", [1], "10:30")]
        for bad in ["24:00", "00:60", " 0:15", "1:00", "+1:00", "09:00\n"] {
            XCTAssertNil(Schedule.minutes(bad))
        }
        XCTAssertEqual(Schedule.minutes("23:59"), 1439)
        XCTAssertEqual(Schedule.minutes("00:00"), 0)
        XCTAssertTrue(Schedule.conflicts(rows, days: [1], start: "08:30", duration: 30).isEmpty)
        let hits = Schedule.conflicts(rows, days: [2, 3], start: "08:31", duration: 30)
        XCTAssertEqual(hits.map { $0.routine["id"] }, ["a"])
        XCTAssertEqual(hits.first?.commonDays, [3])
        XCTAssertTrue(Schedule.conflicts(rows, days: [1], start: "09:00", duration: 30, excluding: ["a"]).isEmpty)
        XCTAssertTrue(Schedule.conflicts(rows, days: [7], start: "09:00", duration: 30).isEmpty)
        XCTAssertEqual(Schedule.nextSlot(rows, days: [1, 3], start: 540, duration: 30), "10:00")
        XCTAssertEqual(Schedule.nextSlot(rows, days: [1, 3], start: 540, duration: 31), "11:00")
        XCTAssertEqual(Schedule.nextSlot(rows, days: [7], start: 540, duration: 30), "09:00")
        XCTAssertNil(Schedule.nextSlot([item("夜", [1], "23:50", 20)], days: [1], start: 1430, duration: 5))
    }
}

extension RoutineTests {
    private func walk(_ days: Set<Int> = [1], _ time: String = "09:00") -> RoutineDraft {
        RoutineDraft(title: "散歩", days: days, category: .health, start: time, duration: "30",
                     detail: "公園まで", notification: "5", goal: 2)
    }

    func testLegacySplitIsStableAndPreservesCheckedIdAndUnknownFields() throws {
        var data = Payload.empty
        data["routines"] = [["id": "legacy", "sets": ["weekday", "holiday"], "title": "記録",
                             "startTime": "08:00", "duration": 10, "extra": 42]]
        data["dailyProgress"] = ["date": .string(holiday), "completedRoutineIds": ["legacy"]]
        let before = data
        let rows = try Schedule.rows(data, on: holiday)
        XCTAssertEqual(Set(rows.map(\.day)), [1, 2, 3, 4, 5, 7])
        XCTAssertEqual(Set(rows.map(\.id)).count, 6)
        XCTAssertEqual(try Schedule.rows(data, on: holiday), rows)
        XCTAssertEqual(rows.first { $0.day == 7 }?.id, "legacy")
        XCTAssertTrue(rows.allSatisfy { $0.group == "legacy" && $0.category == .other })
        XCTAssertEqual(data, before)
        let mondayRow = try XCTUnwrap(rows.first { $0.day == 1 })
        try RoutineRecords.delete(&data, on: holiday, target: RoutineTarget(mondayRow, in: rows))
        XCTAssertEqual(data["routines"].items.count, 5)
        XCTAssertTrue(data["routines"].items.allSatisfy { $0["extra"] == 42 && $0.fields["sets"] == nil })
        XCTAssertEqual(data["dailyHistory"][holiday]["completedRoutineIds"], ["legacy"])
    }

    func testDuplicateGroupPrefersCheckedDayAndBadIDsCannotBeSilentlyDropped() throws {
        var data = Payload.empty
        var first = item("a", [1])
        first["groupId"] = "g"
        var duplicate = first
        duplicate["id"] = "b"
        data["routines"] = [first, duplicate]
        data["dailyProgress"] = ["date": .string(monday), "completedRoutineIds": ["b"]]
        let home = try RoutineAgenda(data, local: [:], now: XCTUnwrap(JST.date(monday)), selection: "", session: UUID())
        XCTAssertEqual(home.visible.map(\.id), ["b"])
        XCTAssertEqual(home.progress.done, 1)
        XCTAssertEqual(home.progress.count, 1)
        XCTAssertEqual(Schedule.planned(data, on: monday).map { $0["id"] }, ["b"])
        XCTAssertEqual(Schedule.forHistory(data, on: monday, today: monday).map { $0["id"] }, ["b"])
        for bad: J in [[first, first], [item("b", [1, 9])], [item(" ", [1])], [item("b", [])]] {
            data["routines"] = bad
            let before = data
            XCTAssertThrowsError(try RoutineRecords.save(walk([7]), in: &data, on: monday))
            XCTAssertEqual(data, before)
        }
    }

    func testLegacyMultiDayIDMatchesHomePlanAndTodayHistory() throws {
        var data = Payload.empty
        data["routines"] = [item("multi", [3, 1])]
        let home = try RoutineAgenda(data, local: [:], now: XCTUnwrap(JST.date(monday)), selection: "", session: UUID())
        XCTAssertEqual(home.visible.map(\.id), ["multi-day-1"])
        XCTAssertEqual(Schedule.planned(data, on: monday).map { $0["id"] }, ["multi-day-1"])
        XCTAssertEqual(Schedule.forHistory(data, on: monday, today: monday).map { $0["id"] }, ["multi-day-1"])
    }

    func testTimeInputAndSettingsBoundaries() throws {
        var data = Payload.empty
        data["routines"] = [item("a", [1])]
        data["settings"]["defaultDurationMinutes"] = 10
        data["settings"]["defaultNotificationMinutes"] = 20
        let draft = RoutineDraft.new(settings: data["settings"], rows: try Schedule.rows(data, on: monday), day: 1)
        XCTAssertEqual(draft.duration, "10")
        XCTAssertEqual(draft.notification, "20")
        XCTAssertEqual(draft.start, "09:30")
        var invalid = walk()
        for value in ["0", "1441", "1.5", "6e1", "+5", " "] {
            invalid.duration = value
            XCTAssertNotNil(invalid.problem)
        }
        invalid.duration = "1440"
        invalid.notification = "0"
        XCTAssertNil(invalid.problem)
        invalid.notification = "-1"
        XCTAssertNotNil(invalid.problem)
        invalid.notification = ""
        invalid.goal = 8
        XCTAssertNotNil(invalid.problem)
        invalid.goal = 7
        invalid.title = "　"
        XCTAssertNotNil(invalid.problem)
        invalid.title = "運動"
        invalid.days = []
        XCTAssertNotNil(invalid.problem)
        invalid.days = [0, 8]
        XCTAssertNotNil(invalid.problem)
        invalid.days = [3, 7]
        invalid.start = "24:00"
        XCTAssertNotNil(invalid.problem)
    }

    func testGroupEditRetainsMatchingIDsAndChangesOnlyWeeklyGoalForSiblings() throws {
        var data = Payload.empty
        try RoutineRecords.save(walk([1, 3]), in: &data, on: monday)
        var values = data["routines"].items
        values[0]["weeklyGoal"]["extra"] = true
        values[1]["future"] = "保持"
        data["routines"] = .array(values)
        let original = try Schedule.rows(data, on: monday)
        var draft = walk([1, 6], "07:00")
        draft.title = "朝の散歩"
        draft.detail = ""
        draft.notification = ""
        let target = RoutineTarget(original[0], in: original)
        try RoutineRecords.save(draft, in: &data, on: monday, editing: target)
        let after = try Schedule.rows(data, on: monday)
        XCTAssertEqual(after.map(\.day), [1, 3, 6])
        XCTAssertEqual(after.map(\.title), ["朝の散歩", "散歩", "朝の散歩"])
        XCTAssertEqual(after[0].id, original[0].id)
        XCTAssertEqual(after[0].json["createdAt"], original[0].json["createdAt"])
        XCTAssertEqual(after[0].json["weeklyGoal"], original[0].json["weeklyGoal"])
        XCTAssertNil(after[0].json.fields["notificationMinutes"])
        XCTAssertNil(after[0].json.fields["description"])
        XCTAssertEqual(Set(after.map(\.group)).count, 1)
        draft.goal = 5
        draft.days = [1]
        try RoutineRecords.save(draft, in: &data, on: monday, editing: RoutineTarget(after[0], in: after))
        let shared = try Schedule.rows(data, on: monday)
        XCTAssertTrue(shared.allSatisfy { $0.json["weeklyGoal"]["targetPerWeek"] == 5 })
        XCTAssertEqual(shared[0].json["weeklyGoal"]["extra"], true)
        draft.days = [3, 7]
        draft.goal = nil
        try RoutineRecords.save(draft, in: &data, on: monday, editing: RoutineTarget(shared[0], in: shared), whole: true)
        let group = try Schedule.rows(data, on: monday)
        XCTAssertEqual(Set(group.map(\.day)), [3, 7])
        XCTAssertTrue(group.allSatisfy { $0.json.fields["weeklyGoal"] == nil })
        XCTAssertEqual(group.first { $0.day == 3 }?.id, original[1].id)
        XCTAssertEqual(group.first { $0.day == 3 }?.json["future"], "保持")
        try RoutineRecords.delete(&data, on: monday, target: RoutineTarget(group[0], in: group), whole: true)
        XCTAssertEqual(data["routines"], [])
    }

    func testDuplicateDayOverlapAndStaleGroupLeaveDataUnchanged() throws {
        var data = Payload.empty
        try RoutineRecords.save(walk([1, 3]), in: &data, on: monday)
        let rows = try Schedule.rows(data, on: monday)
        let target = RoutineTarget(rows[0], in: rows)
        let before = data
        XCTAssertThrowsError(try RoutineRecords.save(walk([3], "11:00"), in: &data, on: monday, editing: target))
        XCTAssertThrowsError(try RoutineRecords.save(walk([1, 7]), in: &data, on: monday))
        XCTAssertEqual(data, before)
        var changed = data["routines"].items
        changed[1]["updatedAt"] = "リモート更新"
        data["routines"] = .array(changed)
        let latest = data
        XCTAssertThrowsError(try RoutineRecords.save(walk(), in: &data, on: monday, editing: target, whole: true))
        XCTAssertThrowsError(try RoutineRecords.delete(&data, on: monday, target: target, whole: true))
        XCTAssertEqual(data, latest)
    }
}

extension RoutineTests {
    func testToggleUndoIsExactAndMinutesExcludeOtherDays() throws {
        var data = Payload.empty
        try RoutineRecords.save(walk([1, 2]), in: &data, on: monday)
        var long = walk([1], "10:00")
        long.duration = "60"
        long.title = "読書"
        try RoutineRecords.save(long, in: &data, on: monday)
        let rows = try Schedule.rows(data, on: monday)
        data["dailyHistory"][monday]["extra"] = "残す"
        data["dailyProgress"]["unknown"] = 7
        try RoutineProgress.toggle(&data, on: monday, row: rows[1], wasDone: false)
        XCTAssertEqual(data["dailyHistory"][monday]["completedRoutineIds"], [])
        let before = data
        try RoutineProgress.toggle(&data, on: monday, row: rows[0], wasDone: false)
        let progress = RoutineProgress(data, on: monday, rows: rows)
        XCTAssertEqual(progress.totalMinutes, 90)
        XCTAssertEqual(progress.completedMinutes, 30)
        XCTAssertEqual(progress.done, 1)
        XCTAssertEqual(progress.count, 2)
        XCTAssertEqual(progress.next?.title, "読書")
        XCTAssertEqual(data["routines"], before["routines"])
        XCTAssertEqual(data["dailyHistory"][monday]["completedRoutineIds"], [.string(rows[0].id)])
        XCTAssertEqual(data["dailyHistory"][monday]["routineSnapshots"].items.first?["weeklyGoal"]["targetPerWeek"], 2)
        XCTAssertThrowsError(try RoutineProgress.toggle(&data, on: monday, row: rows[0], wasDone: false))
        try RoutineProgress.toggle(&data, on: monday, row: rows[0], wasDone: true)
        XCTAssertEqual(data, before)
    }

    func testRollOverArchivesMissingHolidayHistoryOnceAndPreservesOldSnapshots() throws {
        var data = Payload.empty
        try RoutineProgress.rollDay(&data, today: monday)
        XCTAssertEqual(data, Payload.empty)
        data["routines"] = [item("通常", [5]), item("元日", [7])]
        data["dailyProgress"] = ["date": .string(holiday), "completedRoutineIds": ["通常", "元日", "削除済"]]
        data["dailyHistory"][holiday] = ["date": .string(holiday), "completedRoutineIds": ["通常", "元日", "削除済"], "extra": 1]
        try RoutineProgress.rollDay(&data, today: "2027-01-02")
        let archive = data["dailyHistory"][holiday]
        XCTAssertEqual(archive["extra"], 1)
        XCTAssertEqual(archive["completedRoutineIds"], ["元日", "削除済"])
        XCTAssertEqual(archive["routineSnapshots"].items.map { $0["id"] }, ["元日"])
        XCTAssertEqual(data["dailyProgress"]["completedRoutineIds"], [])
        XCTAssertEqual(data["dailyProgress"]["date"], "2027-01-02")
        let once = data
        try RoutineProgress.rollDay(&data, today: "2027-01-02")
        XCTAssertEqual(data, once)
        data["dailyProgress"]["date"] = .string(holiday)
        data["routines"] = []
        try RoutineProgress.rollDay(&data, today: "2027-01-03")
        XCTAssertEqual(data["dailyHistory"][holiday], archive)
    }

    func testRolloverAfterPartialRestoreKeepsTodayChecksThroughToggleAndUndo() throws {
        let yesterday = "2026-12-27"
        var local = Payload.empty
        local["routines"] = [item("前日", [0]), item("A", [1]), item("B", [1], "10:00")]
        local["dailyProgress"] = ["date": .string(yesterday), "completedRoutineIds": ["前日"]]
        let entry: J = ["date": .string(monday), "completedRoutineIds": ["A"]]
        var data = try Payload.merge(local: local, remote: ["dailyHistory": [monday: entry]])
        XCTAssertEqual(RoutineProgress.completed(data, on: monday), ["A"])
        try RoutineProgress.rollDay(&data, today: monday)
        XCTAssertEqual(data["dailyHistory"][yesterday]["completedRoutineIds"], ["前日"])
        XCTAssertEqual(data["dailyHistory"][monday], entry)
        XCTAssertEqual(data["dailyProgress"]["completedRoutineIds"], ["A"])
        let row = try XCTUnwrap(Schedule.rows(data, on: monday).first { $0.id == "B" })
        try RoutineProgress.toggle(&data, on: monday, row: row, wasDone: false)
        XCTAssertEqual(data["dailyHistory"][monday]["completedRoutineIds"], ["A", "B"])
        XCTAssertEqual(RoutineProgress.completed(data, on: monday), ["A", "B"])
        try RoutineProgress.toggle(&data, on: monday, row: row, wasDone: true)
        XCTAssertEqual(data["dailyHistory"][monday]["completedRoutineIds"], ["A"])
        XCTAssertEqual(RoutineProgress.completed(data, on: monday), ["A"])
    }

    func testMalformedOrFutureProgressCannotBeOverwritten() {
        for raw: J in ["2026-02-29", "2027-01-01"] {
            var data = Payload.empty
            data["dailyProgress"] = ["date": raw, "completedRoutineIds": ["別日"]]
            let before = data
            XCTAssertThrowsError(try RoutineRecords.save(walk(), in: &data, on: monday))
            XCTAssertEqual(data, before)
        }
    }

    func testFilteredMoveMergesLatestTitlesPreservesHiddenRowsAndRejectsConflicts() throws {
        var data = Payload.empty
        data["routines"] = [item("A", [1]), item("B", [1], "10:00"), item("C", [1], "11:00", 45)]
        let first = try Schedule.rows(data, on: monday)
        let source = [first[0], first[2]]
        let before = data
        XCTAssertThrowsError(try RoutineRecords.move(&data, on: monday, rows: source, from: 1, to: 0))
        XCTAssertEqual(data, before)
        data["routines"].items[2]["duration"] = 10
        XCTAssertThrowsError(try RoutineRecords.move(&data, on: monday, rows: source, from: 1, to: 0))
        let updated = try Schedule.rows(data, on: monday)
        data["routines"].items[0]["title"] = "新版"
        try RoutineRecords.move(&data, on: monday, rows: [updated[0], updated[2]], from: 1, to: 0)
        XCTAssertEqual(data["routines"].items.map { $0["title"] }, ["C", "B", "新版"])
        XCTAssertEqual(data["routines"].items.map { $0["startTime"] }, ["09:00", "10:00", "09:10"])
        XCTAssertEqual(data["routines"].items.map { $0["sortOrder"] }, [0, 1, 2])
    }

    func testMoveRejectsMidnightAndInvalidOffsets() throws {
        var data = Payload.empty
        data["routines"] = [item("a", [1], "23:30", 15), item("b", [1], "23:45", 30)]
        let rows = try Schedule.rows(data, on: monday)
        let before = data
        XCTAssertThrowsError(try RoutineRecords.move(&data, on: monday, rows: rows, from: -1, to: 0))
        XCTAssertThrowsError(try RoutineRecords.move(&data, on: monday, rows: rows, from: 0, to: 1))
        XCTAssertEqual(data, before)
    }

    @MainActor
    func testRefusedSaveDoesNotPublishHalfOfRoutineOrHistory() async throws {
        let folder = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let root = folder.appending(path: "blocked", directoryHint: .isDirectory)
        let store = try await DailyStore.open(uid: "routine", profiles: ProfileStore(directory: root))
        try Data("保持".utf8).write(to: root)
        let draft = walk([1, 3, 7])
        do {
            try await store.edit { try RoutineRecords.save(draft, in: &$0, on: monday) }
            XCTFail("保存先に書き込めません")
        } catch {
            XCTAssertEqual(store.data, Payload.empty)
            XCTAssertFalse(store.hasLocalChanges)
        }
        try FileManager.default.removeItem(at: root)
        try await store.edit { try RoutineRecords.save(draft, in: &$0, on: monday) }
        let opened = try await DailyStore.open(uid: "routine", profiles: ProfileStore(directory: root))
        XCTAssertEqual(opened.data["routines"].items.count, 3)
        XCTAssertEqual(opened.data["dailyHistory"][monday]["routineSnapshots"].items.count, 1)
        XCTAssertNoThrow(try SyncPayload.checked(opened.data, complete: true))
    }
}

extension RoutineTests {
    private func morning() throws -> J {
        var data = Payload.empty
        try RoutineRecords.save(walk([1, 2]), in: &data, on: monday)
        var up = walk([1], "06:30")
        up.title = "起床"
        try RoutineRecords.save(up, in: &data, on: monday)
        let source = try Schedule.rows(data, on: monday).filter { $0.day == 1 }
        try Presets.save(&data, on: monday, name: " 朝　", detail: " 休日用 ", source: source)
        return data
    }

    func testPresetTemplateFieldsOrderCopyAndEditAreIndependent() throws {
        var data = try morning()
        data["presets"].items[0]["future"] = 8
        let first = try XCTUnwrap(data["presets"].items.first)
        XCTAssertEqual(first["name"], "朝")
        XCTAssertEqual(first["description"], "休日用")
        XCTAssertEqual(first["routineTemplates"].items.map { $0["title"] }, ["起床", "散歩"])
        XCTAssertEqual(first["routineTemplates"].items.first, [
            "title": "起床", "category": "health", "duration": 30, "startTime": "06:30",
            "notificationMinutes": 5, "description": "公園まで"
        ])
        try Presets.duplicate(&data, preset: first)
        let copy = try XCTUnwrap(data["presets"].items.last)
        XCTAssertNotEqual(first["id"], copy["id"])
        XCTAssertEqual(copy["name"], "朝のコピー")
        try Presets.move(&data, expected: [first, copy], from: 1, to: 0)
        XCTAssertEqual(data["presets"].items.first, copy)
        let rows = try Schedule.rows(data, on: monday)
        try Presets.save(&data, on: monday, name: "夜", detail: " ", source: rows.filter { $0.day == 2 }, preset: first)
        XCTAssertEqual(data["presets"].items.last?["routineTemplates"].items.map { $0["title"] }, ["散歩"])
        XCTAssertEqual(data["presets"].items.last?["future"], 8)
        XCTAssertNil(data["presets"].items.last?.fields["description"])
        XCTAssertEqual(data["presets"].items.first, copy)
        try Presets.delete(&data, preset: copy)
        XCTAssertEqual(data["presets"].items.map { $0["name"] }, ["夜"])
    }

    func testPresetReplacesOnlyReviewedDaysPreservesCompletedHistoryAndCreatesGroups() throws {
        var data = try morning()
        let preset = try XCTUnwrap(data["presets"].items.first)
        let rows = try Schedule.rows(data, on: monday)
        try RoutineProgress.toggle(&data, on: monday, row: rows[0], wasDone: false)
        let past = data["dailyHistory"][monday]
        let expected = rows.filter { $0.day == 1 }
        try Presets.apply(&data, on: holiday, preset: preset, days: [1, 7], expected: expected)
        let result = try Schedule.rows(data, on: holiday)
        XCTAssertEqual(result.filter { $0.day == 2 }, rows.filter { $0.day == 2 })
        XCTAssertEqual(Set(result.map(\.id)).count, 5)
        XCTAssertTrue(Set(result.map(\.id)).isDisjoint(with: expected.map(\.id)))
        let newRows = result.filter { $0.day != 2 }
        XCTAssertTrue(newRows.allSatisfy { $0.goal == nil })
        let groups = Dictionary(grouping: newRows, by: \.group)
        XCTAssertEqual(groups.count, 2)
        for group in groups.values {
            XCTAssertEqual(group.map(\.day), [1, 7])
            XCTAssertEqual(Set(group.map(\.title)).count, 1)
        }
        XCTAssertEqual(data["dailyHistory"][monday], past)
        XCTAssertEqual(data["dailyProgress"]["completedRoutineIds"], [])
        XCTAssertEqual(data["dailyHistory"][holiday]["routineSnapshots"].items.count, 2)
    }

    func testPresetOnCurrentDayClearsReplacedChecksButKeepsOtherWeekdays() throws {
        var data = try morning()
        let rows = try Schedule.rows(data, on: monday)
        let preset = try XCTUnwrap(data["presets"].items.first)
        for row in rows { try RoutineProgress.toggle(&data, on: monday, row: row, wasDone: false) }
        try Presets.apply(&data, on: monday, preset: preset, days: [1], expected: rows.filter { $0.day == 1 })
        XCTAssertEqual(data["dailyProgress"]["completedRoutineIds"], [.string(rows[1].id)])
        XCTAssertEqual(data["dailyHistory"][monday]["completedRoutineIds"], [])
    }

    func testPresetRequiresCurrentSourceTargetsAndVersion() throws {
        var data = try morning()
        let first = try XCTUnwrap(data["presets"].items.first)
        let rows = try Schedule.rows(data, on: monday).filter { $0.day == 1 }
        let before = data
        XCTAssertThrowsError(try Presets.apply(&data, on: monday, preset: first, days: [1], expected: []))
        XCTAssertThrowsError(try Presets.apply(&data, on: monday, preset: first, days: [], expected: []))
        XCTAssertThrowsError(try Presets.save(&data, on: monday, name: " ", detail: "", source: rows))
        XCTAssertThrowsError(try Presets.save(&data, on: monday, name: "空", detail: "", source: []))
        XCTAssertEqual(data, before)
        data["routines"].items[0]["title"] = "同期後"
        let newer = data
        XCTAssertThrowsError(try Presets.save(&data, on: monday, name: "朝", detail: "", source: rows, preset: first))
        XCTAssertThrowsError(try Presets.apply(&data, on: monday, preset: first, days: [1], expected: rows))
        XCTAssertEqual(data, newer)
        data["presets"].items[0]["description"] = "同じ時刻の別内容"
        let latest = data
        XCTAssertThrowsError(try Presets.apply(&data, on: monday, preset: first, days: [7], expected: []))
        XCTAssertThrowsError(try Presets.duplicate(&data, preset: first))
        XCTAssertThrowsError(try Presets.delete(&data, preset: first))
        XCTAssertEqual(data, latest)
    }

    func testInvalidOrEmptyTemplatesCannotEraseScheduledDay() throws {
        var data = try morning()
        let reviewed = try Schedule.rows(data, on: monday).filter { $0.day == 1 }
        for templates: J in [[], [[:]], [["title": "不正", "duration": "30", "category": "life", "startTime": "09:00"]]] {
            data["presets"].items[0]["routineTemplates"] = templates
            let invalid = try XCTUnwrap(data["presets"].items.first)
            let before = data
            XCTAssertThrowsError(try Presets.apply(&data, on: monday, preset: invalid, days: [1], expected: reviewed))
            XCTAssertEqual(data, before)
        }
    }
}

extension RoutineTests {
    func testAgendaRetainsManualWeekdayInSessionAndReturnsToTodayAfterRestart() throws {
        let session = UUID()
        let newYear = try XCTUnwrap(JST.date(holiday))
        let lastMinute = newYear.addingTimeInterval(-60)
        let before = try RoutineAgenda(Payload.empty, local: [:], now: lastMinute, selection: "", session: session)
        XCTAssertEqual(before.selected, 4)
        let pinned = before.pin(2)
        let manual = try RoutineAgenda(Payload.empty, local: [:], now: newYear, selection: pinned, session: session)
        XCTAssertEqual(manual.selected, 2)
        XCTAssertEqual(manual.today, 7)
        let reopened = try RoutineAgenda(Payload.empty, local: [:], now: newYear, selection: pinned, session: UUID())
        XCTAssertEqual(reopened.selected, 7)
        let tomorrow = try XCTUnwrap(JST.date("2027-01-02"))
        let follow = try RoutineAgenda(Payload.empty, local: [:], now: tomorrow, selection: manual.pin(7), session: session)
        XCTAssertEqual(follow.selected, 6)
    }

    func testAgendaClassifiesPastMinuteButNotExactMinuteOrAnotherDay() throws {
        var data = Payload.empty
        data["routines"] = [item("金曜", [5]), item("初詣", [7]), item("早起き", [7], "06:00")]
        data["dailyProgress"] = ["date": .string(holiday), "completedRoutineIds": ["早起き"]]
        let start = try XCTUnwrap(JST.date(holiday)).addingTimeInterval(9 * 3600)
        let local: J = ["filterCategory": "life", "isEditMode": false]
        let session = UUID()
        let exact = try RoutineAgenda(data, local: local, now: start.addingTimeInterval(59), selection: "", session: session)
        XCTAssertEqual(exact.visible.map(\.title), ["初詣", "早起き"])
        XCTAssertEqual(exact.status(exact.visible[0]), .upcoming)
        XCTAssertEqual(exact.status(exact.visible[1]), .done)
        let later = try RoutineAgenda(data, local: local, now: start.addingTimeInterval(60), selection: "", session: session)
        XCTAssertEqual(later.status(later.visible[0]), .overdue)
        let pinned = try RoutineAgenda(data, local: local, now: start.addingTimeInterval(60),
                                       selection: exact.pin(5), session: session)
        XCTAssertEqual(pinned.status(pinned.visible[0]), .upcoming)
        let filtered = try RoutineAgenda(data, local: ["filterCategory": "health", "isEditMode": true],
                                         now: start, selection: "", session: session)
        XCTAssertTrue(filtered.editing)
        XCTAssertTrue(filtered.visible.isEmpty)
        XCTAssertEqual(filtered.progress.totalMinutes, 60)
        XCTAssertEqual(filtered.progress.completedMinutes, 30)
    }

    @MainActor
    func testCompactAndLargeTextKeepHomeControlsWithinScreen() throws {
        var data = Payload.empty
        let now = try XCTUnwrap(JST.date(holiday)).addingTimeInterval(9 * 3600)
        data["routines"] = [item("ストレッチと呼吸のトレーニング", [7], "08:00"), item("散歩", [7], "10:00")]
        let agenda = try RoutineAgenda(data, local: [:], now: now, selection: "", session: UUID())
        func render(_ width: CGFloat, _ size: DynamicTypeSize, _ scheme: ColorScheme) throws -> UIImage {
            let content = VStack(spacing: 12) {
                RoutineSummary(agenda: agenda, returnToday: {})
                RoutineDayPicker(days: agenda.days, selected: [agenda.selected], today: agenda.today) { _ in }
                RoutineCard(row: agenda.visible[0], status: .overdue, editing: false, toggle: {}, edit: {})
            }
            .padding(12)
            .background(DailyTheme.background)
            .environment(\.locale, Locale(identifier: "ja_JP"))
            .environment(\.colorScheme, scheme)
            .environment(\.dynamicTypeSize, size)
            let renderer = ImageRenderer(content: content)
            renderer.proposedSize = .init(width: width, height: nil)
            let image = try XCTUnwrap(renderer.uiImage)
            XCTAssertEqual(image.size.width, width, accuracy: 1)
            return image
        }
        let phone = try render(320, .large, .light)
        let large = try render(320, .accessibility3, .dark)
        let tablet = try render(810, .large, .light)
        XCTAssertGreaterThan(large.size.height, phone.size.height)
        XCTAssertGreaterThan(phone.size.height, tablet.size.height)
        for (name, image) in [("phone", phone), ("accessibility", large), ("pad", tablet)] {
            let attachment = XCTAttachment(image: image)
            attachment.name = "agenda-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }
}

extension RoutineTests {
    @MainActor
    func testOpeningHomePresetAndEditorsNeverWritesOrChangesExistingData() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "preview", profiles: ProfileStore(directory: directory), access: .uiTest)
        store.refreshClock(try XCTUnwrap(JST.date(monday)).addingTimeInterval(8 * 3600))
        let navigation = AppNavigation()
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        func show<V: View>(_ view: V, _ name: String) async throws {
            let controller = UIHostingController(rootView: view.environment(store).environment(navigation)
                .environment(\.locale, Locale(identifier: "ja_JP")).environment(\.calendar, JST.calendar)
                .environment(\.timeZone, JST.calendar.timeZone))
            window.rootViewController = controller
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(120))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = "routine-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
        }
        try await show(NavigationStack { RoutineHomeContent(selection: .constant("")) }, "empty")
        try await show(RoutineEditor(draft: walk()), "new")
        XCTAssertEqual(store.revision, 0)
        XCTAssertEqual(store.data, Payload.empty)
        XCTAssertEqual(store.local, [:])
        let data = try morning()
        try await store.edit { $0 = data }
        let rows = try Schedule.rows(data, on: monday)
        let target = RoutineTarget(rows[0], in: rows)
        try await show(NavigationStack { RoutineHomeContent(selection: .constant("")) }, "list")
        try await store.editLocal { $0["isEditMode"] = true }
        try await show(NavigationStack { RoutineHomeContent(selection: .constant("")) }, "edit-mode")
        try await show(RoutineEditor(draft: .editing(target, whole: false), target: target), "edit")
        try await show(NavigationStack { PresetView() }, "presets")
        let preset = try XCTUnwrap(data["presets"].items.first)
        try await show(PresetEditor(rows: rows, preset: preset), "preset-editor")
        try await show(PresetApplyView(preset: preset), "preset-apply")
        XCTAssertEqual(store.data, data)
        XCTAssertEqual(store.revision, 1)
    }
}

extension RoutineTests {
    func testUndoPreservesSnapshotOrderWhenImportedRowsShareSortOrder() throws {
        var data = Payload.empty
        data["routines"] = [item("朝", [1]), item("夜", [1], "19:00")]
        let rows = try Schedule.rows(data, on: monday)
        try RoutineProgress.save(&data, on: monday, rows: rows)
        let original = data
        try RoutineProgress.toggle(&data, on: monday, row: rows[1], wasDone: false)
        try RoutineProgress.toggle(&data, on: monday, row: rows[1], wasDone: true)
        XCTAssertEqual(data["dailyHistory"][monday]["routineSnapshots"].items.map { $0["id"] }, ["朝", "夜"])
        XCTAssertEqual(data["dailyProgress"], original["dailyProgress"])
    }

    func testLargeImportedSortOrderDoesNotMakeNextAdditionUnreadable() throws {
        var data = Payload.empty
        var imported = item("既存", [1])
        imported["sortOrder"] = 2_147_483_647
        data["routines"] = [imported]
        try RoutineRecords.save(walk([3]), in: &data, on: monday)
        let rows = try Schedule.rows(data, on: monday)
        XCTAssertEqual(rows.map(\.title), ["既存", "散歩"])
        XCTAssertLessThan(rows[0].order, rows[1].order)
    }

    func testPresetRejectsPartialCorruptionAndDeduplicatesLegacyTitleAndTime() throws {
        var data = try morning()
        let entries = data["presets"].items[0]["routineTemplates"].items
        data["presets"].items[0]["routineTemplates"] = [entries[0], entries[0], entries[1], ["duration": -1]]
        let preset = data["presets"].items[0]
        XCTAssertEqual(Presets.templates(preset).map { $0["title"] }, ["起床", "散歩"])
        let reviewed = try Schedule.rows(data, on: monday).filter { $0.day == 1 }
        let before = data
        XCTAssertThrowsError(try Presets.apply(&data, on: monday, preset: preset, days: [1], expected: reviewed))
        XCTAssertEqual(data, before)
    }
}

extension RoutineTests {
    func testHomeSuggestsOnlyRealGapsIncludingFilteredOutRows() throws {
        var data = Payload.empty
        let now = try XCTUnwrap(JST.date(monday)).addingTimeInterval(8 * 3600)
        let local: J = ["filterCategory": "work"]
        data["routines"] = [item("散歩", [1], "08:30", 60), item("読書", [1], "09:30", 15)]
        let agenda = try RoutineAgenda(data, local: local, now: now, selection: "", session: UUID())
        XCTAssertTrue(agenda.visible.isEmpty)
        XCTAssertEqual(agenda.availableStart, "09:45")
        XCTAssertEqual(agenda.newDraft.start, "09:45")
        XCTAssertEqual(agenda.newDraft.category, .work)
        data["routines"] = [item("終日", [1], "00:00", 1440)]
        let full = try RoutineAgenda(data, local: local, now: now, selection: "", session: UUID())
        XCTAssertNil(full.availableStart)
    }
}

extension RoutineTests {
    @MainActor
    func testCategoryTextContrastOnLightAndDarkCards() {
        for style: UIUserInterfaceStyle in [.light, .dark] {
            let traits = UITraitCollection(userInterfaceStyle: style)
            func components(_ color: Color) -> [CGFloat] {
                let resolved = UIColor(color).resolvedColor(with: traits)
                var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
                XCTAssertTrue(resolved.getRed(&red, green: &green, blue: &blue, alpha: &alpha))
                return [red, green, blue, alpha]
            }
            func luminance(_ values: [CGFloat]) -> CGFloat {
                let linear = values.prefix(3).map { value in
                    value < 0.04045 ? value / 12.92 : pow((value + 0.055) / 1.055, 2.4)
                }
                return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
            }
            let background = components(DailyTheme.surface)
            let base = luminance(background)
            for category in RoutineCategory.allCases {
                let foreground = components(category.tint)
                let blended = (0..<3).map { foreground[$0] * foreground[3] + background[$0] * (1 - foreground[3]) }
                let text = luminance(blended)
                let ratio = (max(base, text) + 0.05) / (min(base, text) + 0.05)
                XCTAssertGreaterThanOrEqual(ratio, 4.5, "\(category.label) \(style.rawValue)")
            }
        }
    }
}

extension RoutineTests {
    func testMixedCompletionSortCannotMoveAnEarlierEntryToALaterTimeByAccident() throws {
        var data = Payload.empty
        data["routines"] = [item("済", [1]), item("未", [1], "12:00")]
        data["dailyProgress"] = ["date": .string(monday), "completedRoutineIds": ["済"]]
        let date = try XCTUnwrap(JST.date(monday))
        let reading = try RoutineAgenda(data, local: [:], now: date, selection: "", session: UUID())
        let editing = try RoutineAgenda(data, local: ["isEditMode": true], now: date, selection: "", session: UUID())
        XCTAssertEqual(reading.visible.map(\.start), ["12:00", "09:00"])
        XCTAssertEqual(editing.visible.map(\.start), ["09:00", "12:00"])
        let before = data
        XCTAssertThrowsError(try RoutineRecords.move(&data, on: monday, rows: reading.visible, from: 1, to: 0))
        XCTAssertEqual(data["routines"], before["routines"])
        try RoutineRecords.move(&data, on: monday, rows: editing.visible, from: 1, to: 0)
        XCTAssertEqual(data["routines"].items.map { $0["id"] }, ["未", "済"])
        XCTAssertEqual(data["routines"].items.map { $0["startTime"] }, ["09:00", "09:30"])
        XCTAssertEqual(data["dailyProgress"]["completedRoutineIds"], ["済"])
    }
}

extension RoutineTests {
    func testLegacyWeekdaysRoundTripThroughBackup() throws {
        let old: J = ["id": "old", "title": "散歩", "sets": ["weekday", "holiday"], "startTime": "08:30",
                      "category": "life", "duration": 20, "notificationMinutes": 5]
        var data = Payload.empty
        data["routines"] = [old]
        var restored = Payload.empty
        try Backup.prepare(Backup.export(data, groups: [.routines]), groups: [.routines]).apply(to: &restored)
        XCTAssertEqual(restored["routines"], [old])
        var bad = old
        bad["sets"] = ["unknown"]
        XCTAssertThrowsError(try Backup.prepare(["routines": [bad]], groups: [.routines]))
    }

    func testLegacyTimeIsNormalizedForDisplayWithoutMutatingTheSource() throws {
        let day = "2026-12-28"
        let old: J = ["id": "old", "title": "散歩", "sets": ["weekday", "holiday"], "startTime": "8:30",
                      "category": "life", "duration": 20, "notificationMinutes": 5]
        var data = Payload.empty
        data["routines"] = [old, ["id": "new", "title": "朝", "startTime": "10:00", "daysOfWeek": [1]]]
        data["dailyHistory"][day] = ["date": .string(day), "completedRoutineIds": [], "routineSnapshots": [old]]
        let rows = try Schedule.rows(data, on: day)
        let visible = RoutineRow.visible(rows, day: 1, category: nil, completed: [])
        XCTAssertEqual(visible.map(\.start), ["08:30", "10:00"])
        XCTAssertEqual(Set(rows.filter { $0.group == "old" }.map(\.day)), [1, 2, 3, 4, 5, 7])
        XCTAssertEqual(try InsightHistory.snapshotRows([old]).first?.start, "08:30")
        XCTAssertEqual(try NotificationSchedule.rules(data, on: day).first?.start, 510)
        XCTAssertTrue(Presets.valid(old))
        var restored = Payload.empty
        try Backup.prepare(Backup.export(data, groups: [.routines, .history]), groups: [.routines, .history]).apply(to: &restored)
        XCTAssertEqual(restored["routines"], data["routines"])
        XCTAssertEqual(restored["dailyHistory"], data["dailyHistory"])
        XCTAssertEqual(data["routines"].items.first?["startTime"], "8:30")
    }

    func testNotificationDelayBoundariesAcrossRoutinePresetAndReservation() throws {
        for delay: J in [-1, 0, 1, 2147483647, 2147483648, 0.5, "2"] {
            let row: J = ["id": "r", "title": "散歩", "category": "life", "duration": 10,
                          "daysOfWeek": [1], "startTime": "08:30", "notificationMinutes": delay]
            let file: J = ["routines": [row], "presets": [["id": "p", "name": "朝", "routineTemplates": [row]]]]
            let valid = [0, 1, 2147483647].contains(delay.int ?? -1)
            XCTAssertEqual(Presets.valid(row), valid)
            XCTAssertEqual((try? Backup.prepare(file, groups: [.routines])) != nil, valid)
            XCTAssertEqual((try? Backup.prepare(file, groups: [.presets])) != nil, valid)
            XCTAssertEqual((try? NotificationSchedule.rules(file, on: "2026-12-28")) != nil, valid)
        }
    }
}
