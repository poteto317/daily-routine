import Foundation

/// 保存はミリ秒、履歴への確定は合計を秒に切り捨てる。休止のたびに端数を捨てない。
struct WorkTimer: Equatable {
    enum Action { case start, stop, discard }

    static let key = "workStopwatch"
    private static let validTime = 0..<253_402_268_400_000
    let id: String
    private let version: String
    let start: Int
    private let resumed: Int
    let elapsed: Int
    let end: Int?
    var running: Bool { end == nil }
    var anchor: Date? { running ? Date(timeIntervalSince1970: Double(resumed - elapsed) / 1_000) : nil }

    static func milliseconds(_ now: Date) -> Int? {
        let raw = now.timeIntervalSince1970 * 1_000
        // Date の内部基準日との変換で整数境界を下回ったときだけ丸め誤差を吸収する。
        let time = abs(raw - raw.rounded()) <= raw.ulp ? raw.rounded() : raw.rounded(.down)
        guard let value = Int(exactly: time),
              validTime.contains(value) else { return nil }
        return value
    }

    func seconds(at now: Date) -> Int {
        guard running, let time = Self.milliseconds(now) else { return elapsed / 1_000 }
        return (elapsed + max(0, time - resumed)) / 1_000
    }

    static func read(_ local: J) throws -> WorkTimer? {
        guard let row = local.fields[key] else {
            guard local.fields[WorkForm.key] == nil else { throw TimerIssue.draft }
            return nil
        }
        guard let id = row["id"].string, !id.isEmpty,
              let version = row["version"].string, !version.isEmpty,
              let start = row["start"].int, validTime.contains(start),
              let resumed = row["resumed"].int, validTime.contains(resumed), resumed >= start,
              let elapsed = row["elapsed"].int, elapsed >= 0 else { throw TimerIssue.stopwatch }
        var end: Int?
        if let stop = row.fields["end"] {
            guard let value = stop.int, validTime.contains(value), value >= resumed,
                  elapsed >= value - resumed else { throw TimerIssue.stopwatch }
            end = value
        }
        guard elapsed <= (end ?? resumed) - start else { throw TimerIssue.stopwatch }
        return WorkTimer(id: id, version: version, start: start, resumed: resumed, elapsed: elapsed, end: end)
    }

    static func control(_ action: Action, local: inout J, expected: WorkTimer?, now: Date) throws {
        guard try read(local) == expected else { return }
        guard let time = milliseconds(now) else { throw TimerIssue.clock }
        let version = UUID().uuidString
        switch action {
        case .start:
            if let expected {
                guard let end = expected.end else { return }
                guard time >= end else { throw TimerIssue.clock }
                local[key]["resumed"] = .int(time)
                local[key]["version"] = .string(version)
                local[key].fields.removeValue(forKey: "end")
            } else {
                local[key] = [
                    "id": .string("ws-" + UUID().uuidString), "version": .string(version),
                    "start": .int(time), "resumed": .int(time), "elapsed": 0
                ]
            }
        case .stop:
            guard let expected, expected.running else { return }
            guard time >= expected.resumed else { throw TimerIssue.clock }
            local[key]["version"] = .string(version)
            local[key]["elapsed"] = .int(expected.elapsed + time - expected.resumed)
            local[key]["end"] = .int(time)
        case .discard:
            clear(&local)
        }
    }

    static func clear(_ local: inout J) {
        local.fields.removeValue(forKey: key)
        local.fields.removeValue(forKey: WorkForm.key)
    }
}

struct WorkForm: Equatable {
    static let key = "workForm"
    var name = ""
    var mood = WorkMood.normal
    var notes = ""

    private static let whitespace = CharacterSet.whitespacesAndNewlines.union(.init(charactersIn: "\u{feff}"))
    var title: String { name.trimmingCharacters(in: Self.whitespace) }
    var memo: String { notes.trimmingCharacters(in: Self.whitespace) }

    static func draft(in local: J, for id: String) throws -> WorkForm {
        guard let row = local.fields[key] else { return WorkForm() }
        guard row["id"].string == id, let name = row["name"].string, let notes = row["notes"].string,
              let value = row["mood"].string, let mood = WorkMood(rawValue: value) else { throw TimerIssue.draft }
        return WorkForm(name: name, mood: mood, notes: notes)
    }

    func saveDraft(in local: inout J, for id: String, replacing expected: WorkForm? = nil) throws {
        guard let timer = try WorkTimer.read(local), timer.id == id, !timer.running else { throw ProfileError.conflict }
        let current = try Self.draft(in: local, for: id)
        if let expected, current != expected, current != self { throw ProfileError.conflict }
        local[Self.key] = ["id": .string(id), "name": .string(name), "mood": .string(mood.rawValue), "notes": .string(notes)]
    }
}
