import Foundation

struct WeightDraft: Equatable {
    let original: LogEntry?
    let followsToday: Bool
    var weight: String
    var notes: String

    init(original: LogEntry?, followsToday: Bool = false) {
        self.original = original
        self.followsToday = followsToday || original == nil
        weight = LogNumbers.text(original?.value["weight"] ?? .null)
        notes = original?.text("notes") ?? ""
    }

    func day(today: String) -> String { followsToday ? today : original?.day ?? today }

    func save(in data: inout J, now: Date) throws {
        let kg = try LogNumbers.positive(weight, field: "体重")
        let target = day(today: JST.day(now))
        // 今日の編集が日をまたいだ場合は新規として保存。新しい日に記録があれば競合として扱う。
        let replacing = original?.day == target ? original : nil
        try DailyRecords.write(.weight, in: &data, day: target, original: replacing, now: now) {
            $0["weight"] = .double(kg)
            LogNumbers.setNotes(notes, in: &$0)
        }
    }
}

struct WeightPoint: Identifiable {
    let entry: LogEntry
    let kg: Double
    let change: Double?

    var day: String { entry.day }
    var id: String { day }

    static func series(in data: J) -> [WeightPoint] {
        series(records: DailyRecords.entries(.weight, in: data))
    }

    static func series(records: [LogEntry]) -> [WeightPoint] {
        return records.indices.compactMap { index in
            let record = records[index]
            guard let kg = record.value["weight"].double else { return nil }
            let previous = index + 1 < records.count ? records[index + 1].value["weight"].double : nil
            return Self(entry: record, kg: kg, change: previous.map { kg - $0 })
        }
    }
}
