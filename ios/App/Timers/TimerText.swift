import Foundation

enum TimerText {
    static func minute(_ seconds: Int) -> String {
        String(format: "%02lld:%02lld", seconds / 60, seconds % 60)
    }

    static func work(_ seconds: Int) -> String {
        String(format: "%02lld:", seconds / 3_600) + minute(seconds % 3_600)
    }

    static func total(_ rows: [WorkRecord]) -> String {
        var seconds = 0
        for record in rows {
            let sum = seconds.addingReportingOverflow(record.duration ?? 0)
            guard !sum.overflow else { return "集計範囲外" }
            seconds = sum.partialValue
        }
        return work(seconds)
    }

    static func spoken(_ seconds: Int) -> String {
        let hours = seconds / 3_600
        let minutes = (seconds / 60) % 60
        return (hours > 0 ? "\(hours)時間" : "") + (minutes > 0 ? "\(minutes)分" : "") + "\(seconds % 60)秒"
    }

    static func summary(_ stats: WorkStats) -> String {
        let average = work(Int(stats.averageDuration.rounded()))
        return "\(stats.count)回　最短 \(work(Int(stats.bestDuration)))　平均 \(average)"
    }

    static func timeRange(_ record: WorkRecord) -> String {
        let start = LogCalendar.time(record.start)
        let startDay = JST.day(record.start)
        let prefix = startDay == record.day ? "" : LogText.day(startDay, short: true) + " "
        guard let end = record.end else { return prefix + start }
        let endDay = JST.day(end)
        let suffix = startDay == endDay ? "" : LogText.day(endDay, short: true) + " "
        return prefix + start + " 〜 " + suffix + LogCalendar.time(end)
    }
}
