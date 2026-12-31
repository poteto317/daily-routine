import Foundation

enum NotificationSchedule {
    static let capacity = 64

    struct Rule: Equatable {
        let id: String
        let title: String
        let day: Int
        let start: Int
        let delay: Int

        /// 日付は通知時刻から遅延を引いた開始日で決める。祝日は通常の曜日に重ねない。
        func next(after now: Date) -> Date {
            let calendar = JST.calendar
            let offset = TimeInterval(delay) * 60
            var dayStart = calendar.startOfDay(for: now - offset)
            // 元日だけでも年に一度は祝日がある。異常な日時でも探索を打ち切る。
            for _ in 0...367 {
                let fire = dayStart + TimeInterval(start * 60) + offset
                if fire > now, (Schedule.isHoliday(dayStart) ? Schedule.holiday : Schedule.weekday(dayStart)) == day {
                    return fire
                }
                dayStart = calendar.date(byAdding: .day, value: 1, to: dayStart) ?? (dayStart + 86_400)
            }
            return .distantFuture
        }
    }

    struct Event: Equatable {
        let id: String
        let title: String
        let date: Date
    }

    static func rules(_ data: J, on day: String) throws -> [Rule] {
        guard case .array(let source) = data["routines"] else { throw RoutineIssue.malformed }
        var input = data
        input["routines"] = .array(try source.map { original in
            var row = original
            if let delay = original.fields["notificationMinutes"],
               !(0...Int(Int32.max)).contains(delay.int ?? -1) {
                throw RoutineIssue("通知までの分数に不正な値があります。予定を確認してください。")
            }
            // Web の古い H:mm 表記は保存せずに HH:mm に揃えてから、全曜日を検査する。
            if let time = original["startTime"].string, time.utf8.count == 4 {
                row["startTime"] = .string("0" + time)
            }
            return row
        })
        return try Schedule.rows(input, on: day).compactMap { row in
            guard let delay = row.notification, delay > 0,
                  let start = Schedule.minutes(row.start) else { return nil }
            return Rule(id: row.id, title: row.title, day: row.day, start: start, delay: delay)
        }
    }

    /// 各曜日の次回だけを候補に置き、採用した予定の次の分だけを追加する。
    static func upcoming(_ rules: [Rule], after now: Date, limit: Int = capacity) -> [Event] {
        guard !rules.isEmpty, limit > 0 else { return [] }
        let slots = min(limit, capacity)
        var next = rules.map { $0.next(after: now) }
        var events: [Event] = []
        while events.count < slots, let i = next.indices.min(by: { next[$0] < next[$1] }) {
            let rule = rules[i]
            events.append(Event(id: rule.id, title: rule.title, date: next[i]))
            next[i] = rule.next(after: next[i])
        }
        return events
    }
}
