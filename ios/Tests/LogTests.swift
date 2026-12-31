import SwiftUI
import UIKit
import XCTest
@testable import DailyRoutine

final class LogTests: XCTestCase {
    @MainActor
    private func newStore(access: DailyStore.Access = .offline) async throws -> DailyStore {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        addTeardownBlock { try FileManager.default.removeItem(at: directory) }
        return try await DailyStore.open(uid: "logs", profiles: ProfileStore(directory: directory), access: access)
    }

    private let leapDayData: J = [
        "weightHistory": [
            "2024-02-28": ["id": "a", "date": "2024-02-28", "createdAt": "2024-02-28T15:00:00Z", "weight": 61],
            "2024-02-29": ["id": "b", "date": "2024-02-29", "createdAt": "2024-02-29T23:59:59.999Z",
                           "weight": 62.5, "extra": ["keep": true]]
        ],
        "mealHistory": [
            "2024-02-28": [["id": "a", "date": "2024-02-28", "createdAt": "2024-02-28T22:00:00Z"]],
            "2024-02-29": [["id": "b", "date": "2024-02-29", "createdAt": "2024-02-29T23:59:59.999Z",
                            "extra": ["keep": true]]],
            "2024-03-01": [["id": "c", "date": "2024-03-01", "createdAt": "2024-03-01T14:59:59.999Z"]]
        ]
    ]

    @MainActor
    func testReceiveAndRestoreShiftMorningRecordsOnceAndKeepOriginalSyncBaseline() async throws {
        let store = try await newStore()
        let source = try SyncRecord(data: leapDayData, lastModified: 1234, deviceID: "web")
        try await store.receive(source, expected: 0) { true }
        let saved = store.data
        let weight = saved["weightHistory"]
        XCTAssertNil(weight.fields["2024-02-28"])
        XCTAssertEqual(weight["2024-02-29"]["id"], "a")
        XCTAssertEqual(weight["2024-03-01"]["date"], "2024-03-01")
        XCTAssertEqual(weight["2024-03-01"]["extra"]["keep"], true)
        let meals = saved["mealHistory"]
        XCTAssertNil(meals.fields["2024-02-28"])
        XCTAssertEqual(meals["2024-02-29"].items.map { $0["id"] }, ["a"])
        XCTAssertEqual(meals["2024-03-01"].items.compactMap { $0["id"].string }.sorted(), ["b", "c"])
        XCTAssertEqual(meals["2024-03-01"].items.first { $0["id"] == "b" }?["extra"]["keep"], true)
        XCTAssertEqual(source.data, leapDayData)
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertEqual(store.sync.remoteTag, try RemoteRevision.tag(leapDayData))
        XCTAssertEqual(store.sync.remoteTime, 1234)
        XCTAssertEqual(store.sync.remoteDevice, "web")

        let entry = try SyncEntry(id: "old", source: source, months: [], matchingLatest: nil)
        try await store.edit { $0["mealHistory"] = [:] }
        try await store.restore(entry, expected: store.revision) { true }
        XCTAssertEqual(store.data, saved)
        XCTAssertFalse(store.hasLocalChanges)
        XCTAssertEqual(store.sync.remoteTag, try RemoteRevision.tag(leapDayData))
        let alreadyCorrected = try SyncRecord(data: saved, lastModified: 1235, deviceID: "phone")
        try await store.receive(alreadyCorrected, expected: store.revision) { true }
        XCTAssertEqual(store.data, saved)
        XCTAssertFalse(store.hasLocalChanges)
    }

    @MainActor
    func testMigrationLeavesBlockedChainsManualDatesNightAndUnreceivedFieldsIntact() async throws {
        let store = try await newStore()
        var blocked = leapDayData
        blocked["weightHistory"]["2024-03-01"] = ["id": "c", "createdAt": "2024-03-01T14:59:59Z", "weight": 51]
        blocked["mealHistory"]["2024-03-02"] = [
            ["id": "manual", "date": "2024-03-02", "createdAt": "2024-02-26T16:00:00Z"],
            ["id": "evening", "createdAt": "2024-03-02T14:59:59Z"],
            ["id": "noTime"], ["id": "broken", "createdAt": "bad"]
        ]
        try await store.edit { $0["weightHistory"] = self.leapDayData["weightHistory"] }
        XCTAssertEqual(store.data["weightHistory"], leapDayData["weightHistory"])
        let weekly = try SyncRecord(data: ["weeklyLogHistory": ["2024-02-26": ["content": "作業"]]],
                                    lastModified: 11, deviceID: "api")
        try await store.receive(weekly, expected: store.revision) { true }
        XCTAssertEqual(store.data["weightHistory"], leapDayData["weightHistory"])
        let source = try SyncRecord(data: blocked, lastModified: 12, deviceID: "web")
        try await store.receive(source, expected: store.revision) { true }
        XCTAssertEqual(store.data["weightHistory"], blocked["weightHistory"])
        XCTAssertEqual(store.data["mealHistory"]["2024-03-02"], blocked["mealHistory"]["2024-03-02"])
        XCTAssertEqual(store.data["weeklyLogHistory"], weekly.data["weeklyLogHistory"])
        XCTAssertEqual(store.data["mealHistory"]["2024-03-01"].items.count, 2)
    }
}

extension LogTests {
    private var januaryThird: Date { Date(timeIntervalSince1970: 1_798_945_200) } // 2027-01-03 12:00 JST

    func testMondayCalendarOmitsTrailingCellsAndShiftsFromMonthStart() {
        XCTAssertEqual(LogCalendar.monday("2027-01-03"), "2026-12-28")
        XCTAssertEqual(LogCalendar.monday("2027-01-04"), "2027-01-04")
        XCTAssertEqual(LogCalendar.shiftDay("2026-12-28", by: 7), "2027-01-04")
        XCTAssertEqual(LogCalendar.shiftMonth("2027-01", by: -1), "2026-12")
        let cells = LogCalendar.monthCells("2026-03")
        XCTAssertEqual(cells.count, 37)
        XCTAssertEqual(Array(cells.prefix(7)), [nil, nil, nil, nil, nil, nil, "2026-03-01"])
        XCTAssertEqual(cells.last, "2026-03-31")
        XCTAssertEqual(LogCalendar.monthCells("2024-02").last, "2024-02-29")
        XCTAssertEqual(LogCalendar.monthCells("2026-13"), [])
        XCTAssertNil(LogCalendar.monday("2026-02-29"))
    }

    func testLegacyJournalKeepsSiblingsAndUnknownFieldsAcrossAddMoveAndDelete() throws {
        let original: J = ["id": "a", "date": "2027-01-01", "title": "前", "content": "朝",
                           "createdAt": "2027-01-01T01:02:03Z", "updatedAt": "2027-01-01T01:02:03Z",
                           "unknown": ["old": true]]
        var data = Payload.empty
        data["journalHistory"]["2027-01-01"] = original
        let first = try XCTUnwrap(DailyRecords.entries(.journal, in: data).first)
        try DailyRecords.saveJournal(in: &data, day: "2027-01-01", title: "  ", content: "  昼 ", now: januaryThird)
        try DailyRecords.saveJournal(in: &data, day: "2027-01-02", title: " 次 ", content: "", now: januaryThird)
        let all = DailyRecords.entries(.journal, in: data)
        XCTAssertEqual(all.map { $0.value["title"] }, ["次", "無題", "前"])
        XCTAssertEqual(all.first { $0.day == "2027-01-01" }?.value["content"], "昼")
        try DailyRecords.saveJournal(in: &data, day: "2027-01-02", title: "変更", content: "朝", original: first, now: januaryThird)
        XCTAssertEqual(data["journalHistory"]["2027-01-01"].items.count, 1)
        XCTAssertEqual(data["journalHistory"]["2027-01-02"].items.count, 2)
        let moved = try XCTUnwrap(DailyRecords.entries(.journal, in: data).first { $0.id == "a" })
        XCTAssertEqual(moved.value["unknown"], ["old": true])
        XCTAssertEqual(moved.value["createdAt"], original["createdAt"])
        XCTAssertEqual(moved.value["date"], "2027-01-02")
        XCTAssertThrowsError(try DailyRecords.delete(first, in: &data))
        try DailyRecords.delete(moved, in: &data)
        XCTAssertEqual(data["journalHistory"]["2027-01-02"].items.first?["title"], "次")
        try DailyRecords.delete(try XCTUnwrap(all.first { $0.day == "2027-01-01" }), in: &data)
        XCTAssertNil(data["journalHistory"].fields["2027-01-01"])
    }

    func testJournalChecksOnlyNewAndChangedDatesAndLocksDayOnFirstInput() throws {
        var data = Payload.empty
        let newYear = Date(timeIntervalSince1970: 1_798_729_200) // 2027-01-01 00:00 JST
        var draft = JournalDraft(original: nil)
        draft.begin(at: newYear.addingTimeInterval(-1))
        draft.begin(at: newYear)
        draft.content = "年越し"
        try draft.save(in: &data, now: newYear)
        XCTAssertEqual(data["journalHistory"]["2026-12-31"].items.first?["content"], "年越し")
        for invalid in ["", "2026-02-29", "1899-12-31", "2027-01-02"] {
            XCTAssertThrowsError(try DailyRecords.saveJournal(in: &data, day: invalid, title: "日記", content: "", now: newYear))
        }
        XCTAssertThrowsError(try DailyRecords.saveJournal(in: &data, day: "2027-01-01", title: " ", content: "\n", now: newYear))
        data["journalHistory"]["2027-01-03"] = ["id": "old", "date": "2027-01-03", "title": "未来"]
        let old = try XCTUnwrap(DailyRecords.entries(.journal, in: data).first)
        try DailyRecords.saveJournal(in: &data, day: "2027-01-03", title: "直す", content: "", original: old, now: newYear)
        XCTAssertEqual(data["journalHistory"]["2027-01-03"].items.first?["title"], "直す")
    }

    func testWeeklyLogPreservesFormattingAndPreventsFutureWeekOrConcurrentOverwrite() throws {
        var data = Payload.empty
        let monday = "2026-12-28"
        try DailyRecords.saveWeekly(in: &data, monday: monday, content: "  成果\n  課題", now: januaryThird)
        let entry = try XCTUnwrap(DailyRecords.entries(.weekly, in: data).first)
        XCTAssertEqual(entry.value["content"], "  成果\n  課題")
        XCTAssertEqual(entry.value["weekStart"], "2026-12-28")
        XCTAssertNil(entry.value.fields["date"])
        XCTAssertThrowsError(try DailyRecords.saveWeekly(in: &data, monday: "2027-01-04", content: "未来", now: januaryThird))
        XCTAssertThrowsError(try DailyRecords.saveWeekly(in: &data, monday: "2027-01-03", content: "日", now: januaryThird))
        XCTAssertThrowsError(try DailyRecords.saveWeekly(in: &data, monday: monday, content: " \n", original: entry, now: januaryThird))
        XCTAssertThrowsError(try DailyRecords.saveWeekly(in: &data, monday: monday, content: "別", now: januaryThird))
        try DailyRecords.saveWeekly(in: &data, monday: monday, content: "追記", original: entry, now: januaryThird)
        let edited = try XCTUnwrap(DailyRecords.entries(.weekly, in: data).first)
        XCTAssertEqual(edited.id, entry.id)
        XCTAssertEqual(edited.value["createdAt"], entry.value["createdAt"])
        XCTAssertThrowsError(try DailyRecords.delete(entry, in: &data))
        try DailyRecords.delete(edited, in: &data)
        XCTAssertEqual(data["weeklyLogHistory"], [:])
    }

    func testWeightUsesActionDayAcrossMidnightUnlessEditingHistoryAndComparesAcrossGaps() throws {
        var data = Payload.empty
        let midnight = Date(timeIntervalSince1970: 1_798_729_200)
        var newWeight = WeightDraft(original: nil)
        newWeight.weight = " ６６．８ "
        newWeight.notes = " 朝 "
        try newWeight.save(in: &data, now: midnight.addingTimeInterval(-1))
        let old = try XCTUnwrap(DailyRecords.entries(.weight, in: data).first)
        XCTAssertEqual(old.day, "2026-12-31")
        XCTAssertEqual(old.value["notes"], "朝")
        var today = WeightDraft(original: old, followsToday: true)
        today.weight = "65.3"
        today.notes = " "
        try today.save(in: &data, now: midnight)
        XCTAssertEqual(data["weightHistory"]["2026-12-31"], old.value)
        XCTAssertNil(data["weightHistory"]["2027-01-01"].fields["notes"])
        XCTAssertThrowsError(try today.save(in: &data, now: midnight))
        let current = try XCTUnwrap(DailyRecords.entries(.weight, in: data).first)
        try DailyRecords.delete(current, in: &data)
        try today.save(in: &data, now: januaryThird)
        var historical = WeightDraft(original: old)
        historical.weight = "67.8"
        try historical.save(in: &data, now: januaryThird)
        XCTAssertEqual(data["weightHistory"]["2026-12-31"]["id"], old.value["id"])
        XCTAssertThrowsError(try historical.save(in: &data, now: januaryThird))
        let points = WeightPoint.series(in: data)
        XCTAssertEqual(points.map(\.day), ["2027-01-03", "2026-12-31"])
        XCTAssertEqual(points.first?.change, -2.5)
        XCTAssertNil(points.last?.change)
    }

    func testWeightRejectsInvalidOrNonFiniteNumbersAndRetainsOtherData() {
        var data = Payload.empty
        for input in ["", " ", "0", "-1", "1kg", "2.3.4", "NaN", "Infinity", "1e400", "0x45"] {
            var draft = WeightDraft(original: nil)
            draft.weight = input
            XCTAssertThrowsError(try draft.save(in: &data, now: januaryThird), input)
        }
        XCTAssertEqual(data, Payload.empty)
    }

    func testMealsValidateTimeUseSaveDayAndRetainPhotoAndOtherMetadata() throws {
        var data = Payload.empty
        let midnight = Date(timeIntervalSince1970: 1_798_729_200)
        var meal = MealDraft(original: nil, now: midnight.addingTimeInterval(-1))
        XCTAssertEqual(meal.time, "23:59")
        meal.description = "  ご飯 "
        meal.notes = " 家 "
        meal.calories = "320"
        try meal.save(in: &data, now: midnight)
        let first = try XCTUnwrap(DailyRecords.entries(.meal, in: data).first)
        XCTAssertEqual(first.day, "2027-01-01")
        XCTAssertEqual(first.value["description"], "ご飯")
        XCTAssertEqual(first.value["notes"], "家")
        var saved = first.value
        saved["photo"] = "old"
        saved["extra"] = ["keep": true]
        data["mealHistory"]["2027-01-01"] = [saved]
        let latest = try XCTUnwrap(DailyRecords.entries(.meal, in: data).first)
        meal.time = "12:31"
        meal.type = "lunch"
        meal.description = "麺"
        try meal.save(in: &data, now: midnight)
        var edit = MealDraft(original: latest, now: januaryThird)
        edit.time = "08:15"
        edit.notes = ""
        try edit.save(in: &data, now: januaryThird)
        let result = DailyRecords.entries(.meal, in: data)
        XCTAssertEqual(result.map { $0.value["description"] }, ["麺", "ご飯"])
        XCTAssertEqual(result.last?.value["extra"], ["keep": true])
        XCTAssertEqual(result.last?.value["photo"], "old")
        XCTAssertEqual(result.last?.value["calories"], 320)
        XCTAssertNil(result.last?.value.fields["notes"])
        XCTAssertThrowsError(try DailyRecords.delete(latest, in: &data))
        for invalid in ["", "24:00", "12:60", "7:05", "00:00:00"] {
            meal.time = invalid
            XCTAssertThrowsError(try meal.save(in: &data, now: januaryThird))
        }
        meal.time = "00:00"
        meal.type = "midnight"
        XCTAssertThrowsError(try meal.save(in: &data, now: januaryThird))
        meal.type = "snack"
        meal.description = " "
        XCTAssertThrowsError(try meal.save(in: &data, now: januaryThird))
        XCTAssertEqual(data["mealHistory"].fields.count, 1)
    }
}

extension LogTests {
    private var benchID: String { "workout-default-strength-bench-press" }

    func testExerciseDefaultsAreReadOnlyAndStoredChangesKeepWebIDsAndOrder() throws {
        var data = Payload.empty
        let options = WorkoutExercises.merged(data["workoutExercises"].items)
        XCTAssertEqual(options.count, 24)
        XCTAssertEqual(options.filter { $0["label"] == "strength" }.count, 16)
        XCTAssertEqual(Set(options.compactMap { $0["id"].string }).count, 24)
        let bench = try XCTUnwrap(options.first)
        XCTAssertEqual(bench["id"], "workout-default-strength-bench-press")
        XCTAssertEqual(bench["createdAt"], "1970-01-01T00:00:00.000Z")
        XCTAssertEqual(options.last?["id"], "workout-default-running-stair-climber")
        XCTAssertEqual(data["workoutExercises"], [])
        try WorkoutExercises.save(in: &data, label: "strength", name: " 胸 ", previous: bench, now: januaryThird)
        let edits = data["workoutExercises"].items
        XCTAssertEqual(edits.count, 1)
        let renamed = try XCTUnwrap(WorkoutExercises.merged(edits).first)
        XCTAssertEqual(renamed["id"], bench["id"])
        XCTAssertEqual(renamed["name"], "胸")
        XCTAssertThrowsError(try WorkoutExercises.remove(in: &data, target: bench, now: januaryThird))
        try WorkoutExercises.remove(in: &data, target: renamed, now: januaryThird)
        XCTAssertEqual(data["workoutExercises"].items.first?["deleted"], true)
        XCTAssertFalse(WorkoutExercises.merged(data["workoutExercises"].items).contains { $0["id"] == bench["id"] })
        try WorkoutExercises.save(in: &data, label: "strength", name: "ベンチプレス", now: januaryThird)
        let added = try XCTUnwrap(WorkoutExercises.merged(data["workoutExercises"].items).first)
        XCTAssertNotEqual(added["id"], bench["id"])
        try WorkoutExercises.remove(in: &data, target: added, now: januaryThird)
        XCTAssertEqual(data["workoutExercises"].items.count, 1)
    }

    func testImportedCustomNameShadowsOnlySameLabelAndTombstoneSurvivesRenameOrRemoval() throws {
        let custom: J = ["id": "my", "label": "strength", "name": "スクワット", "future": true]
        let run: J = ["id": "another", "label": "running", "name": "スクワット"]
        for rename in [true, false] {
            var data = Payload.empty
            data["workoutExercises"] = [custom, run]
            let options = WorkoutExercises.merged(data["workoutExercises"].items)
            XCTAssertEqual(options.filter { $0["name"] == "スクワット" }, [custom, run])
            if rename {
                try WorkoutExercises.save(in: &data, label: "strength", name: "新", previous: custom, now: januaryThird)
                XCTAssertEqual(data["workoutExercises"].items.first?["future"], true)
            } else {
                try WorkoutExercises.remove(in: &data, target: custom, now: januaryThird)
            }
            let next = data["workoutExercises"].items
            XCTAssertEqual(next.first { $0["id"] == "workout-default-strength-squat" }?["deleted"], true)
            XCTAssertEqual(WorkoutExercises.merged(next).filter { $0["name"] == "スクワット" }, [run])
        }
    }

    func testExerciseNamesAreTrimmedUniquePerLabelAndLimitedByUTF16() throws {
        var data = Payload.empty
        for name in ["\n ", " スクワット ", String(repeating: "😀", count: 51)] {
            XCTAssertThrowsError(try WorkoutExercises.save(in: &data, label: "strength", name: name, now: januaryThird))
        }
        try WorkoutExercises.save(in: &data, label: "running", name: " スクワット ", now: januaryThird)
        try WorkoutExercises.save(in: &data, label: "running", name: String(repeating: "😀", count: 50), now: januaryThird)
        XCTAssertEqual(data["workoutExercises"].items.count, 2)
        XCTAssertEqual(data["workoutExercises"].items.first?["name"], "スクワット")
    }

    func testWorkoutValidationPreservesFractionalWeightRepsAndSetsAndSeparatesRunningFields() throws {
        let options = WorkoutExercises.merged([])
        var input = WorkoutInput(date: "2024-02-29", label: "strength", exerciseId: benchID,
                                 weightKg: "0.5", reps: "1.5", sets: "2.5", caloriesBurned: "300")
        XCTAssertEqual(try input.validated(exercises: options), [
            "date": "2024-02-29", "label": "strength", "exerciseId": .string(benchID),
            "exerciseName": "ベンチプレス", "weightKg": 0.5, "reps": 1.5, "sets": 2.5
        ])
        input.sets = " "
        XCTAssertNil(try input.validated(exercises: options).fields["sets"])
        for invalid in ["0", "-1", "bad", "Infinity", "1e400"] {
            var bad = input
            bad.weightKg = invalid
            XCTAssertThrowsError(try bad.validated(exercises: options))
            bad = input
            bad.reps = invalid
            XCTAssertThrowsError(try bad.validated(exercises: options))
            bad = input
            bad.sets = invalid
            XCTAssertThrowsError(try bad.validated(exercises: options))
        }
        input.label = "running"
        XCTAssertThrowsError(try input.validated(exercises: options))
        input.exerciseId = "workout-default-running-jogging"
        XCTAssertEqual(try input.validated(exercises: options), [
            "date": "2024-02-29", "label": "running", "exerciseId": "workout-default-running-jogging",
            "exerciseName": "ジョギング", "caloriesBurned": 300
        ])
        input.date = "2026-02-29"
        XCTAssertThrowsError(try input.validated(exercises: options))
        input.date = "2026-02-28"
        input.caloriesBurned = "0"
        XCTAssertThrowsError(try input.validated(exercises: options))
    }

    func testWorkoutRevalidatesSelectedNameButHistoricalNameSurvivesRenameDeletionAndDateMove() throws {
        var data = Payload.empty
        let bench = try XCTUnwrap(WorkoutExercises.merged([]).first)
        var form = WorkoutDraft(original: nil, today: "2027-01-03")
        form.select(bench)
        form.input.weightKg = "30.5"
        form.input.reps = "10"
        try form.save(in: &data, now: januaryThird)
        let saved = try XCTUnwrap(DailyRecords.entries(.workout, in: data).first)
        XCTAssertEqual(saved.value["sets"], 1)
        XCTAssertEqual(saved.value["exerciseId"], .string(benchID))
        XCTAssertEqual(data["workoutExercises"], [])
        try WorkoutExercises.save(in: &data, label: "strength", name: "変更", previous: bench, now: januaryThird)
        XCTAssertThrowsError(try form.save(in: &data, now: januaryThird))
        let renamed = try XCTUnwrap(WorkoutExercises.merged(data["workoutExercises"].items).first)
        try WorkoutExercises.remove(in: &data, target: renamed, now: januaryThird)
        var edit = WorkoutDraft(original: saved, today: "2027-01-03")
        edit.input.date = "2026-12-31"
        edit.input.sets = ""
        try edit.save(in: &data, now: januaryThird)
        XCTAssertNil(data["workoutRecordHistory"].fields["2027-01-03"])
        let moved = try XCTUnwrap(DailyRecords.entries(.workout, in: data).first)
        XCTAssertEqual(moved.value["exerciseName"], "ベンチプレス")
        XCTAssertEqual(moved.value["exerciseId"], .string(benchID))
        XCTAssertNil(moved.value.fields["sets"])
        try DailyRecords.delete(moved, in: &data)
        XCTAssertEqual(data["workoutRecordHistory"], [:])
    }

    func testWorkoutCanEditOldRunningRecordWithoutInventingAnExerciseID() throws {
        var data = Payload.empty
        data["workoutRecordHistory"]["2027-01-01"] = [[
            "id": "run", "exerciseName": "走る", "label": "running", "caloriesBurned": 500, "extra": "keep"
        ]]
        let old = try XCTUnwrap(DailyRecords.entries(.workout, in: data).first)
        var edit = WorkoutDraft(original: old, today: "2027-01-03")
        edit.input.caloriesBurned = "521.5"
        try edit.save(in: &data, now: januaryThird)
        let value = try XCTUnwrap(data["workoutRecordHistory"]["2027-01-01"].items.first)
        XCTAssertEqual(value["caloriesBurned"], 521.5)
        XCTAssertEqual(value["extra"], "keep")
        XCTAssertNil(value.fields["exerciseId"])
    }
}

extension LogTests {
    func testPhotoMatchingUsesFirstIDAndResponseOrderAndOnlyOffersFiveDistinctSentCandidates() throws {
        let a: J = ["id": "a", "name": "腕", "label": "strength"]
        let b: J = ["id": "b", "name": "脚", "label": "strength"]
        let renamed: J = ["id": "a", "name": "別名", "label": "strength"]
        XCTAssertEqual(WorkoutPhoto.matches([a, b, renamed], ids: ["b", "gone", "a", "b"]), [b, a, b])
        let options = [a, b] + (0...5).map { index -> J in
            ["id": .string(String(index)), "name": .string("候補\(index)"), "label": "strength"]
        }
        let sent = PhotoPurpose.workout(Array(options.dropLast())).options
        var form = WorkoutDraft(original: nil, today: "2027-01-03")
        try form.identify(["exerciseIds": ["5", "b", "b", "0", "1", "2", "3", "4"]], sent: sent,
                          current: options, generation: form.generation)
        XCTAssertEqual(form.candidates?.map { $0["id"] }, ["b", "0", "1", "2", "3"])
        XCTAssertEqual(form.input.exerciseId, "")
        try form.identify(["exerciseIds": ["a"]], sent: sent, current: options, generation: form.generation)
        XCTAssertEqual(form.input.exerciseId, "a")
        XCTAssertEqual(form.selected, a)
        XCTAssertThrowsError(try form.identify(["exerciseIds": ["a"]], sent: sent, current: [renamed],
                                               generation: form.generation))
        XCTAssertThrowsError(try form.identify(["exerciseIds": [1]], sent: sent, current: options,
                                               generation: form.generation))
        try form.identify(["exerciseIds": ["unknown"]], sent: sent, current: options, generation: form.generation)
        XCTAssertEqual(form.candidates, [])
    }

    func testManualSelectionLabelChangeAndSaveIgnoreLatePhotoWithoutChangingInputs() throws {
        var form = WorkoutDraft(original: nil, today: "2027-01-03")
        let options = WorkoutExercises.merged([]).filter { $0["label"] == "strength" }
        let sent = PhotoPurpose.workout(options).options
        let request = form.generation
        form.select(options[1])
        try form.identify(["exerciseIds": [.string(benchID)]], sent: sent, current: options, generation: request)
        XCTAssertEqual(form.selected, options[1])
        let nextRequest = form.generation
        form.changeLabel("running")
        try form.identify(["exerciseIds": [.string(benchID)]], sent: sent, current: options, generation: nextRequest)
        XCTAssertNil(form.selected)
        XCTAssertNil(form.candidates)
        let last = form.generation
        form.cancelPhoto()
        try form.identify(["exerciseIds": [.string(benchID)]], sent: sent, current: options, generation: last)
        XCTAssertNil(form.selected)
    }

    @MainActor
    func testWorkoutPhotoFlowUsesRealContractWithoutNetworkRejectsFailureAndLateCancel() async throws {
        let store = try await newStore(access: .firebase)
        let bytes = UIGraphicsImageRenderer(size: CGSize(width: 36, height: 36)).pngData { context in
            context.fill(CGRect(x: 0, y: 0, width: 36, height: 36))
        }
        let exercises: [J] = [["id": "bench", "name": "ベンチ", "label": "strength", "private": "omit"]]
        let purpose = PhotoPurpose.workout(exercises)
        let flow = PhotoFlow()
        for path in ["failed", "cancel", "success"] {
            var draft = WorkoutDraft(original: nil, today: "2027-01-03")
            let request = PhotoRequest(verify: { _ in
                CloudCredentials(idToken: "test", appCheck: "test", expires: .distantFuture)
            }, send: { operation, payload, _, _ in
                XCTAssertEqual(operation.rawValue, "identifyWorkoutExercise")
                XCTAssertEqual(payload["exercises"], [["id": "bench", "name": "ベンチ"]])
                if path == "failed" { throw PhotoServiceError.limit }
                if path == "cancel" { flow.cancel() }
                return ["exerciseIds": ["bench"]]
            })
            await flow.select(store: store) { bytes }.value
            let token = draft.generation
            let task = try XCTUnwrap(flow.confirm(purpose, request: request, store: store) { answer, sent, jpeg in
                XCTAssertNil(jpeg)
                try draft.identify(answer, sent: sent, current: exercises, generation: token)
            })
            await task.value
            XCTAssertEqual(draft.input.exerciseId, path == "success" ? "bench" : "")
            XCTAssertEqual(flow.issue == nil, path == "success")
            XCTAssertNil(flow.jpeg)
            XCTAssertFalse(flow.busy)
            XCTAssertFalse(store.hasLocalChanges)
        }
    }
}

extension LogTests {
    func testJapaneseReadoutAndTrendUseJSTAndPreviousMeasurement() {
        XCTAssertEqual(LogText.day("2027-01-03"), "2027年1月3日（日）")
        XCTAssertEqual(LogText.timestamp("2026-12-31T15:03:04.000Z"), "2027年1月1日（金） 00:03")
        XCTAssertEqual(LogText.change(1.23), "+1.2 kg")
        XCTAssertEqual(LogText.change(-0.004), "0.0 kg")
        XCTAssertEqual(LogText.change(-1.27), "-1.3 kg")
        let data: J = ["weightHistory": [
            "2026-12-29": ["id": "old", "weight": 61.5],
            "2026-12-31": ["id": "middle", "weight": 60],
            "2027-01-03": ["id": "latest", "weight": 63]
        ]]
        let trend = WeightTrend(points: WeightPoint.series(in: data), count: 2)
        XCTAssertEqual(trend.points.map(\.day), ["2026-12-31", "2027-01-03"])
        XCTAssertEqual(trend.low, 60)
        XCTAssertEqual(trend.high, 63)
        XCTAssertEqual(trend.average, 61.5)
        XCTAssertEqual(trend.change, 3)
    }

    @MainActor
    func testLifeLogScreensOpenWithoutWritingOrContactingCloud() async throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let store = try await newStore(access: .localOnly)
        let session = SessionController(localDirectory: .temporaryDirectory.appending(path: UUID().uuidString))
        store.refreshClock(januaryThird)
        XCTAssertFalse(store.canUseCloud)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        func display<V: View>(_ view: V, _ name: String, compact: Bool = false) async throws {
            let before = store.data
            let revision = store.revision
            let screen = view.environment(store).environment(session).environment(AppNavigation())
                .environment(\.calendar, JST.calendar).environment(\.timeZone, JST.calendar.timeZone)
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.dynamicTypeSize, compact ? .accessibility1 : .large)
                .preferredColorScheme(compact ? .dark : .light)
                .frame(width: compact ? 320 : nil, height: compact ? 720 : nil)
            window.rootViewController = UIHostingController(rootView: screen)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(100))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let proof = XCTAttachment(image: image)
            proof.name = "logs-" + name
            proof.lifetime = .keepAlways
            add(proof)
            XCTAssertEqual(store.data, before)
            XCTAssertEqual(store.revision, revision)
        }
        try await display(NavigationStack { ExercisesView() }, "defaults")
        try await display(NavigationStack { JournalView() }, "empty")
        XCTAssertFalse(store.hasLocalChanges)
        try await store.edit { data in
            try DailyRecords.saveJournal(in: &data, day: "2027-01-03", title: "新年", content: "初詣に行った。", now: self.januaryThird)
            try DailyRecords.saveJournal(in: &data, day: "2026-12-23", title: "散歩", content: "公園", now: self.januaryThird)
            try DailyRecords.saveWeekly(in: &data, monday: "2026-12-28", content: "仕事納めと年度の振り返り", now: self.januaryThird)
            var meal = MealDraft(original: nil, now: self.januaryThird)
            meal.description = "焼き魚と味噌汁"
            meal.notes = "自宅"
            meal.calories = "521"
            meal.type = "lunch"
            try meal.save(in: &data, now: self.januaryThird)
            for offset in 0..<10 {
                var weight = WeightDraft(original: nil)
                weight.weight = String(60 + Double(offset % 4) * 0.3)
                try weight.save(in: &data, now: self.januaryThird.addingTimeInterval(-86400 * Double(offset)))
            }
            var workout = WorkoutDraft(original: nil, today: "2027-01-03")
            workout.select(WorkoutExercises.merged([]).first)
            workout.input.weightKg = "45.5"
            workout.input.reps = "8"
            try workout.save(in: &data, now: self.januaryThird)
        }
        try await display(NavigationStack { JournalView() }, "journal")
        try await display(NavigationStack { WeeklyLogView() }, "weekly")
        try await display(NavigationStack { MealView() }, "meal")
        try await display(NavigationStack { WeightView() }, "weight")
        try await display(NavigationStack { WorkoutView() }, "workout")
        try await display(NavigationStack { ExercisesView() }, "exercise-narrow", compact: true)
        try await display(NavigationStack { WeeklyLogView() }, "weekly-narrow", compact: true)
        try await display(NavigationStack { WeightView() }, "weight-narrow", compact: true)
        try await display(JournalEditor(initial: JournalDraft(original: nil)) { _ in }, "add-journal")
        try await display(MealEditor(initial: MealDraft(original: nil, now: januaryThird)), "add-meal")
        try await display(WeightEditor(initial: WeightDraft(original: nil)), "add-weight", compact: true)
        try await display(WorkoutEditor(initial: WorkoutDraft(original: nil, today: "2027-01-03")), "add-workout")
        try await display(WorkoutEditor(initial: WorkoutDraft(original: nil, today: "2027-01-03")), "add-narrow", compact: true)
        try await store.edit {
            $0["weightHistory"]["2027-01-03"] = ["id": "bad", "weight": 0, "unknown": 31]
            $0["weightHistory"]["2027-02-30"] = ["id": "invalid-day", "weight": 57]
        }
        try await display(NavigationStack { WeightView() }, "corrupt-weight")
        try await display(NavigationStack { WeightView() }, "corrupt-weight-narrow", compact: true)
    }
}

extension LogTests {
    func testOnlyCompleteISOInstantsMoveAndPartialImportLeavesMalformedDestinationsIntact() {
        let early: J = ["id": "a", "date": "2026-12-31", "createdAt": "2027-01-01T08:59:59+09:00"]
        let old: J = ["weightHistory": ["2026-12-31": early, "2027-01-01": .null],
                      "mealHistory": ["2026-12-31": [early], "2027-01-01": "broken"]]
        let result = LogDateMigration.corrected(old)
        XCTAssertEqual(result["weightHistory"]["2027-01-01"]["id"], "a")
        XCTAssertEqual(result["mealHistory"], old["mealHistory"])
        XCTAssertNil(result.fields["journalHistory"])
        XCTAssertEqual(LogDateMigration.corrected(result), result)
        for invalid in ["2026-12-31T15:00:00Ztrailing", "2026-12-31T15:99:00Z",
                        "2026-12-31T15:00:00", "2026-12-31T15:00:00+99:00"] {
            let data: J = ["weightHistory": ["2026-12-31": ["id": "night", "createdAt": .string(invalid)]]]
            XCTAssertEqual(LogDateMigration.corrected(data), data, invalid)
        }
    }

    func testMealMigrationSplitsMixedDayOnceAndKeepsDestinationOrderAndFields() {
        let early: J = ["id": "a", "date": "2026-12-31", "createdAt": "2026-12-31T15:00:00.000Z",
                        "photo": "keep", "calories": 321, "extension": ["a": false]]
        let second: J = ["id": "b", "date": "2026-12-31", "createdAt": "2026-12-31T21:45:03.004Z"]
        let stay: J = ["id": "stay", "date": "2026-12-31", "createdAt": "2026-12-31T14:59:59.999Z"]
        let history: J = ["mealHistory": ["2026-12-31": [early, stay, second], "2027-01-01": [["id": "old"]]]]
        let result = LogDateMigration.corrected(history)
        XCTAssertEqual(result["mealHistory"]["2026-12-31"], [stay])
        let combined = result["mealHistory"]["2027-01-01"].items
        XCTAssertEqual(combined.map { $0["id"] }, ["old", "a", "b"])
        let moved = combined.first { $0["id"] == "a" }
        XCTAssertEqual(moved?["extension"], ["a": false])
        XCTAssertEqual(moved?["photo"], "keep")
        XCTAssertEqual(moved?["calories"], 321)
        XCTAssertEqual(moved?["date"], "2027-01-01")
        XCTAssertEqual(LogDateMigration.corrected(result), result)
    }

    func testDuplicateOrStaleRowsCannotBeMovedOrDeletedAndUnrelatedEditsAreKept() throws {
        let row: J = ["id": "same", "title": "元", "content": "空白", "updatedAt": "2027-01-01T01:00:00Z"]
        let other: J = ["id": "other", "title": "別の記録"]
        var data = Payload.empty
        data["journalHistory"]["2027-01-01"] = [row]
        let ref = try XCTUnwrap(DailyRecords.entries(.journal, in: data).first)
        for collision: J in [[row, row], [["id": "same", "title": "同期後", "updatedAt": "2027-01-01T01:00:00Z"]]] {
            data["journalHistory"]["2027-01-01"] = collision
            let before = data
            XCTAssertThrowsError(try DailyRecords.saveJournal(in: &data, day: "2027-01-02", title: "訂正", content: "",
                                                               original: ref, now: januaryThird))
            XCTAssertThrowsError(try DailyRecords.delete(ref, in: &data))
            XCTAssertEqual(data, before)
        }
        data["journalHistory"]["2027-01-01"] = [row, other]
        data["journalHistory"]["2027-01-02"] = [row]
        let conflict = data
        XCTAssertThrowsError(try DailyRecords.saveJournal(in: &data, day: "2027-01-02", title: "追記", content: "",
                                                           original: ref, now: januaryThird))
        XCTAssertEqual(data, conflict)
        try DailyRecords.saveJournal(in: &data, day: "2027-01-03", title: "訂正", content: "", original: ref, now: januaryThird)
        XCTAssertEqual(data["journalHistory"]["2027-01-01"], [other])
        XCTAssertEqual(data["journalHistory"]["2027-01-02"], [row])
    }

    func testWeightAndMealUpdatesDoNotChangeUnrelatedRecordsOrConvertLocalOldDays() throws {
        var data = Payload.empty
        let record: J = ["date": "2027-01-01", "id": "x", "unknown": 2, "weight": 62.4,
                         "createdAt": "2027-01-01T20:00:00Z"]
        data["weightHistory"]["2027-01-01"] = record
        var edit = WeightDraft(original: try XCTUnwrap(DailyRecords.entries(.weight, in: data).first))
        edit.notes = "体調良好"
        try edit.save(in: &data, now: januaryThird)
        XCTAssertEqual(data["weightHistory"]["2027-01-01"]["unknown"], 2)
        XCTAssertEqual(data["weightHistory"]["2027-01-01"]["createdAt"], record["createdAt"])
        XCTAssertNil(data["weightHistory"].fields["2027-01-02"])
        let before = data
        var meal = MealDraft(original: nil, now: januaryThird)
        meal.description = "パン"
        for invalid in ["-1", "NaN", "Infinity", "1e400"] {
            meal.calories = invalid
            XCTAssertThrowsError(try meal.save(in: &data, now: januaryThird))
            XCTAssertEqual(data, before)
        }
    }
}

extension LogTests {
    func testSelectingRenamedSameIDKeepsOriginalWorkoutNameButAnotherIDRelinksIt() throws {
        var data = Payload.empty
        let bench = try XCTUnwrap(WorkoutExercises.merged([]).first)
        data["workoutRecordHistory"]["2027-01-01"] = [[
            "id": "a", "exerciseId": bench["id"], "exerciseName": "ベンチプレス", "label": "strength",
            "weightKg": 60, "reps": 4.5, "sets": 2.5, "date": "2027-01-01"
        ]]
        let original = try XCTUnwrap(DailyRecords.entries(.workout, in: data).first)
        try WorkoutExercises.save(in: &data, label: "strength", name: "胸", previous: bench, now: januaryThird)
        let options = WorkoutExercises.merged(data["workoutExercises"].items)
        var edit = WorkoutDraft(original: original, today: "2027-01-03")
        edit.select(try XCTUnwrap(options.first { $0["id"] == bench["id"] }))
        edit.input.weightKg = "62.5"
        try edit.save(in: &data, now: januaryThird)
        let kept = try XCTUnwrap(DailyRecords.entries(.workout, in: data).first)
        XCTAssertEqual(kept.value["exerciseName"], "ベンチプレス")
        XCTAssertEqual(kept.value["reps"], 4.5)
        XCTAssertEqual(kept.value["sets"], 2.5)
        var relink = WorkoutDraft(original: kept, today: "2027-01-03")
        relink.select(try XCTUnwrap(options.first { $0["id"] == "workout-default-strength-squat" }))
        try relink.save(in: &data, now: januaryThird)
        let linked = try XCTUnwrap(DailyRecords.entries(.workout, in: data).first)
        XCTAssertEqual(linked.value["exerciseName"], "スクワット")
        XCTAssertEqual(linked.value["exerciseId"], "workout-default-strength-squat")
    }

    @MainActor
    func testLateStoreConflictLeavesRecordAndDraftIntactForRetry() async throws {
        let root = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: root) }
        let profiles = ProfileStore(directory: root)
        let owner = try await DailyStore.open(uid: "a", profiles: profiles)
        try await owner.edit {
            try DailyRecords.saveWeekly(in: &$0, monday: "2026-12-28", content: "元", now: self.januaryThird)
        }
        let other = try await DailyStore.open(uid: "a", profiles: profiles)
        let original = try XCTUnwrap(DailyRecords.entries(.weekly, in: owner.data).first)
        let revision = owner.revision
        try await other.edit {
            try DailyRecords.saveWeekly(in: &$0, monday: "2026-12-28", content: "更新", original: original, now: self.januaryThird)
        }
        var draft = JournalDraft(original: nil)
        draft.content = "書きかけ"
        do {
            let values = draft
            try await owner.edit { try values.save(in: &$0, now: self.januaryThird) }
            XCTFail("古いファイルの内容で保存された")
        } catch ProfileError.conflict {}
        XCTAssertEqual(owner.revision, revision)
        XCTAssertEqual(owner.data["journalHistory"], [:])
        let reopened = try await DailyStore.open(uid: "a", profiles: profiles)
        XCTAssertEqual(reopened.data["weeklyLogHistory"]["2026-12-28"]["content"], "更新")
        let values = draft
        try await reopened.edit { try values.save(in: &$0, now: self.januaryThird) }
        XCTAssertEqual(reopened.data["journalHistory"]["2027-01-03"].items.first?["content"], "書きかけ")
        XCTAssertEqual(reopened.data["weeklyLogHistory"]["2026-12-28"]["content"], "更新")
    }
}

extension LogTests {
    @MainActor
    func testRetakingWorkoutPhotoDropsOldResultDuringLoadingAndAfterCancellationOrFailure() async throws {
        let store = try await newStore(access: .firebase)
        let exercises: [J] = [
            ["id": "manual", "name": "手で選んだ種目", "label": "strength"],
            ["id": "a", "name": "腕", "label": "strength"],
            ["id": "b", "name": "脚", "label": "strength"]
        ]
        let purpose = PhotoPurpose.workout(exercises)
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 24, height: 24))
        let first = renderer.pngData { context in context.fill(CGRect(x: 0, y: 0, width: 24, height: 24)) }
        let second = renderer.pngData { context in context.fill(CGRect(x: 0, y: 0, width: 10, height: 10)) }

        for cancel in [false, true] {
            var draft = WorkoutDraft(original: nil, today: "2027-01-03")
            draft.select(exercises[0])
            let flow = PhotoFlow(onSelectionStart: { draft.beginPhoto() })
            var sentCount = 0
            let request = PhotoRequest(verify: { _ in
                CloudCredentials(idToken: "test", appCheck: "test", expires: .distantFuture)
            }, send: { _, _, _, _ in
                sentCount += 1
                if sentCount == 1 { return ["exerciseIds": cancel ? ["a"] : ["a", "b"]] }
                if cancel {
                    flow.cancel()
                    return ["exerciseIds": ["b"]]
                }
                throw PhotoServiceError.failed
            })
            let generation = draft.generation
            let receive: @MainActor (J, [J], Data?) throws -> Void = { result, sent, _ in
                try draft.identify(result, sent: sent, current: exercises, generation: generation)
            }
            await flow.select(store: store) { first }.value
            let firstUpload = try XCTUnwrap(flow.confirm(purpose, request: request, store: store, receive: receive))
            await firstUpload.value
            XCTAssertEqual(draft.candidates?.count, cancel ? 1 : 2)
            let next = flow.select(store: store) { second }
            XCTAssertNil(draft.candidates, "写真の読み込み時に旧候補と判定ラベルを消す")
            await next.value
            XCTAssertEqual(flow.stage, .preview)
            XCTAssertEqual(sentCount, 1)
            let secondUpload = try XCTUnwrap(flow.confirm(purpose, request: request, store: store, receive: receive))
            XCTAssertNil(draft.candidates)
            await secondUpload.value
            XCTAssertEqual(sentCount, 2)
            XCTAssertNotNil(flow.issue)
            XCTAssertNil(draft.candidates)
            XCTAssertEqual(draft.input.exerciseId, "manual")
            XCTAssertEqual(draft.selected, exercises[0])
            XCTAssertFalse(store.hasLocalChanges)
        }
    }

    func testInvalidWeightAtDestinationIsAFormatErrorAndPreservesRawHistory() throws {
        for weight: J in [0, -1, "63", .null] {
            var data = Payload.empty
            data["weightHistory"] = [
                "2027-01-03": ["id": "bad", "weight": weight, "future": "保持"],
                "2027-01-01": ["id": "valid", "weight": 61.2, "extra": true],
                "2027-02-30": ["id": "bad-date", "weight": 62]
            ]
            try Payload.validate(data)
            let original = data
            var draft = WeightDraft(original: nil)
            draft.weight = "65"
            XCTAssertThrowsError(try draft.save(in: &data, now: januaryThird)) {
                XCTAssertEqual($0.localizedDescription, LogIssue.invalid.localizedDescription)
            }
            XCTAssertEqual(data, original)
            let points = WeightPoint.series(in: data)
            XCTAssertEqual(points.map(\.day), ["2027-01-01"])
            var edit = WeightDraft(original: try XCTUnwrap(points.first?.entry))
            edit.notes = "変更"
            try edit.save(in: &data, now: januaryThird)
            XCTAssertEqual(data["weightHistory"]["2027-01-03"], original["weightHistory"]["2027-01-03"])
            XCTAssertEqual(data["weightHistory"]["2027-02-30"], original["weightHistory"]["2027-02-30"])
            XCTAssertEqual(data["weightHistory"]["2027-01-01"]["extra"], true)
            XCTAssertEqual(data["weightHistory"]["2027-01-01"]["notes"], "変更")
        }
    }
}

extension LogTests {
    func testLogHistoryDistinguishesDamagedDaysFromEmptyDaysWithoutLosingLegacyEntries() throws {
        var data = Payload.empty
        let old: J = ["id": "old", "content": "旧日記", "future": 9]
        data["journalHistory"] = ["2026-12-31": old, "not-a-day": [old]]
        data["weeklyLogHistory"] = ["2027-01-03": ["id": "sunday", "content": "日曜"]]
        data["mealHistory"] = ["2027-02-29": [["id": "bad-day"]]]
        data["workoutRecordHistory"] = ["2027-13-01": [["id": "bad-month"]]]
        data["weightHistory"] = ["2027-01-02": ["id": "ok", "weight": 61.5],
                                 "2027-01-03": ["id": "bad", "weight": 0]]
        let before = data
        let journal = DailyRecords.history(.journal, in: data)
        XCTAssertEqual(journal.entries.map(\.value), [old])
        XCTAssertEqual(journal.invalidDays, ["not-a-day"])
        XCTAssertEqual(DailyRecords.history(.weekly, in: data).invalidDays, ["2027-01-03"])
        XCTAssertEqual(DailyRecords.history(.meal, in: data).invalidDays, ["2027-02-29"])
        XCTAssertEqual(DailyRecords.history(.workout, in: data).invalidDays, ["2027-13-01"])
        let weight = DailyRecords.history(.weight, in: data)
        XCTAssertTrue(weight.isInvalid("2027-01-03"))
        XCTAssertFalse(weight.isInvalid("2027-01-04"))
        XCTAssertFalse(weight.isInvalid("2027-01-02"))
        XCTAssertEqual(weight.entries.map(\.day), ["2027-01-02"])
        XCTAssertEqual(data, before)
    }
}

extension LogTests {
    @MainActor
    func testWorkoutEditorCancelsPhotoOnSelectionTypeSaveDismissalAndLogout() async throws {
        enum Action: CaseIterable { case manual, changeType, save, leave, logout }
        let options = WorkoutExercises.merged([]).filter { $0["label"] == "strength" }
        let source = UIGraphicsImageRenderer(size: CGSize(width: 24, height: 24)).pngData { context in
            context.fill(CGRect(x: 0, y: 0, width: 24, height: 24))
        }
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        for action in Action.allCases {
            let owner = try await newStore(access: .firebase)
            let session = SessionController(localDirectory: .temporaryDirectory.appending(path: UUID().uuidString))
            let editing = WorkoutEditing(WorkoutDraft(original: nil, today: "2027-01-03"))
            let flow = editing.photo
            let window = UIWindow(windowScene: scene)
            defer { window.isHidden = true }
            let screen = WorkoutEditor(editing: editing).environment(owner).environment(session)
            window.rootViewController = UIHostingController(rootView: screen)
            window.isHidden = false
            window.layoutIfNeeded()
            editing.select(options[0])
            editing.draft.input.weightKg = "40"
            editing.draft.input.reps = "8"
            await flow.select(store: owner) { source }.value
            let stamp = editing.draft.generation
            var finish: CheckedContinuation<Void, Never>?
            let request = PhotoRequest(verify: { _ in
                CloudCredentials(idToken: "test", appCheck: "test", expires: .distantFuture)
            }, send: { _, _, _, _ in
                await withCheckedContinuation { finish = $0 }
                XCTAssertTrue(Task.isCancelled, "\(action)")
                return ["exerciseIds": [options[2]["id"]]]
            })
            let upload = try XCTUnwrap(flow.confirm(.workout(options), request: request, store: owner) { _, _, _ in
                XCTFail("中止済みの判定が反映された \(action)")
            })
            for _ in 0..<100 where finish == nil { try await Task.sleep(for: .milliseconds(20)) }
            let pending = try XCTUnwrap(finish)
            XCTAssertEqual(flow.stage, .sending)
            switch action {
            case .manual: editing.select(options[1])
            case .changeType: editing.changeLabel("running")
            case .save: try await editing.save(in: owner)
            case .leave: window.rootViewController = nil
            case .logout: owner.invalidate()
            }
            for _ in 0..<100 where flow.busy { try await Task.sleep(for: .milliseconds(20)) }
            XCTAssertFalse(flow.busy, "\(action)")
            XCTAssertNotEqual(editing.draft.generation, stamp, "\(action)")
            XCTAssertNil(flow.jpeg)
            pending.resume()
            await upload.value
            XCTAssertNil(editing.draft.candidates)
            XCTAssertEqual(editing.draft.selected, action == .changeType ? nil : options[action == .manual ? 1 : 0])
            XCTAssertEqual(owner.hasLocalChanges, action == .save)
        }
    }
}
