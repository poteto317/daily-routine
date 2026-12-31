import Foundation

enum InsightPeriod {
    case week, month

    static func monday(_ date: Date) -> Date {
        let offset = (Schedule.weekday(date) + 6) % 7
        return JST.calendar.date(byAdding: .day, value: -offset, to: date) ?? date
    }

    func dates(containing day: String) throws -> [Date] {
        guard let anchor = JST.date(day) else { throw Payload.Invalid() }
        let calendar = JST.calendar
        let start: Date
        let count: Int
        switch self {
        case .week:
            start = Self.monday(anchor)
            count = 7
        case .month:
            guard let month = calendar.dateInterval(of: .month, for: anchor),
                  let days = calendar.range(of: .day, in: .month, for: anchor) else { throw Payload.Invalid() }
            start = month.start
            count = days.count
        }
        return try (0..<count).map { offset in
            guard let date = calendar.date(byAdding: .day, value: offset, to: start) else { throw Payload.Invalid() }
            return date
        }
    }
}

/// 表示のためだけの読み取り。過去の記録に現在の予定を足さず、明示された空のスナップショットも守る。
struct InsightHistory {
    let data: J
    let today: String
    let now: Date
    let routines: [RoutineRow]

    init(_ data: J, today: String) throws {
        guard let now = JST.date(today), case .object = data["dailyHistory"],
              case .object = data["pomodoroHistory"] else { throw RoutineIssue.malformed }
        self.data = data
        self.today = today
        self.now = now
        routines = try Schedule.rows(data, on: today)
    }

    /// 履歴だけを復元すると、端末には前日の古い進捗が残ることがある。
    /// 今日だけ進捗を優先し、日替わり処理の実行前も過去の集計には確定履歴を使う。
    func completed(on day: String) -> Set<String> {
        guard day <= today else { return [] }
        if day == today { return RoutineProgress.completed(data, on: day) }
        return Set(data["dailyHistory"][day]["completedRoutineIds"].items.compactMap(\.string))
    }

    func plans(on day: String) throws -> [RoutineRow] {
        guard day <= today else { return [] }
        if let saved = data["dailyHistory"].fields[day] {
            guard saved["date"].string == day else { throw RoutineIssue.malformed }
            if let snapshots = saved.fields["routineSnapshots"] {
                return try Self.snapshotRows(snapshots)
            }
        }
        guard day == today, let slot = Schedule.dayIndex(day) else { return [] }
        return routines.filter { $0.day == slot }
    }

    /// バックアップの復元前にも、統計で利用できる形か同じ条件で確認する。
    static func snapshotRows(_ snapshots: J) throws -> [RoutineRow] {
        guard case .array(let rows) = snapshots else { throw RoutineIssue.malformed }
        var ids = Set<String>()
        return try rows.map { raw in
            let row = RoutineRow(json: raw)
            guard !row.id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  ids.insert(row.id).inserted, raw["title"].string != nil,
                  raw.fields["startTime"] == nil || Schedule.minutes(row.start) != nil
            else { throw RoutineIssue.malformed }
            return row
        }
    }

    func pomodoros(on day: String) throws -> Int {
        guard day <= today, let row = data["pomodoroHistory"].fields[day] else { return 0 }
        guard row.fields["date"] == nil || row["date"].string == day,
              let count = row["completedPomodoros"].int, count >= 0 else {
            throw RoutineIssue("ポモドーロの記録を読み取れません。日付と回数を確認してください。")
        }
        return count
    }
}

struct InsightDay: Identifiable {
    let day: String
    let entries: [RoutineRow]
    let checked: Set<String>
    let recorded: Bool
    let isFuture: Bool
    let isToday: Bool
    let isHoliday: Bool
    let weekday: Int
    let pomodoros: Int
    var isWeekend: Bool { weekday == 0 || weekday == 6 }

    var id: String { day }
    var total: Int { entries.count }
    var completed: Int { checked.count }
    var rate: Double { Summary.rate(completed: completed, total: total) }

    init(_ history: InsightHistory, date: Date) throws {
        let today = history.today
        day = JST.day(date)
        isFuture = day > today
        isToday = day == today
        isHoliday = Schedule.isHoliday(date)
        weekday = Schedule.weekday(date)
        pomodoros = try history.pomodoros(on: day)
        entries = try history.plans(on: day)
        recorded = !isFuture && history.data["dailyHistory"].fields[day] != nil
        checked = history.completed(on: day).intersection(entries.map(\.id))
    }
}

struct CategorySummary: Identifiable {
    let category: RoutineCategory
    var completed = 0
    var total = 0
    var id: RoutineCategory { category }
    var rate: Double { Summary.rate(completed: completed, total: total) }
}

struct GoalProgress: Identifiable {
    let id: String
    let title: String
    let target: Int
    let completed: Int
    let current: Int
    let longest: Int
    var remaining: Int { max(0, target - completed) }
}

struct Summary {
    let goals: [GoalProgress]
    let days: [InsightDay]
    let completed: Int
    let total: Int
    let best: InsightDay?
    let worst: InsightDay?
    let categories: [CategorySummary]

    var average: Double { Self.rate(completed: completed, total: total) }

    static func rate(completed: Int, total: Int) -> Double {
        total > 0 ? Double(completed) / Double(total) * 100 : 0
    }

    init(_ data: J, on day: String, today: String, period: InsightPeriod) throws {
        let history = try InsightHistory(data, today: today)
        let dates = try period.dates(containing: day)
        days = try dates.map { try InsightDay(history, date: $0) }
        if period == .week, let start = dates.first {
            goals = try history.goals(for: start, days: days)
        } else {
            goals = []
        }
        completed = days.reduce(0) { $0 + $1.completed }
        total = days.reduce(0) { $0 + $1.total }
        let active = days.filter { $0.total > 0 }
        best = active.max { $0.rate < $1.rate }
        worst = active.min { $0.rate < $1.rate }
        var grouped = [RoutineCategory: CategorySummary]()
        var order = [RoutineCategory]()
        for day in days {
            for entry in day.entries {
                let key = entry.category
                if grouped[key] == nil { order.append(key) }
                grouped[key, default: CategorySummary(category: key)].total += 1
                if day.checked.contains(entry.id) { grouped[key]?.completed += 1 }
            }
        }
        categories = order.compactMap { grouped[$0] }
    }
}
