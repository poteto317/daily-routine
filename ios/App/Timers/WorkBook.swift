import Foundation

enum WorkPeriod: String, CaseIterable {
    case day = "日", week = "週", month = "月", all = "すべて"

    func range(for day: String) -> ClosedRange<String>? {
        switch self {
        case .day: return day...day
        case .week:
            let monday = LogCalendar.monday(day) ?? day
            return monday...(LogCalendar.shiftDay(monday, by: 6) ?? day)
        case .month:
            let month = String(day.prefix(7))
            return (month + "-01")...(month + "-31")
        case .all: return nil
        }
    }
}

struct WorkRecord: Identifiable {
    let day: String
    let value: J
    let id: String
    let templateID: String
    let form: WorkForm
    let created: Date
    let start: Date
    let end: Date?
    var duration: Int? { value["duration"].int }

    init?(_ row: J, day: String) {
        guard let id = row["id"].string, !id.isEmpty,
              let templateID = row["workTemplateId"].string, !templateID.isEmpty,
              let name = row["workName"].string, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let mood = row["mood"].string.flatMap(WorkMood.init(rawValue:)),
              let start = row["startTime"].string.flatMap(LogDateMigration.instant),
              let created = row["createdAt"].string.flatMap(LogDateMigration.instant),
              row.fields["notes"] == nil || row["notes"].string != nil,
              row.fields["duration"] == nil || row["duration"].int.map(WorkHistory.durationRange.contains) == true
        else { return nil }
        if let raw = row.fields["endTime"] {
            guard let date = raw.string.flatMap(LogDateMigration.instant), date >= start else { return nil }
            end = date
        } else { end = nil }
        self.id = id
        self.templateID = templateID
        self.day = day
        self.value = row
        self.created = created
        self.start = start
        self.form = WorkForm(name: name, mood: mood, notes: row["notes"].string ?? "")
    }
}

/// 履歴を編集したときだけ作り直す。毎秒の表示や作業名の入力で全履歴を解析し直さない。
struct WorkBook {
    private let all: [WorkRecord]
    private let byDay: [String: [WorkRecord]]
    let stats: [String: WorkStats]
    let templates: [J]
    let invalidDays: Set<String>
    let hasInvalidTemplates: Bool

    init(_ data: J) {
        let days = data["workSessionHistory"].fields
        var invalid: Set<String> = []
        var entries: [WorkRecord] = []
        var used = Set<String>()
        var duplicates = Set<String>()
        for day in days.keys.sorted(by: >) {
            guard JST.date(day) != nil, case .array(let rows) = days[day] else {
                invalid.insert(day)
                continue
            }
            for row in rows {
                if let id = row["id"].string, !used.insert(id).inserted { duplicates.insert(id) }
                if let record = WorkRecord(row, day: day) { entries.append(record) }
                else { invalid.insert(day) }
            }
        }
        all = entries.filter { entry in
            guard !duplicates.contains(entry.id) else { invalid.insert(entry.day); return false }
            return true
        }.sorted { $0.created > $1.created }
        byDay = Dictionary(grouping: all, by: \.day)
        invalidDays = invalid
        stats = Dictionary(grouping: all, by: \.templateID).mapValues { WorkStats($0.map(\.value)) }

        let raw = data["workTemplates"].items
        let index = WorkTemplateIndex(raw)
        templates = raw.filter { index.validID(of: $0) != nil }
        hasInvalidTemplates = templates.count != raw.count
    }

    func records(day: String, period: WorkPeriod, query: String = "") -> [WorkRecord] {
        let range = period.range(for: day)
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let candidates = period == .day ? byDay[day] ?? [] : all
        if needle.isEmpty && (period == .day || period == .all) { return candidates }
        return candidates.filter { record in
            guard range?.contains(record.day) != false else { return false }
            return needle.isEmpty || record.form.name.lowercased().contains(needle)
                || record.form.notes.lowercased().contains(needle)
        }
    }

    func matching(_ form: WorkForm) -> WorkStats? {
        guard let id = templates.first(where: { $0["name"].string == form.title })?["id"].string
        else { return nil }
        return stats[id]
    }
}
