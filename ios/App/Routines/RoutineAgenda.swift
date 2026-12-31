import Foundation

struct RoutineAgenda {
    enum Status { case done, overdue, upcoming }

    let today: Int
    let date: String
    let dateLabel: String
    let selected: Int
    let days: [Int]
    let rows: [RoutineRow]
    let visible: [RoutineRow]
    let progress: RoutineProgress
    let category: RoutineCategory?
    let editing: Bool
    let newDraft: RoutineDraft
    var availableStart: String? {
        newDraft.conflicts(in: rows).isEmpty ? newDraft.start : nil
    }
    private let minute: Int
    private let session: UUID

    init(_ data: J, local: J, now: Date, selection: String, session: UUID) throws {
        self.session = session
        date = JST.day(now)
        days = Schedule.orderedDays(now)
        today = days[0]
        let parts = JST.calendar.dateComponents([.month, .day], from: now)
        let weekday = Schedule.dayLabel(Schedule.weekday(now))
        dateLabel = "\(parts.month ?? 0)月\(parts.day ?? 0)日 \(weekday)" + (today == Schedule.holiday ? "・祝日" : "")
        minute = Schedule.minuteOfDay(now)
        selected = days.first(where: { selection == "\(session.uuidString)/\($0)" }) ?? today
        rows = try Schedule.rows(data, on: date)
        progress = RoutineProgress(data, on: date, rows: rows)
        category = RoutineCategory(rawValue: local["filterCategory"].string ?? "")
        editing = local["isEditMode"].bool ?? false
        newDraft = RoutineDraft.new(settings: data["settings"], rows: rows, day: selected, category: category)
        // 閲覧中は完了を末尾へ。編集時は開始時刻の順で移動区間が見えるようにする。
        visible = RoutineRow.visible(rows, day: selected, category: category, completed: editing ? [] : progress.completed)
    }

    /// 画面の移動で曜日を保ち、利用者の変更や再起動では今日に戻す。
    func pin(_ day: Int) -> String { day == today ? "" : "\(session.uuidString)/\(day)" }

    func status(_ row: RoutineRow) -> Status {
        if progress.completed.contains(row.id) { return .done }
        if row.day == today, let start = Schedule.minutes(row.start), minute > start { return .overdue }
        return .upcoming
    }
}
