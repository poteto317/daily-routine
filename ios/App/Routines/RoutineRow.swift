import Foundation

struct RoutineIssue: LocalizedError {
    let message: String

    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }

    static let changed = RoutineIssue("予定が変更されました。最新の内容を確認してやり直してください。")
    static let malformed = RoutineIssue("曜日、時刻または識別子を読み取れない予定があります。設定からバックアップを確認してください。")
}

enum RoutineCategory: String, CaseIterable {
    case hobby, life, health, study, work, other

    var label: String {
        switch self {
        case .hobby: "趣味"
        case .life: "生活"
        case .health: "健康"
        case .study: "勉強"
        case .work: "仕事"
        case .other: "その他"
        }
    }
}

struct RoutineRow: Equatable, Identifiable {
    var json: J

    var id: String { json["id"].string ?? "" }
    var group: String { json["groupId"].string ?? id }
    var day: Int { json["daysOfWeek"].items.first?.int ?? -1 }
    var title: String { json["title"].string ?? "" }
    var category: RoutineCategory { RoutineCategory(rawValue: json["category"].string ?? "") ?? .other }
    var start: String { Schedule.storedTime(json) }
    var duration: Int { json["duration"].int ?? 30 }
    var order: Int { json["sortOrder"].int ?? 0 }
    var goal: Int? { json["weeklyGoal"]["targetPerWeek"].int }
    var detail: String { json["description"].string ?? "" }
    var notification: Int? { json["notificationMinutes"].int }

    static func new(_ fields: J, group: String, day: Int, order: Int, now: String) -> RoutineRow {
        var json = fields
        json["id"] = .string(UUID().uuidString)
        json["groupId"] = .string(group)
        json["daysOfWeek"] = [.int(day)]
        json["sortOrder"] = .int(order)
        json["isCompleted"] = false
        json["createdAt"] = .string(now)
        json["updatedAt"] = .string(now)
        return RoutineRow(json: json)
    }

    static func visible(_ rows: [Self], day: Int, category: RoutineCategory?, completed: Set<String>) -> [Self] {
        rows.filter { $0.day == day && (category == nil || $0.category == category) }
            .sorted { left, right in
                let done = completed.contains(left.id)
                if done != completed.contains(right.id) { return !done }
                return left.start < right.start
            }
    }
}

/// 編集開始時点で対象とその兄弟を固定し、曜日の追加や週目標の同期も検出する。
struct RoutineTarget: Identifiable {
    let row: RoutineRow
    let members: [RoutineRow]
    var id: String { row.id }

    init(_ row: RoutineRow, in rows: [RoutineRow]) {
        self.row = row
        members = rows.filter { $0.group == row.group }
    }

    func check(in rows: [RoutineRow]) throws {
        guard members.contains(row), members == rows.filter({ $0.group == row.group }) else {
            throw RoutineIssue.changed
        }
    }

    func targets(_ whole: Bool) -> [RoutineRow] { whole ? members : [row] }
}

extension Schedule {
    /// 表示時は保存しない。古い複数曜日の予定を、同じ曜日に安定した ID を持つ行へ展開する。
    static func rows(_ data: J, on day: String) throws -> [RoutineRow] {
        guard let today = dayIndex(day), case .array(let source) = data["routines"] else {
            throw RoutineIssue.malformed
        }
        var position = [String: Int]()
        var order = 0
        for (index, raw) in source.enumerated() {
            guard let id = raw["id"].string, !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  position.updateValue(index, forKey: id) == nil, !days(raw).isEmpty,
                  raw["title"].string != nil, minutes(storedTime(raw)) != nil,
                  raw.fields["duration"].map({ durationRange.contains($0.int ?? 0) }) ?? true,
                  raw.fields["sortOrder"].map({ (0...Int(Int32.max)).contains($0.int ?? -1) }) ?? true
            else { throw RoutineIssue.malformed }
            order = max(order, raw["sortOrder"].int ?? 0)
        }
        var ids = Set(position.keys)
        let done = RoutineProgress.completed(data, on: day)
        var used = [String: Set<Int>]()
        var output = [RoutineRow]()
        // 既存の単一曜日を優先。重複したグループは当日チェック済みの ID を残す。
        let candidates = source.sorted { lhs, rhs in
            let single = days(lhs).count == 1
            if single != (days(rhs).count == 1) { return single }
            let checked = done.contains(lhs["id"].string ?? "")
            if checked != done.contains(rhs["id"].string ?? "") { return checked }
            return (lhs["sortOrder"].int ?? 0) < (rhs["sortOrder"].int ?? 0)
        }
        var additional: [(J, Int)] = []
        for raw in candidates {
            guard let id = raw["id"].string else { throw RoutineIssue.malformed }
            let group = raw["groupId"].string.flatMap { $0.isEmpty ? nil : $0 } ?? id
            let open = days(raw).filter { used[group]?.contains($0) != true }
            guard let first = open.first else { continue }
            let chosen = done.contains(id) && open.contains(today) ? today : first
            used[group, default: []].insert(chosen)
            var row = raw
            for key in ["sets", "showOnHoliday", "holidayBehavior", "isHolidayPriority", "holidayMode"] {
                row.fields.removeValue(forKey: key)
            }
            row["startTime"] = .string(storedTime(raw))
            row["daysOfWeek"] = [.int(chosen)]
            row["groupId"] = .string(group)
            row["isCompleted"] = false
            if row.fields["duration"] == nil { row["duration"] = 30 }
            if row.fields["sortOrder"] == nil { row["sortOrder"] = 0 }
            if row["category"].string?.isEmpty != false { row["category"] = "other" }
            output.append(RoutineRow(json: row))
            for other in open where other != chosen { additional.append((row, other)) }
        }
        // 単一曜日の ID、複数曜日の再利用可能な ID を使い切った後だけ派生 ID を作る。
        for (base, other) in additional {
            let original = RoutineRow(json: base)
            guard used[original.group, default: []].insert(other).inserted else { continue }
            var id = "\(original.id)-day-\(other)"
            while !ids.insert(id).inserted { id += "-" }
            var row = base
            order += 1
            row["id"] = .string(id)
            row["daysOfWeek"] = [.int(other)]
            row["sortOrder"] = .int(order)
            output.append(RoutineRow(json: row))
        }
        // 重複を解消するときの優先順位を、同順位の予定の並びには持ち込まない。
        return output.sorted { left, right in
            if left.order != right.order { return left.order < right.order }
            return (position[left.id] ?? .max) < (position[right.id] ?? .max)
        }
    }
}
