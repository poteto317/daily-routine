import Foundation

struct RoutineDraft: Equatable {
    var title = ""
    var days: Set<Int>
    var category: RoutineCategory = .hobby
    var start = "09:00"
    var duration = "30"
    var detail = ""
    var notification = ""
    var goal: Int?

    static func new(settings: J, rows: [RoutineRow], day: Int, category: RoutineCategory? = nil) -> Self {
        let length = settings["defaultDurationMinutes"].int.flatMap { Schedule.durationRange.contains($0) ? $0 : nil } ?? 30
        let reminder = settings["defaultNotificationMinutes"].int.flatMap { $0 > 0 ? String($0) : nil }
        let days: Set<Int> = [day]
        let source = rows.map(\.json)
        let start = Schedule.nextSlot(source, days: days, duration: length)
            ?? Schedule.nextSlot(source, days: days, start: 0, duration: length)
            ?? "09:00"
        return Self(days: days, category: category ?? .hobby, start: start,
                    duration: String(length), notification: reminder ?? "")
    }

    static func editing(_ target: RoutineTarget, whole: Bool) -> Self {
        let row = target.row
        return Self(title: row.title, days: Set(target.targets(whole).map(\.day)), category: row.category,
                    start: row.start, duration: String(row.duration), detail: row.detail,
                    notification: row.notification.map(String.init) ?? "", goal: row.goal)
    }

    private func number(_ input: String) -> Int? {
        guard !input.isEmpty, input.utf8.allSatisfy({ (48...57).contains($0) }) else { return nil }
        return Int(input)
    }

    var length: Int? { number(duration).flatMap { Schedule.durationRange.contains($0) ? $0 : nil } }

    var problem: String? {
        if title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "タイトルを入力してください。" }
        if days.isEmpty || !days.isSubset(of: Schedule.dayNames.indices) { return "曜日か祝日を選択してください。" }
        if Schedule.minutes(start) == nil { return "開始時刻を00:00〜23:59で入力してください。" }
        if length == nil { return "所要時間は1〜1440分で入力してください。" }
        if let goal, !(1...7).contains(goal) { return "週間目標は週1〜7回で設定してください。" }
        if !notification.isEmpty, !Schedule.notificationRange.contains(number(notification) ?? -1) {
            return "通知は0以上の整数で入力してください。"
        }
        return nil
    }

    func conflicts(in others: [RoutineRow]) -> [Schedule.Conflict] {
        Schedule.conflicts(others.map(\.json), days: days, start: start, duration: length ?? 0)
    }

    func problem(in others: [RoutineRow], group: String?) -> String? {
        if let problem { return problem }
        if let group, others.contains(where: { $0.group == group && days.contains($0.day) }) {
            return "同じグループに登録済みの曜日です。グループ全体で編集してください。"
        }
        if !conflicts(in: others).isEmpty { return "予定が重なっています。開始時刻か所要時間を変更してください。" }
        return nil
    }

    func applying(to input: J) throws -> J {
        guard let length, problem == nil else { throw RoutineIssue(problem ?? "入力内容を確認してください。") }
        var row = input
        row["title"] = .string(title.trimmingCharacters(in: .whitespacesAndNewlines))
        row["category"] = .string(category.rawValue)
        row["startTime"] = .string(start)
        row["duration"] = .int(length)
        row.fields["description"] = detail.isEmpty ? nil : .string(detail)
        row.fields["notificationMinutes"] = number(notification).flatMap { $0 > 0 ? .int($0) : nil }
        return row
    }
}
