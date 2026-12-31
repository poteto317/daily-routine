import Foundation

/// 日曜から土曜が 0〜6。祝日はその日の曜日に優先する独立した枠。
enum Schedule {
    static let holiday = 7
    static let dayNames = ["日", "月", "火", "水", "木", "金", "土", "祝"]
    static let minutesPerDay = 24 * 60
    static let durationRange = 1...minutesPerDay

    static func dayLabel(_ day: Int) -> String {
        guard dayNames.indices.contains(day) else { return "未選択" }
        return day == holiday ? "祝日" : dayNames[day] + "曜日"
    }

    static func weekday(_ date: Date) -> Int {
        JST.calendar.component(.weekday, from: date) - 1
    }

    // src/lib/holidays-modules の固定日、ハッピーマンデー、春秋分、日曜の振替。
    private static let fixed: Set<Int> = [101, 211, 223, 429, 503, 504, 505, 811, 1103, 1123]
    private static let mondays = [1: 2, 7: 3, 9: 3, 10: 2]

    static func isHoliday(_ date: Date) -> Bool {
        let parts = JST.calendar.dateComponents([.year, .month, .day, .weekday], from: date)
        guard let year = parts.year, let month = parts.month, let day = parts.day else { return false }
        if fixed.contains(month * 100 + day) { return true }
        let delta = Double(year - 1980)
        let shift = 0.242194 * delta - floor(delta / 4)
        if month == 3, day == Int(floor(20.8431 + shift)) { return true }
        if month == 9, day == Int(floor(23.2488 + shift)) { return true }
        guard parts.weekday == 2 else { return false }
        if mondays[month] == (day - 1) / 7 + 1 { return true }
        return JST.calendar.date(byAdding: .day, value: -1, to: date).map(isHoliday) ?? false
    }

    static func dayIndex(_ day: String) -> Int? {
        JST.date(day).map { isHoliday($0) ? holiday : weekday($0) }
    }

    static func orderedDays(_ date: Date) -> [Int] {
        let start = weekday(date)
        let week = (0..<7).map { (start + $0) % 7 }
        return isHoliday(date) ? [holiday] + week : week + [holiday]
    }

    /// Web の storageMigration と同じ優先順。壊れた明示値は「毎日」と解釈しない。
    static func days(_ routine: J) -> [Int] {
        let sets = routine["sets"].items.compactMap(\.string)
        var result: [Int]
        if let stored = routine.fields["daysOfWeek"] {
            guard case .array(let values) = stored,
                  values.allSatisfy({ dayNames.indices.contains($0.int ?? -1) }) else { return [] }
            var seen = Set<Int>()
            result = values.compactMap(\.int).filter { seen.insert($0).inserted }
        } else if sets.contains("weekday") {
            result = Array(1...5)
        } else if sets.contains("weekend") {
            result = [0, 6]
        } else {
            result = Array(0...6)
        }
        if let mode = routine["holidayMode"].string, !mode.isEmpty {
            if mode == "only" { return [holiday] }
            if mode != "include" { return result }
        } else if routine["isHolidayPriority"].bool == true {
            return [holiday]
        } else if routine["showOnHoliday"].bool != true {
            if routine["holidayBehavior"] == "only" { return [holiday] }
            if routine["holidayBehavior"] != "show", !sets.contains("holiday") { return result }
        }
        return result.contains(holiday) ? result : result + [holiday]
    }

    /// 通知などには現行の予定を返し、保存済みの過去の名前や時刻は混ぜない。
    static func planned(_ data: J, on day: String) -> [J] {
        guard let index = dayIndex(day), let normalized = try? rows(data, on: day) else { return [] }
        return normalized.filter { $0.day == index }.map(\.json)
    }

    /// 記録のない過去の日に、後から作ったルーティンを数えない。
    static func forHistory(_ data: J, on day: String, today: String) -> [J] {
        guard JST.date(day) != nil, JST.date(today) != nil else { return [] }
        if day >= today { return planned(data, on: day) }
        return data["dailyHistory"][day]["routineSnapshots"].items
    }

    /// Web の旧データの H:mm だけを補正する。新規入力は引き続き HH:mm に限定する。
    static func storedTime(_ row: J) -> String {
        let time = row["startTime"].string ?? ""
        return time.utf8.count == 4 ? "0" + time : time
    }

    static let notificationRange = 0...Int(Int32.max)

    static func validNotification(_ row: J) -> Bool {
        guard let delay = row.fields["notificationMinutes"] else { return true }
        return notificationRange.contains(delay.int ?? -1)
    }

    static func minutes(_ text: String) -> Int? {
        let bytes = Array(text.utf8)
        guard bytes.count == 5, bytes[2] == 58,
              [0, 1, 3, 4].allSatisfy({ (48...57).contains(bytes[$0]) }),
              let hour = Int(text.prefix(2)), let minute = Int(text.suffix(2)),
              hour < 24, minute < 60 else { return nil }
        return hour * 60 + minute
    }

    static func minuteOfDay(_ date: Date) -> Int {
        let parts = JST.calendar.dateComponents([.hour, .minute], from: date)
        return (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
    }

    static func clock(_ minutes: Int) -> String {
        String(format: "%02d:%02d", minutes / 60 % 24, minutes % 60)
    }

    struct Conflict {
        let routine: J
        let commonDays: [Int]
    }

    private static func slot(_ row: J) -> Range<Int>? {
        guard let start = minutes(storedTime(row)),
              let length = row["duration"].int, durationRange.contains(length) else { return nil }
        return start..<(start + length)
    }

    /// 半開区間で比較。重なる曜日だけを警告に使う。
    static func conflicts(_ rows: [J], days: Set<Int>, start: String, duration: Int,
                          excluding ids: Set<String> = []) -> [Conflict] {
        guard let minute = minutes(start), durationRange.contains(duration), !days.isEmpty else { return [] }
        let interval = minute..<(minute + duration)
        return rows.compactMap { row in
            guard !ids.contains(row["id"].string ?? ""), let range = slot(row),
                  interval.overlaps(range) else { return nil }
            let common = self.days(row).filter(days.contains)
            return common.isEmpty ? nil : Conflict(routine: row, commonDays: common)
        }
    }

    /// 全曜日で共通の最初の空きを探す。翌日を同じ曜日の深夜として提案しない。
    static func nextSlot(_ rows: [J], days: Set<Int>, start: Int = 9 * 60, duration: Int = 30) -> String? {
        guard (0..<minutesPerDay).contains(start), durationRange.contains(duration) else { return nil }
        let occupied = rows.filter { !days.isDisjoint(with: self.days($0)) }
            .compactMap(slot).sorted { $0.lowerBound < $1.lowerBound }
        var candidate = start
        for range in occupied {
            if candidate + duration <= range.lowerBound { break }
            candidate = max(candidate, range.upperBound)
            if candidate >= minutesPerDay { return nil }
        }
        return clock(candidate)
    }
}
