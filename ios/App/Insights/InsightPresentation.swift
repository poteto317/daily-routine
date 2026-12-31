import Foundation

enum InsightMode: String, CaseIterable {
    case week, month, category

    var period: InsightPeriod { self == .week ? .week : .month }

    var label: String {
        switch self {
        case .week: "週次"
        case .month: "月次"
        case .category: "カテゴリ別"
        }
    }
}

struct InsightSelection {
    // nil は「今日を追う」。期間を指定したときだけ固定し、日本時間の時計更新に追従する。
    private(set) var anchor: String?
    private(set) var selected: String?

    mutating func move(_ direction: Int, period: InsightPeriod, today: String) {
        guard let current = JST.date(anchor ?? today) else { return }
        let next: Date?
        if period == .week {
            next = JST.calendar.date(byAdding: .weekOfYear, value: direction, to: current)
        } else if let first = JST.calendar.dateInterval(of: .month, for: current)?.start {
            next = JST.calendar.date(byAdding: .month, value: direction, to: first)
        } else {
            return
        }
        guard let next, JST.date(JST.day(next)) != nil else { return }
        anchor = JST.day(next)
        selected = nil
    }

    mutating func select(_ day: InsightDay) {
        guard !day.isFuture else { return }
        selected = day.day
    }

    mutating func reset() { self = Self() }
}

func insightPercent(_ value: Double) -> String {
    String(format: "%.1f%%", locale: Locale(identifier: "ja_JP"), value)
}

extension InsightDay {
    var number: Int { Int(day.suffix(2)) ?? 0 }
    var month: Int { Int(day.dropFirst(5).prefix(2)) ?? 0 }

    var dateLabel: String {
        let suffix = isHoliday ? "・祝" : ""
        return "\(month)月\(number)日（\(Schedule.dayNames[weekday])\(suffix)）"
    }

    var readout: String {
        if isFuture { return "未来の日付" }
        let progress = total == 0 ? (recorded || isToday ? "予定なし" : "記録なし")
            : "\(total)件中\(completed)件完了、達成率 \(insightPercent(rate))"
        return pomodoros == 0 ? progress : "\(progress)、ポモドーロ \(pomodoros)回"
    }

    var spokenDate: String {
        (isToday ? "今日、" : "") + "\(day.prefix(4))年" + dateLabel + (isHoliday ? "、祝日" : "")
    }
}

extension InsightPeriod {
    var unit: String { self == .week ? "週" : "月" }

    func title(containing day: String) -> String {
        guard let dates = try? dates(containing: day), let first = dates.first, let last = dates.last else { return day }
        let start = JST.calendar.dateComponents([.year, .month, .day], from: first)
        let end = JST.calendar.dateComponents([.year, .month, .day], from: last)
        guard let year = start.year, let month = start.month, let firstDay = start.day,
              let lastYear = end.year, let lastMonth = end.month, let lastDay = end.day else { return day }
        if self == .month { return "\(year)年\(month)月" }
        let yearLabel = year == lastYear ? "\(year)年" : "\(year)年〜\(lastYear)年"
        return "\(yearLabel)\n\(month)/\(firstDay) 〜 \(lastMonth)/\(lastDay)"
    }
}
