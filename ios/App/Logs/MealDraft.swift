import Foundation

struct MealDraft: Equatable {
    static let types = ["breakfast", "lunch", "dinner", "snack"]
    static let names = ["breakfast": "朝食", "lunch": "昼食", "dinner": "夕食", "snack": "間食"]

    let original: LogEntry?
    var type: String
    var time: String
    var description: String
    var notes: String
    var calories: String

    init(original: LogEntry?, now: Date) {
        self.original = original
        type = original?.text("mealType") ?? "breakfast"
        time = original?.text("time") ?? LogCalendar.time(now)
        description = original?.text("description") ?? ""
        notes = original?.text("notes") ?? ""
        calories = LogNumbers.text(original?.value["calories"] ?? .null)
    }

    /// 旧データの項目欠損、Web の空時刻と 0 kcal はそのまま復元する。
    static func validateStored(_ entry: LogEntry) throws {
        let fields = entry.value.fields
        if let type = fields["mealType"], !types.contains(type.string ?? "") { throw LogIssue.invalid }
        if let time = fields["time"], time != "" {
            guard let value = time.string, LogCalendar.atTime(value, on: entry.day) != nil else {
                throw LogIssue.invalid
            }
        }
        if let calories = fields["calories"] {
            guard let value = calories.double, value.isFinite, value >= 0 else { throw LogIssue.invalid }
        }
    }

    func save(in data: inout J, now: Date) throws {
        let day = original?.day ?? JST.day(now)
        guard Self.types.contains(type) else { throw LogIssue("食事の種類を選んでください。") }
        guard LogCalendar.atTime(time, on: day) != nil else {
            throw LogIssue("時刻は00:00から23:59の範囲で選んでください。")
        }
        let content = description.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !content.isEmpty else { throw LogIssue("食事内容を入力してください。") }
        try DailyRecords.write(.meal, in: &data, day: day, original: original, now: now) { record in
            record["mealType"] = .string(type)
            record["time"] = .string(time)
            record["description"] = .string(content)
            LogNumbers.setNotes(notes, in: &record)
            if calories != LogNumbers.text(record["calories"]) {
                let empty = calories.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                record.fields["calories"] = empty ? nil : .double(try LogNumbers.positive(calories, field: "カロリー", allowZero: true))
            }
        }
    }
}
