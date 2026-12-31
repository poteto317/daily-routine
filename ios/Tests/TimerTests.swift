import SwiftUI
import XCTest
@testable import DailyRoutine

@MainActor
final class TimerTests: XCTestCase {
    private let midnight = Date(timeIntervalSince1970: 1_798_729_200) // 2027-01-01 00:00 JST
    private let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)

    private func open(_ uid: String = "timer") async throws -> DailyStore {
        if !FileManager.default.fileExists(atPath: directory.path) {
            let folder = directory
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            addTeardownBlock { try FileManager.default.removeItem(at: folder) }
        }
        return try await DailyStore.open(uid: uid, profiles: ProfileStore(directory: directory))
    }

    func testDeadlineIsInclusiveAndOnlyOneCompetingEventCompletesAtMidnight() async throws {
        let store = try await open()
        try await TimerCoordinator.reconcile(store, now: midnight)
        XCTAssertEqual(store.local, [:])
        XCTAssertEqual(store.revision, 0)
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight - 1_500)
        let running = try XCTUnwrap(Pomodoro.read(store.local))
        let alarm = try XCTUnwrap(TimerCoordinator.alarm(in: store, now: midnight - 1))
        XCTAssertEqual(alarm.date, midnight)
        XCTAssertEqual(alarm.phase, .focus)
        XCTAssertTrue(alarm.sound)
        try await TimerCoordinator.reconcile(store, now: midnight - 0.001)
        XCTAssertEqual(try Pomodoro.read(store.local), running)
        XCTAssertEqual(store.data, Payload.empty)

        async let event = TimerCoordinator.reconcile(store, now: midnight)
        async let duplicate = TimerCoordinator.reconcile(store, now: midnight + 0.001)
        let completed = try await [event, duplicate]
        XCTAssertEqual(completed.filter { $0 }.count, 1)
        try await TimerCoordinator.control(.pause, store: store, expected: running, now: midnight)
        XCTAssertEqual(store.data["pomodoroHistory"], ["2027-01-01": ["date": "2027-01-01", "completedPomodoros": 1]])
        XCTAssertEqual(store.revision, 1)
        let next = try XCTUnwrap(Pomodoro.read(store.local))
        XCTAssertEqual(next.phase, .break)
        XCTAssertEqual(next.remaining, 300)
        XCTAssertNil(next.deadline)
        XCTAssertNil(TimerCoordinator.alarm(in: store, now: midnight))
    }

    func testPausePreservesFractionAndRunningDurationWhileNewSettingsApplyToNextPhase() async throws {
        let store = try await open()
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight)
        let first = try XCTUnwrap(Pomodoro.read(store.local))
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight + 30)
        try await TimerCoordinator.control(.pause, store: store, expected: first, now: midnight + 60.5)
        let paused = try XCTUnwrap(Pomodoro.read(store.local))
        XCTAssertEqual(paused.remaining, 1_439.5)
        XCTAssertNil(TimerCoordinator.alarm(in: store, now: midnight + 61))
        try await store.edit {
            $0["settings"]["pomodoroFocusMinutes"] = 1
            $0["settings"]["pomodoroBreakMinutes"] = 2
        }
        let later = midnight + 86_400
        try await TimerCoordinator.reconcile(store, now: later)
        try await TimerCoordinator.control(.start, store: store, expected: paused, now: later)
        let resumed = try XCTUnwrap(Pomodoro.read(store.local))
        XCTAssertEqual(resumed.deadline, later + 1_439.5)
        try await TimerCoordinator.control(.pause, store: store, expected: resumed, now: later + 1_439.5)
        let rest = try XCTUnwrap(Pomodoro.read(store.local))
        XCTAssertEqual(rest.phase, .break)
        XCTAssertEqual(rest.remaining, 120)
        XCTAssertNil(rest.deadline)
        try await TimerCoordinator.control(.start, store: store, expected: rest, now: later + 1_500)
        try await TimerCoordinator.reconcile(store, now: later + 1_620)
        let next = try XCTUnwrap(Pomodoro.read(store.local))
        XCTAssertEqual(next.phase, .focus)
        XCTAssertEqual(next.remaining, 60)
        XCTAssertEqual(store.data["pomodoroHistory"]["2027-01-02"]["completedPomodoros"], 1)
        XCTAssertEqual(store.revision, 2)
    }

    func testRelaunchAfterSeveralDaysCountsOnlyTheDeadlineDayAndKeepsUnknownFields() async throws {
        let store = try await open()
        try await store.edit {
            $0["pomodoroHistory"]["2026-12-31"] = ["completedPomodoros": 5, "future": true]
        }
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight - 1_501)
        store.invalidate()
        let reopened = try await open()
        try await TimerCoordinator.reconcile(reopened, now: midnight + 400_000)
        XCTAssertEqual(reopened.data["pomodoroHistory"], [
            "2026-12-31": ["date": "2026-12-31", "completedPomodoros": 6, "future": true]
        ])
        reopened.invalidate()
        let again = try await open()
        try await TimerCoordinator.reconcile(again, now: midnight + 500_000)
        XCTAssertEqual(again.data, reopened.data)
        XCTAssertEqual(again.revision, 2)
        XCTAssertNil(try Pomodoro.read(again.local)?.deadline)
    }
}

extension TimerTests {
    func testSkipResetAndMutedAlertsAffectOnlyThisDevice() async throws {
        let store = try await open()
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight)
        let first = try XCTUnwrap(Pomodoro.read(store.local))
        try await store.editLocal { $0["pomodoroSound"] = false }
        XCTAssertEqual(TimerCoordinator.alarm(in: store, now: midnight)?.sound, false)
        try await store.editLocal { $0["pomodoroAlerts"] = false }
        XCTAssertNil(TimerCoordinator.alarm(in: store, now: midnight))
        try await TimerCoordinator.control(.skip, store: store, expected: first, now: midnight + 15)
        try await TimerCoordinator.control(.reset, store: store, expected: first, now: midnight + 16)
        let next = try XCTUnwrap(Pomodoro.read(store.local))
        XCTAssertEqual(next.phase, .break)
        XCTAssertNil(next.deadline)
        try await TimerCoordinator.control(.reset, store: store, expected: next, now: midnight + 20)
        XCTAssertNil(try Pomodoro.read(store.local))
        try await TimerCoordinator.reconcile(store, now: midnight + 5_000)
        XCTAssertEqual(store.data, Payload.empty)
        XCTAssertFalse(store.hasLocalChanges)
    }

    func testLogoutInvalidatesAlarmAndOldCallbackEvenWhenUserReturns() async throws {
        let first = try await open()
        try await TimerCoordinator.control(.start, store: first, expected: nil, now: midnight)
        first.invalidate()
        XCTAssertNil(TimerCoordinator.alarm(in: first, now: midnight))
        let other = try await open("other")
        try await TimerCoordinator.reconcile(other, now: midnight + 2_000)
        XCTAssertNil(TimerCoordinator.alarm(in: other, now: midnight))
        XCTAssertEqual(other.revision, 0)
        let returned = try await open()
        do {
            try await TimerCoordinator.reconcile(first, now: midnight + 2_000)
            XCTFail("失効したセッションで終了した")
        } catch ProfileError.inactive {}
        XCTAssertEqual(returned.revision, 0)
        try await TimerCoordinator.reconcile(returned, now: midnight + 2_000)
        XCTAssertEqual(returned.revision, 1)
    }

    func testMalformedCountIsNeverReplacedAndOnlyExplicitDiscardClearsExactMeasurement() async throws {
        let store = try await open()
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight)
        let initial = store.local
        for raw: J in ["壊れた値", .null, -1, 1.2, .int(Int.max)] {
            try await store.edit { $0["pomodoroHistory"]["2027-01-01"] = ["completedPomodoros": raw] }
            let before = store.data
            do {
                try await TimerCoordinator.reconcile(store, now: midnight + 1_500)
                XCTFail("不正な回数に加算した")
            } catch is TimerIssue {}
            XCTAssertEqual(store.data, before)
            XCTAssertEqual(store.local, initial)
        }
        try await TimerCoordinator.discard(store, expected: initial["pomodoroTimer"])
        XCTAssertNil(try Pomodoro.read(store.local))
        XCTAssertEqual(store.data["pomodoroHistory"]["2027-01-01"]["completedPomodoros"], .int(Int.max))
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight + 1_800)
        do {
            try await TimerCoordinator.discard(store, expected: initial["pomodoroTimer"])
            XCTFail("別の区間を破棄した")
        } catch ProfileError.conflict {}
        XCTAssertNotNil(try Pomodoro.read(store.local))
    }

    func testCompletionFailureOnDiskRemainsPendingForOneSuccessfulRetry() async throws {
        let store = try await open()
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight)
        let before = store.local
        try await whileDiskBlocked {
            try await TimerCoordinator.reconcile(store, now: self.midnight + 1_500)
        }
        XCTAssertEqual(store.local, before)
        XCTAssertEqual(store.revision, 0)
        try await TimerCoordinator.reconcile(store, now: midnight + 1_510)
        try await TimerCoordinator.reconcile(store, now: midnight + 1_511)
        XCTAssertEqual(store.data["pomodoroHistory"]["2027-01-01"]["completedPomodoros"], 1)
        XCTAssertEqual(store.revision, 1)
    }

    private func withBlockedStorage(_ action: () async throws -> Void) async throws {
        let files = FileManager.default
        let saved = directory.deletingLastPathComponent().appending(path: UUID().uuidString)
        try files.moveItem(at: directory, to: saved)
        try Data("blocked".utf8).write(to: directory)
        defer {
            try? files.removeItem(at: directory)
            try? files.moveItem(at: saved, to: directory)
        }
        try await action()
    }

    private func whileDiskBlocked(_ action: () async throws -> Void) async throws {
        try await withBlockedStorage {
            do {
                try await action()
                XCTFail("書き込み失敗のまま確定した")
            } catch ProfileError.writeFailed {}
        }
    }

    func testProgressAndTransitionRespectWebStateIncludingIdle() {
        let idle = Pomodoro.completion(.idle, focusMinutes: 38, breakMinutes: 2)
        XCTAssertEqual(idle.nextState, .focus)
        XCTAssertEqual(idle.nextTimeLeft, 2_280)
        XCTAssertFalse(idle.shouldIncrementPomodoros)
        XCTAssertEqual(Pomodoro.progress(.idle, timeLeft: 1_500, focusMinutes: 25, breakMinutes: 5), 0)
        XCTAssertEqual(Pomodoro.progress(.focus, timeLeft: 750, focusMinutes: 25, breakMinutes: 5), 50)
        XCTAssertEqual(Pomodoro.progress(.break, timeLeft: 0, focusMinutes: 25, breakMinutes: 5), 100)
    }
}

extension TimerTests {
    func testTemplateStatsSkipZeroAndMissingForAverageOnlyAndCompareImmediateNeighbor() {
        let rows: [J] = [
            ["id": "a", "duration": 100], ["id": "b", "duration": 105], ["id": "c", "duration": 0],
            ["id": "d"], ["id": "e", "duration": 110], ["id": "f", "duration": 200]
        ]
        let stats = WorkStats(rows)
        XCTAssertEqual(stats.count, 6)
        XCTAssertEqual(stats.averageDuration, 128.75)
        XCTAssertEqual(stats.bestDuration, 100)
        XCTAssertEqual(stats.trend.rawValue, "improving")
        XCTAssertEqual(WorkStats.totalTime(rows), 515)
        XCTAssertTrue(stats.isNewRecord(rows[0]))
        XCTAssertTrue(stats.isImprovement(rows[0]))
        XCTAssertTrue(stats.isImprovement(rows[1]))
        XCTAssertTrue(stats.isImprovement(rows[2]))
        XCTAssertTrue(stats.isImprovement(rows[3]))
        XCTAssertFalse(stats.isImprovement(rows[5]))
        XCTAssertFalse(stats.isImprovement(["id": "missing", "duration": 2]))
        XCTAssertFalse(stats.isNewRecord(rows[2]))
        XCTAssertEqual(stats.recent, Array(rows.prefix(3)))
        XCTAssertEqual(stats.hint(elapsedTime: 99), "改善傾向！ベスト記録に近づいています")
    }

    func testTrendUsesFirstThreeValidRecordsAndPrioritizesWebMessages() {
        let rows: [J] = [["duration": 120], ["duration": 120], ["duration": 120], ["duration": 40]]
        let declining = WorkStats(rows)
        XCTAssertEqual(declining.trend.rawValue, "declining")
        XCTAssertNil(declining.hint(elapsedTime: 100))
        XCTAssertEqual(declining.hint(elapsedTime: 101), "平均より時間がかかっています")
        XCTAssertEqual(declining.hint(elapsedTime: 39), "新記録達成！")
        let stable = WorkStats([["duration": 100], ["duration": 121]])
        XCTAssertEqual(stable.trend.rawValue, "stable")
        XCTAssertEqual(stable.averageDuration, 110.5)
        let zero: [J] = [["id": "a", "duration": 0], ["id": "b"]]
        XCTAssertEqual(WorkStats(zero).trend.rawValue, "first")
        XCTAssertTrue(WorkStats(zero).isNewRecord(zero[1]))
        XCTAssertFalse(WorkStats([zero[1]]).isNewRecord(zero[1]))
        XCTAssertEqual(WorkStats([]).bestDuration, 0)
        XCTAssertEqual(WorkStats([]).averageDuration, 0)
        XCTAssertEqual(WorkMood.allCases.map(\.label), ["絶好調", "良い", "普通", "疲れた", "ストレス"])
        XCTAssertEqual(WorkMood(rawValue: "tired")?.emoji, "😮‍💨")
    }

    func testSuggestionsUseCaseInsensitiveSubstringAndStableTimestampOrderWithLimit() {
        let templates: [J] = [
            ["name": "Task A"], ["name": "Other", "lastUsedAt": "2027-01-02T00:00:00Z"],
            ["name": "Task B", "lastUsedAt": "2027-01-01T00:00:00Z"],
            ["name": "Task C", "lastUsedAt": "2027-01-01T08:48:03+09:00"],
            ["name": "TASK D", "lastUsedAt": "2027-01-01T00:00:00.010Z"],
            ["name": "xTask E", "lastUsedAt": "2027-01-01T00:00:00.010Z"],
            ["name": "task F"]
        ]
        let names = WorkStats.suggestions(templates, query: "aSk").map { $0["name"] }
        XCTAssertEqual(names, ["TASK D", "xTask E", "Task B", "Task C", "Task A"])
        XCTAssertEqual(WorkStats.suggestions(templates, query: "").first?["name"], "Other")
        XCTAssertEqual(WorkStats.suggestions(templates, query: " aSk"), [])
    }
}
extension TimerTests {
    func testStopwatchRestoresFractionsAndDraftWhileExcludingOnlyPausedIntervals() async throws {
        let store = try await open()
        try await store.editLocal { local in
            try WorkTimer.control(.start, local: &local, expected: nil, now: self.midnight - 125)
        }
        let running = try XCTUnwrap(WorkTimer.read(store.local))
        let form = WorkForm(name: "  設計  ", mood: .tired, notes: "  中断あり  ")
        try await store.editLocal { local in
            try WorkTimer.control(.stop, local: &local, expected: running, now: self.midnight - 62.5)
            try WorkTimer.control(.stop, local: &local, expected: running, now: self.midnight - 60)
            try form.saveDraft(in: &local, for: running.id)
        }
        let paused = try XCTUnwrap(WorkTimer.read(store.local))
        XCTAssertEqual(paused.elapsed, 62_500)
        XCTAssertEqual(paused.seconds(at: midnight + 10_000), 62)
        XCTAssertFalse(store.hasLocalChanges)
        store.invalidate()

        let restored = try await open()
        let stale = restored.local
        try await restored.editLocal { local in
            try WorkTimer.control(.start, local: &local, expected: paused, now: self.midnight + 15)
            try WorkTimer.control(.start, local: &local, expected: paused, now: self.midnight + 20)
        }
        let resumed = try XCTUnwrap(WorkTimer.read(restored.local))
        XCTAssertEqual(paused.elapsed, resumed.elapsed)
        XCTAssertEqual(resumed.seconds(at: midnight + 20.5), 68)
        XCTAssertEqual(try WorkForm.draft(in: stale, for: paused.id), form)
        try await restored.editLocal { local in
            try WorkTimer.control(.stop, local: &local, expected: resumed, now: self.midnight + 60.5)
        }
        let stopped = try XCTUnwrap(WorkTimer.read(restored.local))
        XCTAssertEqual(try WorkForm.draft(in: restored.local, for: stopped.id), form)
        XCTAssertEqual(stopped.seconds(at: midnight + 400), 108)
        XCTAssertEqual(restored.revision, 0)
        try await restored.editBoth { data, local in
            try WorkHistory.save(timer: stopped, form: form, data: &data, local: &local, now: self.midnight + 90)
        }
        XCTAssertEqual(restored.revision, 1)
        XCTAssertEqual(restored.local, [:])
        let row = try XCTUnwrap(restored.data["workSessionHistory"]["2027-01-01"].items.first)
        let template = try XCTUnwrap(restored.data["workTemplates"].items.first)
        XCTAssertEqual(row["workTemplateId"], template["id"])
        XCTAssertEqual(row["workName"], "設計")
        XCTAssertEqual(row["notes"], "中断あり")
        XCTAssertEqual(row["mood"], "tired")
        XCTAssertEqual(row["id"].string, running.id)
        XCTAssertEqual(row["duration"], 108)
        XCTAssertEqual(row["startTime"], "2026-12-31T14:57:55.000Z")
        XCTAssertEqual(row["endTime"], "2026-12-31T15:01:00.500Z")
        XCTAssertEqual(row["createdAt"], "2026-12-31T15:01:30.000Z")
        XCTAssertEqual(template["lastUsedAt"], row["createdAt"])
    }

    func testClockRollbackAndDiscardNeverRemoveAReplacementDraftOrCreateHistory() throws {
        var local: J = [:]
        try WorkTimer.control(.start, local: &local, expected: nil, now: midnight)
        let first = try XCTUnwrap(WorkTimer.read(local))
        XCTAssertThrowsError(try WorkTimer.control(.stop, local: &local, expected: first, now: midnight - 1))
        try WorkTimer.control(.stop, local: &local, expected: first, now: midnight + 60)
        let paused = try XCTUnwrap(WorkTimer.read(local))
        let form = WorkForm(name: "資料", mood: .normal, notes: "途中")
        try form.saveDraft(in: &local, for: first.id)
        let before = local
        XCTAssertThrowsError(try WorkTimer.control(.start, local: &local, expected: paused, now: midnight + 30))
        XCTAssertEqual(local, before)
        try WorkTimer.control(.discard, local: &local, expected: paused, now: midnight + 90)
        XCTAssertEqual(local, [:])
        try WorkTimer.control(.start, local: &local, expected: nil, now: midnight + 100)
        let other = try XCTUnwrap(WorkTimer.read(local))
        try WorkTimer.control(.discard, local: &local, expected: paused, now: midnight + 101)
        XCTAssertThrowsError(try form.saveDraft(in: &local, for: first.id))
        XCTAssertEqual(try WorkForm.draft(in: local, for: other.id), WorkForm())
        XCTAssertEqual(try WorkTimer.read(local), other)
    }

    func testInvalidNameAndWriteFailureKeepMeasurementUntilAtomicRetry() async throws {
        let store = try await open()
        let form = WorkForm(name: "見直し", mood: .good, notes: " 問題なし ")
        try await store.editLocal { local in
            try WorkTimer.control(.start, local: &local, expected: nil, now: self.midnight - 15)
            let first = try XCTUnwrap(WorkTimer.read(local))
            try WorkTimer.control(.stop, local: &local, expected: first, now: self.midnight - 1)
            try form.saveDraft(in: &local, for: first.id)
        }
        let stopped = try XCTUnwrap(WorkTimer.read(store.local))
        let backup = store.local
        func save(_ input: WorkForm) async throws {
            try await store.editBoth { data, local in
                try WorkHistory.save(timer: stopped, form: input, data: &data, local: &local, now: self.midnight + 2)
            }
        }
        do {
            try await save(WorkForm(name: "　 \n"))
            XCTFail("空の作業名で確定した")
        } catch TimerIssue.name {}
        try await whileDiskBlocked { try await save(form) }
        XCTAssertEqual(store.local, backup)
        XCTAssertEqual(store.data, Payload.empty)
        try await save(form)
        do {
            try await save(form)
            XCTFail("同じ計測を二重登録した")
        } catch ProfileError.conflict {}
        XCTAssertEqual(store.data["workSessionHistory"]["2027-01-01"].items.count, 1)
        XCTAssertNil(store.data["workSessionHistory"].fields["2026-12-31"])
        XCTAssertEqual(store.data["workTemplates"].items.count, 1)
        XCTAssertEqual(store.revision, 1)
        XCTAssertEqual(store.local, [:])
    }

    func testExactTemplateReuseAndEditingAndDeletionRespectOriginalContent() throws {
        var data = Payload.empty
        data["workTemplates"] = [
            ["id": "a", "name": "ABC", "future": true],
            ["id": "b", "name": "abc", "future": true]
        ]
        var local: J = [:]
        try WorkTimer.control(.start, local: &local, expected: nil, now: midnight)
        let running = try XCTUnwrap(WorkTimer.read(local))
        try WorkTimer.control(.stop, local: &local, expected: running, now: midnight + 1)
        let stopped = try XCTUnwrap(WorkTimer.read(local))
        try WorkHistory.save(timer: stopped, form: WorkForm(name: "  abc  "), data: &data,
                             local: &local, now: midnight + 2)
        XCTAssertEqual(data["workTemplates"].items.count, 2)
        XCTAssertEqual(data["workTemplates"].items[1]["future"], true)
        XCTAssertEqual(data["workTemplates"].items[1]["lastUsedAt"], "2026-12-31T15:00:02.000Z")
        let day = "2027-01-01"
        var original = try XCTUnwrap(data["workSessionHistory"][day].items.first)
        XCTAssertEqual(original["workTemplateId"], "b")
        XCTAssertNil(original.fields["notes"])
        XCTAssertEqual(original["mood"], "normal")
        original["future"] = ["id": "extra"]
        data["workSessionHistory"][day] = [original]
        let form = WorkForm(name: "ABC", mood: .great, notes: "更新")
        try WorkHistory.update(day: day, original: original, form: form, duration: 2, data: &data, now: midnight + 3)
        let changed = try XCTUnwrap(data["workSessionHistory"][day].items.first)
        XCTAssertEqual(changed["workTemplateId"], "a")
        XCTAssertEqual(changed["future"], ["id": "extra"])
        XCTAssertEqual(changed["id"], original["id"])
        XCTAssertEqual(changed["createdAt"], original["createdAt"])
        XCTAssertEqual(changed["duration"], 2)
        XCTAssertEqual(changed["notes"], "更新")
        XCTAssertEqual(changed["mood"], "great")
        let before = data
        XCTAssertThrowsError(try WorkHistory.delete(day: day, original: original, data: &data))
        XCTAssertThrowsError(try WorkHistory.update(day: day, original: original, form: form,
                                                    duration: 5, data: &data, now: midnight + 4))
        XCTAssertEqual(data, before)
        try WorkHistory.delete(day: day, original: changed, data: &data)
        XCTAssertEqual(data["workSessionHistory"][day].items, [])
        XCTAssertEqual(data["workTemplates"].items.count, 2)
    }
}

extension TimerTests {
    func testInvalidSettingsAndClockCannotCreateUnrecoverableTimer() throws {
        for (key, value): (String, J) in [
            ("pomodoroFocusMinutes", 0), ("pomodoroFocusMinutes", 91),
            ("pomodoroBreakMinutes", 31), ("pomodoroBreakMinutes", 1.75)
        ] {
            var data = Payload.empty
            data["settings"][key] = value
            XCTAssertThrowsError(try Pomodoro.Settings(data))
        }
        var local: J = [:]
        XCTAssertThrowsError(try Pomodoro.apply(.start, to: nil, data: Payload.empty, local: &local,
                                               now: Date(timeIntervalSince1970: .infinity)))
        XCTAssertEqual(local, [:])
        try Pomodoro.apply(.start, to: nil, data: Payload.empty, local: &local, now: midnight)
        local["pomodoroTimer"]["due"] = .null
        XCTAssertThrowsError(try Pomodoro.read(local))
        local["pomodoroTimer"]["due"] = .double(.nan)
        XCTAssertThrowsError(try Pomodoro.read(local))
    }

    func testMalformedWorkDraftAndNegativeDurationNeverOverwriteMeasuredTime() throws {
        var data = Payload.empty
        var local: J = [:]
        try WorkTimer.control(.start, local: &local, expected: nil, now: midnight)
        let first = try XCTUnwrap(WorkTimer.read(local))
        try WorkTimer.control(.stop, local: &local, expected: first, now: midnight + 5)
        let stopped = try XCTUnwrap(WorkTimer.read(local))
        local["workForm"] = ["id": .string(first.id), "name": "編集中", "notes": "", "mood": "invalid"]
        let before = local
        let form = WorkForm(name: "読書")
        XCTAssertThrowsError(try WorkHistory.save(timer: stopped, form: form,
                                                  data: &data, local: &local, now: midnight + 6))
        XCTAssertEqual(data, Payload.empty)
        XCTAssertEqual(local, before)
        local["workStopwatch"]["elapsed"] = -1
        XCTAssertThrowsError(try WorkTimer.read(local))
    }

    func testTemplateIDCollisionOrMovedDuplicateLeavesAllHistoryIntact() throws {
        var data = Payload.empty
        let original: J = ["id": "same", "workTemplateId": "a", "workName": "読書", "duration": 5]
        data["workSessionHistory"] = ["2027-01-01": [original], "2027-01-02": [original]]
        let before = data
        XCTAssertThrowsError(try WorkHistory.delete(day: "2027-01-01", original: original, data: &data))
        XCTAssertEqual(before, data)
        data["workSessionHistory"] = ["2027-01-01": [original]]
        data["workTemplates"] = [["id": "a", "name": "読書"], ["id": "a", "name": "資料"]]
        let previous = data
        XCTAssertThrowsError(try WorkHistory.update(day: "2027-01-01", original: original,
                                                    form: WorkForm(name: "資料"), duration: 1, data: &data, now: midnight))
        XCTAssertEqual(previous, data)
    }

    func testFractionalWorkStartAndEndHaveExactWebMillisecondTimestamps() throws {
        var data = Payload.empty
        var local: J = [:]
        try WorkTimer.control(.start, local: &local, expected: nil, now: midnight + 0.123)
        let first = try XCTUnwrap(WorkTimer.read(local))
        try WorkTimer.control(.stop, local: &local, expected: first, now: midnight + 1.999)
        let stopped = try XCTUnwrap(WorkTimer.read(local))
        try WorkHistory.save(timer: stopped, form: WorkForm(name: "資料"), data: &data, local: &local, now: midnight + 3)
        let value = try XCTUnwrap(data["workSessionHistory"]["2027-01-01"].items.first)
        XCTAssertEqual(value["startTime"], "2026-12-31T15:00:00.123Z")
        XCTAssertEqual(value["endTime"], "2026-12-31T15:00:01.999Z")
        XCTAssertEqual(value["duration"], 1)
    }
}

extension TimerTests {
    func testPeriodUsesJSTMondayAndMonthBoundariesAndDoesNotRemoveMalformedSiblings() throws {
        var data = Payload.empty
        func session(_ id: String, _ name: String, _ stamp: String, _ duration: Int) -> J {
            ["id": .string(id), "workTemplateId": "t", "workName": .string(name), "startTime": .string(stamp),
             "mood": "great", "duration": .int(duration), "createdAt": .string(stamp)]
        }
        let previous = session("a", "Task", "2026-12-27T12:00:00Z", 180)
        let monday = session("b", "Task", "2026-12-27T15:00:00Z", 120)
        let first = session("c", "Task", "2026-12-31T15:00:00.123Z", 70)
        var later = session("d", "Task", "2027-01-01T00:00:01+09:00", 40)
        later["notes"] = "見直し"
        var incomplete = session("e", "Task", "2027-01-04T00:00:00Z", 0)
        incomplete.fields.removeValue(forKey: "duration")
        data["workSessionHistory"] = [
            "2026-12-27": [previous], "2026-12-28": [monday],
            "2027-01-01": [first, later, ["id": "壊れた記録"]], "2027-01-04": [incomplete]
        ]
        let book = WorkBook(data)
        let day = "2027-01-01"
        XCTAssertEqual(book.records(day: day, period: .day).map(\.id), ["d", "c"])
        XCTAssertEqual(book.records(day: day, period: .week).map(\.id), ["d", "c", "b"])
        XCTAssertEqual(book.records(day: day, period: .month).map(\.id), ["e", "d", "c"])
        XCTAssertEqual(book.records(day: day, period: .all, query: "asK").count, 5)
        XCTAssertEqual(book.records(day: day, period: .all, query: "見直し").map(\.id), ["d"])
        XCTAssertEqual(book.stats["t"]?.count, 5)
        XCTAssertEqual(book.stats["t"]?.averageDuration, 102.5)
        XCTAssertEqual(book.invalidDays, [day])
        XCTAssertEqual(TimerText.work(360_065), "100:01:05")
        XCTAssertEqual(TimerText.minute(65), "01:05")
        try WorkHistory.delete(day: day, original: later, data: &data)
        XCTAssertEqual(data["workSessionHistory"][day], [first, ["id": "壊れた記録"]])
    }

    func testDeadlineMonitorPlaysOnlyForFreshVisibleCommittedCompletion() async throws {
        for (index, delivery) in [0.0, 1.9, 2.1, 30.0].enumerated() {
            let store = try await open("monitor-\(index)")
            try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight)
            var at = midnight + 1_499
            var heardAtCount: [Int] = []
            try await TimerCoordinator.monitor(store, now: { at }, wait: { _ in
                at = self.midnight + 1_500 + delivery
            }, play: {
                heardAtCount.append(store.data["pomodoroHistory"]["2027-01-01"]["completedPomodoros"].int ?? -1)
            })
            try await TimerCoordinator.monitor(store, now: { at }, wait: { _ in XCTFail("二重待機") },
                                               play: { XCTFail("二重再生") })
            XCTAssertEqual(heardAtCount, delivery <= 2 ? [1] : [])
            XCTAssertEqual(store.revision, 1)
        }
    }

    func testMonitorDoesNotReplayExpiredOrMutedTimersAndAbandonsReplacedDeadline() async throws {
        let store = try await open()
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight)
        try await TimerCoordinator.monitor(store, now: { self.midnight + 1_501 },
                                           wait: { _ in XCTFail("期限後に待機") }, play: { XCTFail("復帰時に再生") })
        let rest = try XCTUnwrap(Pomodoro.read(store.local))
        try await TimerCoordinator.control(.start, store: store, expected: rest, now: midnight + 2_000)
        var at = midnight + 2_299
        try await TimerCoordinator.monitor(store, now: { at }, wait: { _ in
            try await store.editLocal { $0["pomodoroSound"] = false }
            at = self.midnight + 2_300
        }, play: { XCTFail("終了音をオフにしたのに再生") })
        let focus = try XCTUnwrap(Pomodoro.read(store.local))
        try await TimerCoordinator.control(.start, store: store, expected: focus, now: midnight + 3_000)
        at = midnight + 4_499
        try await TimerCoordinator.monitor(store, now: { at }, wait: { _ in
            let previous = try Pomodoro.read(store.local)
            try await TimerCoordinator.control(.reset, store: store, expected: previous, now: at)
            at = self.midnight + 4_501
        }, play: { XCTFail("破棄済みのタイマー") })
        XCTAssertEqual(store.revision, 1)
        XCTAssertNil(try Pomodoro.read(store.local))
    }

    func testSettingsPreserveOtherEditsAndDoNotReplaceAnUpdatedInterval() throws {
        var data = Payload.empty
        let draft = Pomodoro.MinuteDraft(data)
        data["settings"]["theme"] = "dark"
        try draft.save(focus: 1, rest: 2, in: &data)
        XCTAssertEqual(data["settings"]["theme"], "dark")
        XCTAssertEqual(data["settings"]["pomodoroFocusMinutes"], 1)
        XCTAssertEqual(data["settings"]["pomodoroBreakMinutes"], 2)
        XCTAssertThrowsError(try draft.save(focus: 3, rest: 4, in: &data))
        let updated = Pomodoro.MinuteDraft(data)
        XCTAssertThrowsError(try updated.save(focus: 91, rest: 2, in: &data))
        XCTAssertEqual(data["settings"]["pomodoroBreakMinutes"], 2)
    }
}

extension TimerTests {
    func testAppShellFinishesTimerWhileAnotherViewIsVisibleWithoutStartingNextPhase() async throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let store = try await open()
        try await store.editBoth { data, local in
            data["settings"]["pomodoroFocusMinutes"] = 1
            local["pomodoroSound"] = false
        }
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        let root = Text("別の画面").timerLifecycle().environment(store).environment(\.scenePhase, .active)
        window.rootViewController = UIHostingController(rootView: root)
        window.isHidden = false
        window.layoutIfNeeded()
        let deadline = Date() + 0.5
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: deadline - 60)
        for _ in 0..<60 {
            if store.data["pomodoroHistory"][JST.day(deadline)]["completedPomodoros"] == 1 { break }
            try await Task.sleep(for: .milliseconds(50))
        }
        XCTAssertEqual(store.revision, 2)
        let next = try XCTUnwrap(Pomodoro.read(store.local))
        XCTAssertEqual(next.phase, .break)
        XCTAssertNil(next.deadline)
    }

    func testTimerPagesOpenWithLargeTextDarkModeAndStoppedDraftWithoutWriting() async throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let store = try await open()
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        func display<V: View>(_ view: V, name: String, large: Bool = false) async throws {
            let before = store.data
            let prior = store.local
            let screen = view.environment(store).environment(AppNavigation())
                .environment(\.calendar, JST.calendar).environment(\.timeZone, JST.calendar.timeZone)
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.dynamicTypeSize, large ? .accessibility1 : .large)
                .preferredColorScheme(large ? .dark : .light)
                .frame(width: large ? 320 : nil, height: large ? 720 : nil)
            window.rootViewController = UIHostingController(rootView: screen)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(160))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = "timers-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTAssertEqual(store.data, before)
            XCTAssertEqual(store.local, prior)
        }
        try await display(NavigationStack { PomodoroView() }, name: "pomodoro")
        try await display(NavigationStack { WorkTrackerView() }, name: "stopwatch")
        try await display(PomodoroSettingsEditor(initial: .init(store.data)), name: "settings", large: true)
        try await display(WorkFormFields(form: .constant(WorkForm(name: "見直し", mood: .good)),
                                         book: WorkBook(store.data), currentSeconds: 25).padding()
            .background(DailyTheme.surface), name: "fields")
        XCTAssertEqual(store.revision, 0)
        XCTAssertFalse(store.canUseCloud)
        try await store.editBoth { data, local in
            let now = Date()
            for offset in [301.0, 163, 72] {
                try WorkTimer.control(.start, local: &local, expected: nil, now: now - offset)
                let time = try XCTUnwrap(WorkTimer.read(local))
                try WorkTimer.control(.stop, local: &local, expected: time, now: now - 2)
                let stopped = try XCTUnwrap(WorkTimer.read(local))
                let form = WorkForm(name: "朝の資料作成", mood: .good, notes: "集中できた。")
                if offset == 72 { try form.saveDraft(in: &local, for: time.id) }
                else { try WorkHistory.save(timer: stopped, form: form, data: &data, local: &local, now: now) }
            }
        }
        let book = WorkBook(store.data)
        let original = try XCTUnwrap(book.records(day: store.today, period: .all).first)
        try await display(WorkHistoryEditor(record: original, book: book), name: "history-edit")
        try await display(ScrollView { WorkHistoryView(book: book).padding() }, name: "history")
        try await display(NavigationStack { WorkTrackerView() }, name: "work-form")
        try await display(NavigationStack { WorkTrackerView() }, name: "work-large", large: true)
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: Date() - 600)
        try await display(NavigationStack { PomodoroView() }, name: "focus-large", large: true)
        let timer = try XCTUnwrap(WorkTimer.read(store.local))
        let disk = try WorkForm.draft(in: store.local, for: timer.id)
        let editor = WorkDraftInput(disk)
        try await withBlockedStorage {
            let failed = WorkDraftInput(disk)
            failed.form = WorkForm(name: "朝の資料作成", mood: .tired, notes: "図表の見直しが必要。")
            let task = try XCTUnwrap(failed.flush(for: timer, store: store))
            await task.value
        }
        let conflict = try XCTUnwrap(store.workDraft.conflict(for: timer, editor: editor, disk: disk))
        let choices = ScrollView {
            WorkDraftChoices(conflict: conflict, editor: editor, operation: TimerOperation()).padding()
        }.background(DailyTheme.surface)
        try await display(choices, name: "draft-choices")
        try await display(choices, name: "draft-choices-large", large: true)
    }
}

extension TimerTests {
    func testCheckedPeriodTotalsKeepIntegerPrecisionAndDescribeOverflowWithoutDroppingRows() throws {
        let sample: J = ["id": "x", "workTemplateId": "t", "workName": "読書", "mood": "normal",
                         "startTime": "2027-01-01T00:00:00Z", "createdAt": "2027-01-01T00:00:00Z",
                         "duration": .int(9_007_199_254_740_991)]
        var short = sample
        short["duration"] = 2
        let row = try XCTUnwrap(WorkRecord(sample, day: "2027-01-01"))
        let two = try XCTUnwrap(WorkRecord(short, day: "2027-01-01"))
        XCTAssertEqual(TimerText.total([row, two]), "2501999792983:36:33")
        XCTAssertEqual(TimerText.total(Array(repeating: row, count: 1_024)), "2562047788015215:13:04")
        var data = Payload.empty
        data["workSessionHistory"]["2027-01-01"] = .array((1...1_025).map { index in
            var entry = sample
            entry["id"] = .string("s\(index)")
            return entry
        })
        let book = WorkBook(data)
        let rows = book.records(day: "2027-01-01", period: .all)
        XCTAssertEqual(rows.count, 1_025)
        XCTAssertTrue(book.invalidDays.isEmpty)
        XCTAssertEqual(TimerText.total(rows), "集計範囲外")
        XCTAssertEqual(data["workSessionHistory"]["2027-01-01"].items.count, 1_025)
    }

    func testDraftUpdateDoesNotOverwriteConcurrentEditsOrApplyToNextSession() throws {
        var local: J = [:]
        try WorkTimer.control(.start, local: &local, expected: nil, now: midnight)
        let timer = try XCTUnwrap(WorkTimer.read(local))
        try WorkTimer.control(.stop, local: &local, expected: timer, now: midnight + 10)
        let other = WorkForm(name: "別ウインドウでの編集")
        let edited = WorkForm(name: "未確定")
        try other.saveDraft(in: &local, for: timer.id, replacing: WorkForm())
        XCTAssertThrowsError(try edited.saveDraft(in: &local, for: timer.id, replacing: WorkForm()))
        XCTAssertEqual(try WorkForm.draft(in: local, for: timer.id), other)
    }
}

extension TimerTests {
    func testOpenStoppedFormNeverRewritesAnotherWindowsDraftAfterDebounce() async throws {
        let store = try await open()
        let first = WorkForm(name: "初めの作業")
        let other = WorkForm(name: "別ウインドウで保存", mood: .tired, notes: "追記した内容")
        try await store.editLocal { local in
            try WorkTimer.control(.start, local: &local, expected: nil, now: self.midnight)
            let timer = try XCTUnwrap(WorkTimer.read(local))
            try WorkTimer.control(.stop, local: &local, expected: timer, now: self.midnight + 1)
            try first.saveDraft(in: &local, for: timer.id)
        }
        let stopped = try XCTUnwrap(WorkTimer.read(store.local))
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        let screen = WorkTrackerView().environment(store).environment(AppNavigation())
        window.rootViewController = UIHostingController(rootView: screen)
        window.isHidden = false
        window.layoutIfNeeded()
        try await Task.sleep(for: .milliseconds(300))
        try await store.editLocal { try other.saveDraft(in: &$0, for: stopped.id, replacing: first) }
        try await Task.sleep(for: .milliseconds(800))
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: stopped.id), other)
        XCTAssertEqual(try WorkTimer.read(store.local), stopped)
        XCTAssertFalse(store.hasLocalChanges)
    }

    func testMonitorIgnoresLogoutAndCancelledWaitAndDoesNotChimeOnFailedSave() async throws {
        let store = try await open()
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight)
        try await TimerCoordinator.monitor(store, now: { self.midnight + 1_499 },
                                           wait: { _ in store.invalidate() }, play: { XCTFail("前の利用者の音") })
        let resumed = try await open()
        XCTAssertEqual(resumed.revision, 0)
        do {
            try await TimerCoordinator.monitor(resumed, now: { self.midnight + 1_499 },
                                               wait: { _ in throw CancellationError() }, play: { XCTFail("監視中止済み") })
            XCTFail("中止されなかった")
        } catch is CancellationError {}
        var at = midnight + 1_499
        try await whileDiskBlocked {
            try await TimerCoordinator.monitor(resumed, now: { at }, wait: { _ in at = self.midnight + 1_500 },
                                               play: { XCTFail("保存前に音が鳴った") })
        }
        XCTAssertEqual(resumed.data, Payload.empty)
        XCTAssertNotNil(try Pomodoro.read(resumed.local)?.deadline)
    }
}

extension TimerTests {
    func testMalformedLastUseBlocksSavingAndRenamingWithoutRewritingOriginalData() throws {
        var local: J = [:]
        try WorkTimer.control(.start, local: &local, expected: nil, now: midnight)
        let running = try XCTUnwrap(WorkTimer.read(local))
        try WorkTimer.control(.stop, local: &local, expected: running, now: midnight + 12)
        let stopped = try XCTUnwrap(WorkTimer.read(local))
        let form = WorkForm(name: "  資料  ", mood: .tired, notes: "続き")
        try form.saveDraft(in: &local, for: stopped.id)
        let original: J = ["id": "a", "workTemplateId": "other", "workName": "元の作業", "mood": "great",
                           "startTime": "2026-12-31T15:00:00Z", "createdAt": "2026-12-31T15:00:00Z", "duration": 8]
        let day = "2027-01-01"
        for bad: J in [.null, true, 3, "壊れた日時", "2027-02-30T12:00:00.000Z", "2027-01-02T12:00:00.000Z余分"] {
            var data = Payload.empty
            data["workTemplates"] = [["name": "資料", "id": "broken", "lastUsedAt": bad, "future": true]]
            data["workSessionHistory"][day] = [original]
            let book = WorkBook(data)
            XCTAssertTrue(book.hasInvalidTemplates)
            XCTAssertTrue(book.templates.isEmpty)
            let initial = data
            var draft = local
            XCTAssertThrowsError(try WorkHistory.save(timer: stopped, form: form, data: &data,
                                                      local: &draft, now: midnight + 20)) {
                XCTAssertEqual($0 as? TimerIssue, .template)
            }
            XCTAssertEqual(data, initial)
            XCTAssertEqual(draft, local)
            data = initial
            XCTAssertThrowsError(try WorkHistory.update(day: day, original: original, form: form, duration: 23,
                                                        data: &data, now: midnight + 20)) {
                XCTAssertEqual($0 as? TimerIssue, .template)
            }
            XCTAssertEqual(data, initial)
        }
    }

    private func prepareDraft(_ store: DailyStore) async throws -> WorkTimer {
        try await store.editLocal { local in
            try WorkTimer.control(.start, local: &local, expected: nil, now: self.midnight)
            let first = try XCTUnwrap(WorkTimer.read(local))
            try WorkTimer.control(.stop, local: &local, expected: first, now: self.midnight + 80)
            let form = WorkForm(name: "前の作業", mood: .good, notes: "途中")
            try form.saveDraft(in: &local, for: first.id)
        }
        return try XCTUnwrap(WorkTimer.read(store.local))
    }

    private func fields(in view: UIView) -> [UITextField] {
        if let field = view as? UITextField { return [field] }
        return view.subviews.flatMap(fields(in:))
    }

    func testFailedExitSaveSurvivesDestroyingAndRecreatingTheWorkScreen() async throws {
        let store = try await open()
        let stopped = try await prepareDraft(store)
        let before = store.local
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }

        func display() async throws -> UITextField {
            let page = NavigationStack { WorkTrackerView() }.environment(store).environment(AppNavigation())
            window.rootViewController = UIHostingController(rootView: page)
            window.isHidden = false
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(250))
            return try XCTUnwrap(fields(in: window).first { $0.text?.hasPrefix("前の作業") == true })
        }

        weak var recovered: WorkDraftInput?
        try await withBlockedStorage {
            let field = try await display()
            field.becomeFirstResponder()
            field.selectedTextRange = field.textRange(from: field.endOfDocument, to: field.endOfDocument)
            field.insertText("を再開")
            XCTAssertEqual(field.text, "前の作業を再開")
            field.resignFirstResponder()
            try await Task.sleep(for: .milliseconds(100))
            window.rootViewController = UIHostingController(rootView: Text("別の画面"))
            try await Task.sleep(for: .milliseconds(500))
            XCTAssertEqual(store.local, before)
            recovered = try XCTUnwrap(store.workDraft.recovery(for: stopped))
            XCTAssertNotNil(recovered?.issue)
            XCTAssertEqual(recovered?.form, WorkForm(name: "前の作業を再開", mood: .good, notes: "途中"))
            let restored = try await display()
            XCTAssertEqual(restored.text, "前の作業を再開")
            XCTAssertNotNil(recovered?.issue)

            let second = UIWindow(windowScene: scene)
            defer { second.isHidden = true }
            let page = NavigationStack { WorkTrackerView() }.environment(store).environment(AppNavigation())
            second.rootViewController = UIHostingController(rootView: page)
            second.isHidden = false
            second.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(250))
            let other = try XCTUnwrap(fields(in: second).first { $0.text?.hasPrefix("前の作業") == true })
            XCTAssertEqual(other.text, "前の作業")
            XCTAssertFalse(other.isEnabled)
            XCTAssertTrue(restored.isEnabled)
            XCTAssertNil(store.workDraft.take(for: stopped))
            XCTAssertEqual(recovered?.form.name, "前の作業を再開")
        }
        let field = try XCTUnwrap(fields(in: window).first { $0.text?.hasPrefix("前の作業") == true })
        field.becomeFirstResponder()
        field.selectedTextRange = field.textRange(from: field.endOfDocument, to: field.endOfDocument)
        field.insertText("した")
        field.resignFirstResponder()
        try await Task.sleep(for: .milliseconds(850))
        XCTAssertEqual(recovered?.saved.name, "前の作業を再開した")
        XCTAssertNil(recovered?.issue)
        XCTAssertNil(store.workDraft.recovery(for: stopped))
        let persisted = try await open()
        XCTAssertEqual(try WorkForm.draft(in: persisted.local, for: stopped.id),
                       WorkForm(name: "前の作業を再開した", mood: .good, notes: "途中"))
        XCTAssertEqual(try WorkTimer.read(persisted.local), stopped)
        XCTAssertEqual(persisted.revision, 0)
    }
}

extension TimerTests {
    func testFailedDraftKeepsInputsAndFailureUntilExplicitRetrySucceedsForOriginalMeasurement() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let old = try WorkForm.draft(in: store.local, for: timer.id)
        let input = WorkDraftInput(old)
        let changed = WorkForm(name: "入力中", mood: .stressed, notes: "未保存のメモ")
        input.form = changed
        try await withBlockedStorage {
            let task = try XCTUnwrap(input.flush(for: timer, store: store))
            await task.value
        }
        let recovered = try XCTUnwrap(store.workDraft.recovery(for: timer))
        XCTAssertEqual(recovered.form, changed)
        XCTAssertEqual(recovered.saved, old)
        XCTAssertNotNil(recovered.issue)
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), old)
        let other = try await open("another")
        XCTAssertNil(other.workDraft.recovery(for: timer))

        var replacement: J = [:]
        try WorkTimer.control(.start, local: &replacement, expected: nil, now: midnight)
        let anotherTimer = try XCTUnwrap(WorkTimer.read(replacement))
        XCTAssertNil(store.workDraft.recovery(for: anotherTimer))
        await recovered.persist(for: timer, store: store)
        XCTAssertNil(store.workDraft.recovery(for: timer))
        XCTAssertNil(recovered.issue)
        XCTAssertEqual(recovered.saved, changed)
        let disk = try await open()
        XCTAssertEqual(try WorkForm.draft(in: disk.local, for: timer.id), changed)
        XCTAssertEqual(try WorkTimer.read(disk.local), timer)
        XCTAssertEqual(disk.data, Payload.empty)
    }

    func testRevertingToOriginalDraftRemovesStaleSaveErrorWithoutWriting() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let saved = try WorkForm.draft(in: store.local, for: timer.id)
        let input = WorkDraftInput(saved)
        input.form = WorkForm(name: "入力を取り消す")
        try await withBlockedStorage {
            await input.persist(for: timer, store: store)
            XCTAssertNotNil(input.issue)
            input.form = saved
            XCTAssertNil(input.issue)
            XCTAssertFalse(input.needsAutosave)
        }
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), saved)
    }

    func testLateFailureAfterDiscardingAPendingDraftCannotRegisterItAgain() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let saved = try WorkForm.draft(in: store.local, for: timer.id)
        let input = WorkDraftInput(saved)
        input.form = WorkForm(name: "画面を離れた後に破棄")
        try await withBlockedStorage {
            let task = try XCTUnwrap(input.flush(for: timer, store: store))
            XCTAssertNotNil(store.workDraft.recovery(for: timer))
            store.workDraft.clear()
            await task.value
            XCTAssertNotNil(input.issue)
            XCTAssertNil(store.workDraft.recovery(for: timer))
        }
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), saved)
    }

    func testLogoutBeforePendingFlushFailsCannotRecreateTheDraftInEitherSession() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let saved = try WorkForm.draft(in: store.local, for: timer.id)
        let edit = WorkDraftInput(saved)
        edit.form = WorkForm(name: "古いセッションの未保存入力")
        let task = try XCTUnwrap(edit.flush(for: timer, store: store))
        XCTAssertEqual(store.workDraft.recovery(for: timer)?.form, edit.form)
        store.invalidate()
        XCTAssertNil(store.workDraft.recovery(for: timer))
        await task.value
        XCTAssertNil(store.workDraft.recovery(for: timer))
        XCTAssertNil(edit.flush(for: timer, store: store))
        let reopened = try await open()
        XCTAssertNil(reopened.workDraft.recovery(for: timer))
        XCTAssertEqual(try WorkForm.draft(in: reopened.local, for: timer.id), saved)
    }

    func testFailedFlushCannotReplaceAnotherEditorsNewerDraftOnRetry() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let saved = try WorkForm.draft(in: store.local, for: timer.id)
        let input = WorkDraftInput(saved)
        input.form = WorkForm(name: "途中", mood: .tired, notes: "未保存")
        try await withBlockedStorage {
            let task = try XCTUnwrap(input.flush(for: timer, store: store))
            await task.value
        }
        let other = WorkForm(name: "別画面の編集", mood: .great, notes: "最新")
        try await store.editLocal { try other.saveDraft(in: &$0, for: timer.id, replacing: saved) }
        let recovered = try XCTUnwrap(store.workDraft.recovery(for: timer))
        recovered.receive(other)
        await recovered.persist(for: timer, store: store)
        XCTAssertNotNil(recovered.issue)
        XCTAssertEqual(recovered.form.notes, "未保存")
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), other)
        XCTAssertEqual(try WorkTimer.read(store.local), timer)
    }
}

extension TimerTests {
    func testTwoDestroyedWorkScreensKeepBothFailedDraftsForTheSameMeasurement() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let before = store.local
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let windows = [UIWindow(windowScene: scene), UIWindow(windowScene: scene)]
        defer { windows.forEach { $0.isHidden = true } }
        for window in windows {
            let screen = NavigationStack { WorkTrackerView() }.environment(store).environment(AppNavigation())
            window.rootViewController = UIHostingController(rootView: screen)
            window.isHidden = false
            window.layoutIfNeeded()
        }
        try await Task.sleep(for: .milliseconds(350))
        try await withBlockedStorage {
            for (window, suffix) in zip(windows, ["A", "B"]) {
                let field = try XCTUnwrap(fields(in: window).first { $0.text == "前の作業" })
                field.becomeFirstResponder()
                field.selectedTextRange = field.textRange(from: field.endOfDocument, to: field.endOfDocument)
                field.insertText(suffix)
                XCTAssertEqual(field.text, "前の作業" + suffix)
                field.resignFirstResponder()
            }
            try await Task.sleep(for: .milliseconds(100))
            for window in windows {
                window.rootViewController = UIHostingController(rootView: Text("別の画面"))
                try await Task.sleep(for: .milliseconds(500))
                let first = try XCTUnwrap(store.workDraft.recovery(for: timer))
                XCTAssertEqual(first.form.name, "前の作業A")
                XCTAssertNotNil(first.issue)
            }
        }
        XCTAssertEqual(store.local, before)
        let disk = try WorkForm.draft(in: before, for: timer.id)
        let edit = WorkDraftInput(disk)
        let state = store.workDraft
        XCTAssertNil(state.take(for: timer))
        let conflict = try XCTUnwrap(state.conflict(for: timer, editor: edit, disk: disk))
        XCTAssertFalse(conflict.locked)
        XCTAssertEqual(conflict.forms, [disk, WorkForm(name: "前の作業A", mood: .good, notes: "途中"),
                                       WorkForm(name: "前の作業B", mood: .good, notes: "途中")])
        XCTAssertEqual(conflict.others.compactMap(\.issue).count, 2)
        let chosen = WorkForm(name: "前の作業A", mood: .good, notes: "途中")
        try await whileDiskBlocked {
            try await state.resolve(conflict, choosing: chosen, editor: edit, store: store)
        }
        XCTAssertEqual(state.conflict(for: timer, editor: edit, disk: disk), conflict)
        try await state.resolve(conflict, choosing: chosen, editor: edit, store: store)
        XCTAssertNil(state.recovery(for: timer))
        XCTAssertNil(state.conflict(for: timer, editor: edit, disk: chosen))
        XCTAssertEqual(edit.form, chosen)
        let reopened = try await open()
        XCTAssertEqual(try WorkForm.draft(in: reopened.local, for: timer.id), chosen)
        XCTAssertEqual(try WorkTimer.read(reopened.local), timer)
        XCTAssertEqual(reopened.revision, 0)
    }

    func testAnotherEditorsSuccessfulExitFlushDoesNotRemoveAnEarlierFailedDraft() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let before = try WorkForm.draft(in: store.local, for: timer.id)
        let first = WorkDraftInput(before)
        let second = WorkDraftInput(before)
        first.form = WorkForm(name: "資料", mood: .good, notes: "前半")
        second.form = WorkForm(name: "資料", mood: .great, notes: "後半")
        try await withBlockedStorage {
            let task = try XCTUnwrap(first.flush(for: timer, store: store))
            await task.value
            XCTAssertNotNil(first.issue)
        }
        let task = try XCTUnwrap(second.flush(for: timer, store: store))
        await task.value
        XCTAssertNil(second.issue)
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), second.form)
        XCTAssertEqual(store.workDraft.recovery(for: timer)?.form, first.form)
        XCTAssertNotNil(store.workDraft.recovery(for: timer)?.issue)
        let recovered = try XCTUnwrap(store.workDraft.take(for: timer))
        recovered.receive(second.form)
        let conflict = try XCTUnwrap(store.workDraft.conflict(for: timer, editor: recovered, disk: second.form))
        XCTAssertEqual(conflict.forms, [second.form, first.form])
        try await store.workDraft.resolve(conflict, choosing: second.form, editor: recovered, store: store)
        XCTAssertEqual(recovered.form, second.form)
        XCTAssertNil(store.workDraft.recovery(for: timer))
    }
}

extension TimerTests {
    func testARecoveredDraftIsExclusiveAndAnotherWindowCannotReplaceOrFinishIt() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let disk = try WorkForm.draft(in: store.local, for: timer.id)
        let first = WorkDraftInput(disk)
        let second = WorkDraftInput(disk)
        first.form = WorkForm(name: "先の入力", mood: .good, notes: "A")
        second.form = WorkForm(name: "次の入力", mood: .great, notes: "B")
        let state = store.workDraft
        try await withBlockedStorage {
            let task = try XCTUnwrap(first.flush(for: timer, store: store))
            await task.value
        }
        let recovered = try XCTUnwrap(state.take(for: timer))
        XCTAssertNil(state.take(for: timer))
        XCTAssertNil(state.conflict(for: timer, editor: recovered, disk: disk))
        let locked = try XCTUnwrap(state.conflict(for: timer, editor: second, disk: disk))
        XCTAssertTrue(locked.locked)
        XCTAssertThrowsError(try state.requireResolved(for: timer, editor: second, local: store.local))
        do {
            try await state.resolve(locked, choosing: second.form, editor: second, store: store)
            XCTFail("別の画面が復旧中の編集を破棄した")
        } catch ProfileError.conflict {}
        let task = try XCTUnwrap(second.flush(for: timer, store: store))
        await task.value
        XCTAssertNotNil(second.issue)
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), disk)
        XCTAssertEqual(recovered.form.name, "先の入力")
        let ready = try XCTUnwrap(state.conflict(for: timer, editor: recovered, disk: disk))
        XCTAssertFalse(ready.locked)
        let chosen = second.form
        try await state.resolve(ready, choosing: chosen, editor: recovered, store: store)
        XCTAssertEqual(recovered.form, chosen)
        XCTAssertNil(recovered.issue)
        XCTAssertNil(state.recovery(for: timer))
        try state.requireResolved(for: timer, editor: recovered, local: store.local)
    }

    func testConflictChoiceRequiresUnchangedDraftsAndIgnoresEarlierMeasurementAndSession() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let disk = try WorkForm.draft(in: store.local, for: timer.id)
        let editor = WorkDraftInput(disk)
        let state = store.workDraft
        var old: WorkDraftConflict?
        try await withBlockedStorage {
            for name in ["A", "B", "C"] {
                let input = WorkDraftInput(disk)
                input.form = WorkForm(name: name)
                let task = try XCTUnwrap(input.flush(for: timer, store: store))
                await task.value
                if name == "B" { old = state.conflict(for: timer, editor: editor, disk: disk) }
            }
        }
        let stale = try XCTUnwrap(old)
        do {
            try await state.resolve(stale, choosing: disk, editor: editor, store: store)
            XCTFail("選択後に増えた入力まで破棄した")
        } catch ProfileError.conflict {}
        let current = try XCTUnwrap(state.conflict(for: timer, editor: editor, disk: disk))
        XCTAssertEqual(current.forms.map(\.name), ["前の作業", "A", "B", "C"])
        try await store.editLocal { try WorkTimer.control(.discard, local: &$0, expected: timer, now: self.midnight + 85) }
        state.finish(timer)
        XCTAssertNil(state.recovery(for: timer))
        do {
            try await state.resolve(current, choosing: disk, editor: editor, store: store)
            XCTFail("計測を破棄した後に下書きが復活した")
        } catch ProfileError.conflict {}
        XCTAssertNil(try WorkTimer.read(store.local))
        store.invalidate()
        do {
            try await state.resolve(current, choosing: disk, editor: editor, store: store)
            XCTFail("ログアウト後に下書きが復活した")
        } catch ProfileError.inactive {}
        let reopened = try await open()
        XCTAssertEqual(reopened.local, [:])
    }
}

extension TimerTests {
    func testIdenticalFailedDraftsNeedOneRetryAndCannotReturnAfterSuccess() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let disk = try WorkForm.draft(in: store.local, for: timer.id)
        let form = WorkForm(name: "同じ入力", mood: .normal, notes: "同じメモ")
        try await withBlockedStorage {
            for _ in 0..<2 {
                let editor = WorkDraftInput(disk)
                editor.form = form
                let task = try XCTUnwrap(editor.flush(for: timer, store: store))
                await task.value
            }
        }
        let editor = try XCTUnwrap(store.workDraft.take(for: timer))
        XCTAssertNil(store.workDraft.conflict(for: timer, editor: editor, disk: disk))
        await editor.persist(for: timer, store: store)
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), form)
        XCTAssertNil(store.workDraft.take(for: timer))
        XCTAssertNil(store.workDraft.recovery(for: timer))
    }
}

extension TimerTests {
    func testSuccessfulWriteClearsMatchingDetachedDraftsOnly() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let disk = try WorkForm.draft(in: store.local, for: timer.id)
        let same = WorkForm(name: "作業", mood: .good, notes: "表")
        let different = WorkForm(name: "作業", mood: .good, notes: "裏")
        try await withBlockedStorage {
            for form in [same, different] {
                let input = WorkDraftInput(disk)
                input.form = form
                let task = try XCTUnwrap(input.flush(for: timer, store: store))
                await task.value
            }
        }
        let editor = WorkDraftInput(disk)
        editor.form = same
        await editor.persist(for: timer, store: store)
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), same)
        XCTAssertEqual(store.workDraft.take(for: timer)?.form, different)
        XCTAssertNotNil(store.workDraft.recovery(for: timer)?.issue)
        store.invalidate()
        XCTAssertNil(store.workDraft.recovery(for: timer))
    }
}

extension TimerTests {
    func testDraftOptionsSpeakAndConfirmBlankNamesMoodAndNotesWithIndependentIdentifiers() {
        let empty = WorkDraftChoice(index: 0, form: WorkForm(name: " 　", notes: "\n"))
        let first = WorkDraftChoice(index: 1, form: WorkForm(name: "資料", mood: .great, notes: "表"))
        let second = WorkDraftChoice(index: 2, form: WorkForm(name: "資料", mood: .great, notes: "裏"))
        let third = WorkDraftChoice(index: 3, form: WorkForm(name: "資料", mood: .tired, notes: "裏"))
        XCTAssertEqual([empty, first, second, third].map(\.id), [
            "work.draft.choice.0", "work.draft.choice.1", "work.draft.choice.2", "work.draft.choice.3"
        ])
        XCTAssertEqual(empty.name, "作業名なし")
        for (option, expected) in [
            (empty, ["保存済み", "作業名なし", "普通", "メモなし"]),
            (first, ["未保存 1", "資料", "絶好調", "表"]),
            (second, ["未保存 2", "資料", "絶好調", "裏"]),
            (third, ["未保存 3", "資料", "疲れた", "裏"])
        ] {
            for detail in expected {
                XCTAssertTrue(option.actionLabel.contains(detail), detail)
                XCTAssertTrue(option.confirmation.contains(detail), detail)
            }
            XCTAssertTrue(option.actionLabel.contains("使う"))
            XCTAssertTrue(option.confirmation.contains("元に戻せません"))
        }
    }
}

extension TimerTests {
    private func workScreens(_ store: DailyStore, count: Int) async throws -> [UIWindow] {
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let windows = (0..<count).map { _ in UIWindow(windowScene: scene) }
        for window in windows {
            let screen = NavigationStack { WorkTrackerView() }.environment(store).environment(AppNavigation())
            window.rootViewController = UIHostingController(rootView: screen)
            window.isHidden = false
            window.layoutIfNeeded()
        }
        try await Task.sleep(for: .milliseconds(320))
        return windows
    }

    private func appendWorkName(_ suffix: String, in window: UIWindow) throws {
        let field = try XCTUnwrap(fields(in: window).first { $0.text == "前の作業" })
        field.becomeFirstResponder()
        field.selectedTextRange = field.textRange(from: field.endOfDocument, to: field.endOfDocument)
        field.insertText(suffix)
        field.resignFirstResponder()
        XCTAssertEqual(field.text, "前の作業" + suffix)
    }

    func testResumeBeforeAutosaveAllowsImmediateStopAndShowsLatestDraft() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let disk = try WorkForm.draft(in: store.local, for: timer.id)
        let windows = try await workScreens(store, count: 1)
        let window = try XCTUnwrap(windows.first)
        defer { window.isHidden = true }
        try appendWorkName("を再開", in: window)
        let edited = WorkForm(name: "前の作業を再開", mood: .good, notes: "途中")
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), disk)
        try await store.editLocal { local in
            try edited.saveDraft(in: &local, for: timer.id, replacing: disk)
            try WorkTimer.control(.start, local: &local, expected: timer, now: self.midnight + 90)
        }
        let running = try XCTUnwrap(WorkTimer.read(store.local))
        try await Task.sleep(for: .milliseconds(100))
        XCTAssertTrue(fields(in: window).allSatisfy { $0.text?.hasPrefix("前の作業") != true })
        let latest = try WorkForm.draft(in: store.local, for: timer.id)
        XCTAssertEqual(latest, edited)
        // 再開直前の画面が閉じるときに持っていた入力から判定してもストップを止めない。
        XCTAssertNil(store.workDraft.conflict(for: running, editor: WorkDraftInput(disk), disk: latest))
        try await store.editLocal { local in
            try WorkTimer.control(.stop, local: &local, expected: running, now: self.midnight + 91)
        }
        try await Task.sleep(for: .milliseconds(250))
        let field = try XCTUnwrap(fields(in: window).first { $0.text == edited.name })
        XCTAssertTrue(field.isEnabled)
        XCTAssertEqual(try WorkTimer.read(store.local)?.elapsed, 81_000)
        XCTAssertNil(store.workDraft.recovery(for: timer))
    }

    func testFailedVisibleAutosaveBlocksOtherEditorAndSurvivesConcurrentResumeAndStop() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let disk = try WorkForm.draft(in: store.local, for: timer.id)
        let windows = try await workScreens(store, count: 2)
        defer { windows.forEach { $0.isHidden = true } }
        let failed = WorkForm(name: "前の作業A", mood: .good, notes: "途中")
        try await withBlockedStorage {
            try appendWorkName("A", in: windows[0])
            try await Task.sleep(for: .milliseconds(750))
            XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), disk)
            let other = WorkDraftInput(disk)
            XCTAssertThrowsError(try store.workDraft.requireResolved(for: timer, editor: other, local: store.local)) {
                XCTAssertEqual($0 as? ProfileError, .conflict)
            }
        }

        // すでに別画面が処理を始めていた場合も含め、同じ計測の版だけを更新する。
        try await store.editLocal { local in
            try WorkTimer.control(.start, local: &local, expected: timer, now: self.midnight + 90)
        }
        try await Task.sleep(for: .milliseconds(220))
        let running = try XCTUnwrap(WorkTimer.read(store.local))
        XCTAssertNil(store.workDraft.conflict(for: running, editor: WorkDraftInput(disk), disk: disk))
        try await store.editLocal { local in
            try WorkTimer.control(.stop, local: &local, expected: running, now: self.midnight + 100)
        }
        try await Task.sleep(for: .milliseconds(450))
        let stopped = try XCTUnwrap(WorkTimer.read(store.local))
        XCTAssertEqual(stopped.id, timer.id)
        XCTAssertNotEqual(stopped, timer)
        let restored = windows.flatMap { fields(in: $0) }.filter { $0.text == failed.name }
        XCTAssertEqual(restored.count, 1)
        XCTAssertEqual(restored.first?.isEnabled, true)
        let recovered = try XCTUnwrap(store.workDraft.recovery(for: stopped))
        XCTAssertEqual(recovered.form, failed)
        XCTAssertNotNil(recovered.issue)
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), disk)
        await recovered.persist(for: stopped, store: store)
        XCTAssertEqual(try WorkForm.draft(in: store.local, for: timer.id), failed)
        XCTAssertNil(store.workDraft.recovery(for: stopped))
        XCTAssertEqual(try WorkTimer.read(store.local)?.elapsed, 90_000)
    }
}

extension TimerTests {
    func testOnlyNaturalCompletionPreservesAnExistingNotificationUntilTheNextOperation() async throws {
        let store = try await open()
        let due = midnight + 0.125
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: due - 1_500)
        let alarm = try XCTUnwrap(TimerCoordinator.alarm(in: store, now: due - 1))
        try await TimerCoordinator.reconcile(store, now: due)
        XCTAssertNil(TimerCoordinator.alarm(in: store, now: due))
        XCTAssertEqual(TimerCoordinator.finishingAlarm(in: store, now: due + 0.75), alarm)
        XCTAssertNil(TimerCoordinator.finishingAlarm(in: store, now: due + 3))
        XCTAssertEqual(store.data["pomodoroHistory"]["2027-01-01"], ["date": "2027-01-01", "completedPomodoros": 1])
        store.invalidate()
        let reloaded = try await open()
        XCTAssertEqual(TimerCoordinator.finishingAlarm(in: reloaded, now: due + 0.8), alarm)
        try await TimerCoordinator.control(.start, store: reloaded, expected: Pomodoro.read(reloaded.local), now: due + 0.9)
        XCTAssertNil(TimerCoordinator.finishingAlarm(in: reloaded, now: due + 1))
        XCTAssertEqual(TimerCoordinator.alarm(in: reloaded, now: due + 1)?.phase, .break)
        XCTAssertNil(reloaded.local[Pomodoro.key].fields["completedAlarm"])
    }

    func testOldAndCorruptCompletionHintsCannotCorruptTimerOrCreateAnAlarm() async throws {
        let store = try await open()
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: midnight - 1_500)
        try await TimerCoordinator.reconcile(store, now: midnight)
        let ready = try XCTUnwrap(Pomodoro.read(store.local))
        try await store.editLocal { $0[Pomodoro.key].fields.removeValue(forKey: "completedAlarm") }
        XCTAssertNil(TimerCoordinator.finishingAlarm(in: store, now: midnight))
        XCTAssertEqual(try Pomodoro.read(store.local), ready)
        try await store.editLocal { $0[Pomodoro.key]["completedAlarm"] = ["phase": "focus", "id": 1, "due": "x"] }
        XCTAssertNil(TimerCoordinator.finishingAlarm(in: store, now: midnight))
        XCTAssertEqual(try Pomodoro.read(store.local), ready)
        try await TimerCoordinator.control(.start, store: store, expected: ready, now: midnight + 1)
        XCTAssertEqual(TimerCoordinator.alarm(in: store, now: midnight + 2)?.date, midnight + 301)
    }
}

extension TimerTests {
    func testSecondWindowCannotEditDuringFinishAndRecoversAfterFailure() async throws {
        let store = try await open()
        let timer = try await prepareDraft(store)
        let saved = try WorkForm.draft(in: store.local, for: timer.id)
        let first = WorkDraftInput(saved)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let second = UIWindow(windowScene: scene)
        defer { second.isHidden = true }
        let page = NavigationStack { WorkTrackerView() }.environment(store).environment(AppNavigation())
        second.rootViewController = UIHostingController(rootView: page)
        second.isHidden = false
        second.layoutIfNeeded()
        try await Task.sleep(for: .milliseconds(300))
        let field = try XCTUnwrap(fields(in: second).first { $0.text == "前の作業" })
        XCTAssertTrue(field.isEnabled)
        do {
            try await store.workDraft.withFinalization(of: timer, editor: first) {
                try store.workDraft.requireResolved(for: timer, editor: first, local: store.local)
                try await Task.sleep(for: .milliseconds(250))
                XCTAssertFalse(field.isEnabled)
                XCTAssertThrowsError(try store.workDraft.requireAvailable(for: timer, editor: WorkDraftInput(saved)))
                throw CancellationError()
            }
            XCTFail("キャンセル後に処理を続行した")
        } catch is CancellationError {}
        try await Task.sleep(for: .milliseconds(250))
        XCTAssertTrue(field.isEnabled)
        XCTAssertEqual(field.text, "前の作業")
        XCTAssertEqual(try WorkTimer.read(store.local), timer)
        let other = WorkDraftInput(saved)
        other.form.notes = "先に入力済みのメモ"
        store.workDraft.changed(other, for: timer)
        do {
            try await store.workDraft.withFinalization(of: timer, editor: first) {
                try store.workDraft.requireResolved(for: timer, editor: first, local: store.local)
            }
            XCTFail("別画面の未保存メモがあるのに確定できた")
        } catch ProfileError.conflict {}
        XCTAssertNoThrow(try store.workDraft.requireAvailable(for: timer, editor: other))
        XCTAssertEqual(other.form.notes, "先に入力済みのメモ")
    }
}
