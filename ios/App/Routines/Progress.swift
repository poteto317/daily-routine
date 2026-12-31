import Foundation

struct RoutineProgress {
    let completed: Set<String>
    let count: Int
    let done: Int
    let totalMinutes: Int
    let completedMinutes: Int
    let next: RoutineRow?
    var fraction: Double { totalMinutes == 0 ? 0 : Double(completedMinutes) / Double(totalMinutes) }

    init(_ data: J, on day: String, rows: [RoutineRow]) {
        let index = Schedule.dayIndex(day)
        let planned = rows.filter { $0.day == index }
        let ids = Self.completed(data, on: day)
        let checked = planned.filter { ids.contains($0.id) }
        completed = ids
        count = planned.count
        done = checked.count
        totalMinutes = planned.reduce(0) { $0 + $1.duration }
        completedMinutes = checked.reduce(0) { $0 + $1.duration }
        next = planned.filter { !ids.contains($0.id) }.min { $0.start < $1.start }
    }

    private static func ids(_ record: J) -> [String] {
        record["completedRoutineIds"].items.compactMap(\.string)
    }

    /// 他の曜日で付けたチェックも返す。進捗率を求めるときは当日の予定と突き合わせる。
    static func completed(_ data: J, on day: String) -> Set<String> {
        let progress = data["dailyProgress"]
        let entry = progress["date"].string == day ? progress : data["dailyHistory"][day]
        return Set(ids(entry))
    }

    /// 日付が変わってから初めて書く前に、旧進捗を当時の予定で保護する。
    /// 読むだけの起動では呼び出さない。既にあるスナップショットは空でも確定済み。
    static func rollDay(_ data: inout J, today: String, now: Date = Date()) throws {
        let progress = data["dailyProgress"]
        guard progress != .null else { return }
        guard let old = progress["date"].string, JST.date(old) != nil, JST.date(today) != nil,
              old <= today else { throw RoutineIssue("進捗の日付が正しくないため変更を中止しました。") }
        guard old < today else { return }
        // 部分復元では、前日の進捗と当日の履歴が同時に存在する。
        let restored = data["dailyHistory"].fields[today]
        if let restored, restored["date"].string != today { throw RoutineIssue.malformed }
        let history = data["dailyHistory"].fields[old]
        if history?.fields["routineSnapshots"] == nil {
            let rows = try Schedule.rows(data, on: old)
            let day = Schedule.dayIndex(old)
            let other = Set(rows.filter { $0.day != day }.map(\.id))
            let archived = ids(history ?? progress).filter { !other.contains($0) }
            try snapshot(&data, day: old, rows: rows, checked: archived, archive: true)
        }
        data["dailyProgress"]["date"] = .string(today)
        data["dailyProgress"]["completedRoutineIds"] = restored?.fields["completedRoutineIds"] ?? []
        data["dailyProgress"]["lastResetTime"] = .string(JST.iso(now))
    }

    private static func snapshot(_ data: inout J, day: String, rows: [RoutineRow], checked: [String],
                                 archive: Bool = false) throws {
        guard let index = Schedule.dayIndex(day), case .object = data["dailyHistory"] else {
            throw RoutineIssue.malformed
        }
        var entry = data["dailyHistory"].fields[day] ?? [:]
        if entry != [:], entry["date"].string != day { throw RoutineIssue.malformed }
        var previous = [String: J]()
        for old in entry["routineSnapshots"].items {
            guard let key = old["id"].string, previous[key] == nil else { throw RoutineIssue.malformed }
            previous[key] = old
        }
        let planned = rows.filter { $0.day == index }
        let snapshots = planned.map { row in
            var snapshot = previous[row.id] ?? [:]
            for field in ["id", "title", "category", "startTime", "groupId", "weeklyGoal"] {
                snapshot.fields[field] = row.json.fields[field]
            }
            return snapshot
        }
        let valid = Set(planned.map(\.id))
        let ids = archive ? checked : checked.filter(valid.contains)
        entry["date"] = .string(day)
        entry["completedRoutineIds"] = .array(ids.map(J.string))
        entry["routineSnapshots"] = .array(snapshots)
        data["dailyHistory"][day] = entry
    }

    static func toggle(_ data: inout J, on day: String, row: RoutineRow, wasDone: Bool) throws {
        let rows = try Schedule.rows(data, on: day)
        guard rows.contains(row), completed(data, on: day).contains(row.id) == wasDone else {
            throw RoutineIssue.changed
        }
        let needsSplit = data["routines"].items.count != rows.count
            || data["routines"].items.contains { Schedule.days($0).count != 1 }
        try save(&data, on: day, rows: rows, toggling: row.id, writeRows: needsSplit)
    }

    /// 保存確定までは元の記録を一切変更しない。予定、進捗、履歴を同じ編集として書く。
    static func save(_ data: inout J, on day: String, rows: [RoutineRow],
                     toggling: String? = nil, writeRows: Bool = true) throws {
        var next = data
        let now = Date()
        let current = next["dailyProgress"]
        let record = current["date"].string == day ? current : next["dailyHistory"][day]
        try rollDay(&next, today: day, now: now)
        let valid = Set(rows.map(\.id))
        guard valid.count == rows.count else { throw RoutineIssue.malformed }
        var checked = ids(record)
        if let toggling {
            if checked.contains(toggling) { checked.removeAll { $0 == toggling } }
            else { checked.append(toggling) }
        } else {
            checked.removeAll { !valid.contains($0) }
        }
        if writeRows {
            var values = rows.map(\.json)
            // Android の 32 ビット整数上限を越える追加時だけ、確定順で振り直す。
            if rows.contains(where: { $0.order > Int(Int32.max) }) {
                for index in values.indices { values[index]["sortOrder"] = .int(index) }
            }
            next["routines"] = .array(values)
        }
        next["dailyProgress"]["date"] = .string(day)
        next["dailyProgress"]["completedRoutineIds"] = .array(checked.map(J.string))
        if next["dailyProgress"]["lastResetTime"].string?.isEmpty != false {
            next["dailyProgress"]["lastResetTime"] = .string(JST.iso(now))
        }
        try snapshot(&next, day: day, rows: rows, checked: checked)
        data = next
    }
}
