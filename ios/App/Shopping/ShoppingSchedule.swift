import Foundation

/// Web の shopping/schedule.ts と同じく、日付の差は端末の時差や夏時間に影響されない暦日で求める。
enum ShoppingSchedule {
    static func daysBetween(_ start: String, _ end: String) -> Int? {
        guard let first = JST.date(start), let last = JST.date(end) else { return nil }
        return JST.calendar.dateComponents([.day], from: first, to: last).day
    }

    static func adding(_ days: Int, to day: String) throws -> String {
        guard let date = JST.date(day),
              let result = JST.calendar.date(byAdding: .day, value: days, to: date),
              JST.calendar.component(.year, from: result) <= 9999 else { throw ShoppingError.date }
        return JST.day(result)
    }

    static func isSuggested(_ schedule: J, today: String) -> Bool {
        guard let days = schedule["days"].int, let due = schedule["due"].string,
              let remaining = daysBetween(today, due) else { return false }
        let lead = schedule["deferred"].bool == true ? 0 : min(3, days / 7)
        return remaining <= lead
    }

    static func snooze(_ schedule: J, today: String) throws -> J {
        guard let days = schedule["days"].int, (1...ShoppingValidation.maximumDays).contains(days),
              let due = schedule["due"].string, JST.date(today) != nil, JST.date(due) != nil,
              let automatic = schedule["automatic"].bool else { throw ShoppingError.invalid }
        let delay = (days + 4) / 5
        var next = schedule
        if automatic { next["days"] = .int(min(ShoppingValidation.maximumDays, days + delay)) }
        next["due"] = .string(try adding(delay, to: max(today, due)))
        next["deferred"] = true
        return next
    }

    static func afterPurchase(_ schedule: J, date: String, previousDate: String? = nil) throws -> J {
        guard var days = schedule["days"].int, (1...ShoppingValidation.maximumDays).contains(days),
              let automatic = schedule["automatic"].bool else { throw ShoppingError.invalid }
        if automatic, let previousDate, date > previousDate {
            guard let elapsed = daysBetween(previousDate, date) else { throw ShoppingError.date }
            let difference = elapsed - days
            // 差の半分だけ動かし、1 回で変わる幅を元の間隔の 1/4（切り上げ）までに抑える。
            let step = min((abs(difference) + 1) / 2, (days + 3) / 4)
            days = min(ShoppingValidation.maximumDays, max(1, days + difference.signum() * step))
        }
        var next = schedule
        next["days"] = .int(days)
        next["due"] = .string(try adding(days, to: date))
        next["deferred"] = false
        return next
    }
}
