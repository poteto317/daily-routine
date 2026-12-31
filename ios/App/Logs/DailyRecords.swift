import Foundation

enum LogKind: String {
    case journal = "journalHistory", weekly = "weeklyLogHistory", meal = "mealHistory"
    case weight = "weightHistory", workout = "workoutRecordHistory"

    var multiple: Bool { self != .weekly && self != .weight }

    var prefix: String {
        switch self {
        case .journal: "journal"
        case .weekly: "weekly-log"
        case .meal: "meal"
        case .weight: "weight"
        case .workout: "workout"
        }
    }

    var sortField: String {
        switch self {
        case .meal: "time"
        case .workout: "createdAt"
        default: "updatedAt"
        }
    }
}

/// 編集開始時の内容を保持し、同一時刻の同期や履歴復元も検出する。
struct LogEntry: Equatable {
    let kind: LogKind
    let day: String
    let value: J

    var id: String { text("id") }
    var rowKey: String { day + ":" + id }
    func text(_ field: String) -> String { value[field].string ?? "" }
}

struct LogIssue: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
    static let changed = Self("記録が変更または削除されました。最新の記録を開き直してください。")
    static let invalid = Self("この日の記録形式を確認できないため、変更を中止しました。")
}

/// 読めなかった日を空の日と区別し、原文に触れずほかの日だけを表示する。
struct LogHistory {
    let entries: [LogEntry]
    let invalidDays: Set<String>

    func isInvalid(_ day: String) -> Bool { invalidDays.contains(day) }
}

enum DailyRecords {
    static func entries(_ kind: LogKind, in data: J) -> [LogEntry] {
        history(kind, in: data).entries
    }

    static func history(_ kind: LogKind, in data: J) -> LogHistory {
        var result: [LogEntry] = []
        var invalid: Set<String> = []
        for (day, bucket) in data[kind.rawValue].fields {
            guard JST.date(day) != nil, kind != .weekly || LogCalendar.monday(day) == day,
                  let values = try? rows(bucket, kind: kind) else {
                invalid.insert(day)
                continue
            }
            for value in values {
                result.append(LogEntry(kind: kind, day: day, value: value))
            }
        }
        let field = kind.sortField
        result.sort {
            $0.day == $1.day ? $0.text(field) > $1.text(field) : $0.day > $1.day
        }
        return LogHistory(entries: result, invalidDays: invalid)
    }

    static func invalidWeight(on day: String, in data: J) -> Bool {
        (try? rows(data["weightHistory"].fields[day], kind: .weight)) == nil
    }

    private static func rows(_ bucket: J?, kind: LogKind) throws -> [J] {
        guard let bucket else { return [] }
        switch bucket {
        case .object where !kind.multiple || kind == .journal:
            if kind == .weight, (bucket["weight"].double ?? 0) <= 0 { throw LogIssue.invalid }
            return [bucket]
        case .array(let values) where kind.multiple:
            guard values.allSatisfy({ if case .object = $0 { true } else { false } }) else {
                throw LogIssue.invalid
            }
            return values
        default: throw LogIssue.invalid
        }
    }

    private static func locate(_ original: LogEntry, among rows: [J]) throws -> Int {
        let candidates = rows.indices.filter { rows[$0]["id"] == original.value["id"] }
        guard candidates.count == 1, let index = candidates.first, rows[index] == original.value else {
            throw LogIssue.changed
        }
        return index
    }

    static func delete(_ entry: LogEntry, in data: inout J) throws {
        let key = entry.kind.rawValue
        var before = try rows(data[key].fields[entry.day], kind: entry.kind)
        let index = try locate(entry, among: before)
        before.remove(at: index)
        data[key].fields[entry.day] = before.isEmpty ? nil : .array(before)
    }

    /// 更新対象の日だけを書き直す。別日への移動では移動先の検証が済むまで元の記録を外さない。
    static func write(_ kind: LogKind, in data: inout J, day: String, original: LogEntry?, now: Date,
                      update: (inout J) throws -> Void) throws {
        guard JST.date(day) != nil else { throw LogIssue("実在する日付を選んでください。") }
        guard case .object(var history) = data[kind.rawValue] else { throw LogIssue.invalid }
        let timestamp = J.string(JST.iso(now))
        var record = original?.value ?? [
            "id": .string(kind.prefix + "-" + UUID().uuidString), "createdAt": timestamp
        ]
        try update(&record)
        record[kind == .weekly ? "weekStart" : "date"] = .string(day)
        record["updatedAt"] = timestamp

        var target = try rows(history[day], kind: kind)
        if let original {
            guard original.kind == kind else { throw LogIssue.changed }
            if original.day == day {
                let index = try locate(original, among: target)
                target[index] = record
            } else {
                guard kind.multiple, !target.contains(where: { $0["id"] == record["id"] }) else {
                    throw LogIssue.changed
                }
                var before = try rows(history[original.day], kind: kind)
                let index = try locate(original, among: before)
                before.remove(at: index)
                history[original.day] = before.isEmpty ? nil : .array(before)
                target.append(record)
            }
        } else {
            guard kind.multiple || target.isEmpty else { throw LogIssue.changed }
            target.append(record)
        }
        history[day] = kind.multiple ? .array(target) : record
        data[kind.rawValue] = .object(history)
    }
}
