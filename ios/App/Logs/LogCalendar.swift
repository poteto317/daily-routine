import Foundation

/// 日記と業務日誌は月曜始まり。達成カレンダーの表示設定は変更しない。
enum LogCalendar {
    static func monday(_ day: String) -> String? {
        guard let date = JST.date(day) else { return nil }
        return shiftDay(day, by: -offset(date))
    }

    private static func offset(_ date: Date) -> Int {
        (JST.calendar.component(.weekday, from: date) + 5) % 7
    }

    static func shiftDay(_ day: String, by amount: Int) -> String? {
        guard let date = JST.date(day), let next = JST.calendar.date(byAdding: .day, value: amount, to: date),
              JST.calendar.component(.era, from: next) == 1, JST.calendar.component(.year, from: next) <= 9999
        else { return nil }
        return JST.day(next)
    }

    static func shiftMonth(_ month: String, by amount: Int) -> String? {
        guard let first = JST.date(month + "-01"),
              let next = JST.calendar.date(byAdding: .month, value: amount, to: first),
              JST.calendar.component(.era, from: next) == 1, JST.calendar.component(.year, from: next) <= 9999
        else { return nil }
        return String(JST.day(next).prefix(7))
    }

    static func monthCells(_ month: String) -> [String?] {
        guard let first = JST.date(month + "-01"),
              let days = JST.calendar.range(of: .day, in: .month, for: first) else { return [] }
        return Array(repeating: nil, count: offset(first)) + days.map { month + String(format: "-%02d", $0) }
    }

    static func time(_ date: Date) -> String {
        let parts = JST.calendar.dateComponents([.hour, .minute], from: date)
        return String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
    }

    static func atTime(_ time: String, on day: String) -> Date? {
        let pieces = time.split(separator: ":")
        guard pieces.count == 2, let h = Int(pieces[0]), let m = Int(pieces[1]),
              (0...23).contains(h), (0...59).contains(m), let date = JST.date(day),
              let result = JST.calendar.date(bySettingHour: h, minute: m, second: 0, of: date),
              self.time(result) == time else { return nil }
        return result
    }
}
