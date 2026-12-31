import Foundation

enum LogText {
    static func day(_ key: String, short: Bool = false) -> String {
        guard let date = JST.date(key) else { return key }
        let parts = JST.calendar.dateComponents([.year, .month, .day, .weekday], from: date)
        guard let year = parts.year, let month = parts.month, let day = parts.day,
              let weekday = parts.weekday else { return key }
        let week = ["日", "月", "火", "水", "木", "金", "土"][weekday - 1]
        return (short ? "" : "\(year)年") + "\(month)月\(day)日（\(week)）"
    }

    static func month(_ key: String) -> String {
        guard let first = JST.date(key + "-01") else { return key }
        return "\(JST.calendar.component(.year, from: first))年\(JST.calendar.component(.month, from: first))月"
    }

    static func week(_ monday: String) -> String {
        let end = LogCalendar.shiftDay(monday, by: 6) ?? monday
        return day(monday, short: true) + " 〜 " + day(end, short: monday.prefix(4) == end.prefix(4))
    }

    static func timestamp(_ text: String) -> String? {
        guard let date = LogDateMigration.instant(text) else { return nil }
        return day(JST.day(date)) + " " + LogCalendar.time(date)
    }

    static func kg(_ value: Double) -> String {
        if abs(value) >= 1e9 || (value > 0 && value < 0.05) { return "\(value) kg" }
        return String(format: "%.1f kg", value)
    }

    static func change(_ value: Double) -> String {
        if abs(value) < 0.05 { return "0.0 kg" }
        let prefix = value > 0 ? "+" : ""
        return prefix + kg(value)
    }
}
