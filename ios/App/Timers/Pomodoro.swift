import Foundation

enum TimerIssue: LocalizedError {
    case clock, settings, pomodoro, count, stopwatch, draft, template, session, name, duration

    var errorDescription: String? {
        switch self {
        case .clock: "計測時刻が前後しています。端末の日時を確認してください。"
        case .settings: "集中は1〜90分、休憩は1〜30分の整数に設定してください。"
        case .pomodoro: "端末のポモドーロタイマーを読み取れません。"
        case .count: "終了日のポモドーロの回数または日付が不正です。履歴は変更していません。"
        case .stopwatch: "端末の作業タイマーを読み取れません。"
        case .draft: "作業記録の下書きを読み取れません。"
        case .template: "作業テンプレートの形式または識別子が不正です。"
        case .session: "作業履歴の日時、識別子または記録の内容が不正です。"
        case .name: "作業名を入力してください。"
        case .duration: "作業時間には0以上の秒数を整数で入力してください。"
        }
    }
}

/// 計測開始時に区間の長さを固定する。停止中の残り秒数には秒未満も残す。
struct Pomodoro: Equatable {
    enum Phase: String { case idle, focus, `break` }
    enum Action { case start, pause, reset, skip }

    struct Settings: Equatable {
        var focus: Int
        var rest: Int

        init(_ data: J) throws {
            let settings = data["settings"].fields
            guard let focus = (settings["pomodoroFocusMinutes"] ?? 25).int, TimeSetting.focus.range.contains(focus),
                  let rest = (settings["pomodoroBreakMinutes"] ?? 5).int, TimeSetting.rest.range.contains(rest)
            else { throw TimerIssue.settings }
            self.focus = focus
            self.rest = rest
        }

        func minutes(for phase: Phase) -> Int { phase == .break ? rest : focus }
    }

    static let key = "pomodoroTimer"
    private static let validTime: Range<Double> = 0..<253_402_268_400
    let id: String
    let phase: Phase
    let minutes: Int
    let remaining: TimeInterval
    let deadline: Date?
    let paused: Bool

    // Web の getCompletionTransition / getProgressPercentage と同じ計算。
    static func completion(_ phase: Phase, focusMinutes: Int, breakMinutes: Int)
        -> (nextState: Phase, nextTimeLeft: Int, shouldIncrementPomodoros: Bool) {
        phase == .focus ? (.break, breakMinutes * 60, true) : (.focus, focusMinutes * 60, false)
    }

    static func progress(_ phase: Phase, timeLeft: Double, focusMinutes: Int, breakMinutes: Int) -> Double {
        let total = Double(phase == .break ? breakMinutes : focusMinutes) * 60
        return (total - timeLeft) / total * 100
    }

    static func count(on day: String, in data: J) throws -> Int {
        guard case .object(let rows) = data["pomodoroHistory"] else { throw TimerIssue.count }
        guard let row = rows[day] else { return 0 }
        guard row.fields["date"] == nil || row["date"].string == day,
              let count = row["completedPomodoros"].int, (0...9_007_199_254_740_991).contains(count)
        else { throw TimerIssue.count }
        return count
    }

    func left(at now: Date) -> TimeInterval {
        guard let deadline else { return remaining }
        return max(0, min(remaining, deadline.timeIntervalSince(now)))
    }

    static func read(_ local: J) throws -> Pomodoro? {
        guard let row = local.fields[key] else { return nil }
        guard let id = row["id"].string, !id.isEmpty,
              let value = row["phase"].string, let phase = Phase(rawValue: value), phase != .idle,
              let minutes = row["minutes"].int, (phase == .break ? TimeSetting.rest : .focus).range.contains(minutes),
              let remaining = row["remaining"].double, remaining > 0, remaining <= Double(minutes * 60),
              let paused = row["paused"].bool else { throw TimerIssue.pomodoro }
        var deadline: Date?
        if let due = row.fields["due"] {
            guard !paused, let seconds = due.double, validTime.contains(seconds)
            else { throw TimerIssue.pomodoro }
            deadline = Date(timeIntervalSince1970: seconds)
        } else if !paused && remaining != Double(minutes * 60) {
            throw TimerIssue.pomodoro
        }
        return Pomodoro(id: id, phase: phase, minutes: minutes, remaining: remaining,
                        deadline: deadline, paused: paused)
    }

    func save(to local: inout J) {
        var row: J = ["id": .string(id), "phase": .string(phase.rawValue), "minutes": .int(minutes),
                      "remaining": .double(remaining), "paused": .bool(paused)]
        if let deadline { row["due"] = .double(deadline.timeIntervalSince1970) }
        local[Self.key] = row
    }

    static func ready(_ phase: Phase, data: J) throws -> Pomodoro {
        let minutes = try Settings(data).minutes(for: phase)
        return Pomodoro(id: UUID().uuidString, phase: phase, minutes: minutes,
                        remaining: Double(minutes * 60), deadline: nil, paused: false)
    }

    static func apply(_ action: Action, to current: Pomodoro?, data: J, local: inout J, now: Date) throws {
        guard validTime.contains(now.timeIntervalSince1970) else { throw TimerIssue.clock }
        switch action {
        case .start:
            guard current?.deadline == nil else { return }
            let timer: Pomodoro
            if let current, current.paused { timer = current }
            else { timer = try ready(current?.phase ?? .focus, data: data) }
            let deadline = now + timer.remaining
            guard validTime.contains(deadline.timeIntervalSince1970) else { throw TimerIssue.clock }
            Pomodoro(id: UUID().uuidString, phase: timer.phase, minutes: timer.minutes,
                     remaining: timer.remaining, deadline: deadline, paused: false).save(to: &local)
        case .pause:
            guard let current, let deadline = current.deadline else { return }
            guard deadline.timeIntervalSince(now) <= current.remaining + 0.000_001 else { throw TimerIssue.clock }
            Pomodoro(id: current.id, phase: current.phase, minutes: current.minutes,
                     remaining: current.left(at: now), deadline: nil, paused: true).save(to: &local)
        case .reset:
            local.fields.removeValue(forKey: key)
        case .skip:
            guard current?.phase == .focus else { return }
            try ready(.break, data: data).save(to: &local)
        }
    }
}

extension Pomodoro {
    /// 編集対象の2項目だけを照合し、テーマなどの並行変更を残す。
    struct MinuteDraft: Identifiable {
        let id = UUID()
        private let focus: J?
        private let rest: J?
        var initialFocus: String { String(focus?.int ?? 25) }
        var initialRest: String { String(rest?.int ?? 5) }

        init(_ data: J) {
            let fields = data["settings"].fields
            focus = fields["pomodoroFocusMinutes"]
            rest = fields["pomodoroBreakMinutes"]
        }

        func save(focus: Int, rest: Int, in data: inout J) throws {
            guard TimeSetting.focus.range.contains(focus), TimeSetting.rest.range.contains(rest) else { throw TimerIssue.settings }
            guard case .object(let fields) = data["settings"],
                  self.focus == fields["pomodoroFocusMinutes"], self.rest == fields["pomodoroBreakMinutes"]
            else { throw ProfileError.conflict }
            data["settings"]["pomodoroFocusMinutes"] = .int(focus)
            data["settings"]["pomodoroBreakMinutes"] = .int(rest)
        }
    }
}
