import Foundation

struct JournalDraft: Equatable {
    let original: LogEntry?
    var title: String
    var content: String
    var day: String?

    init(original: LogEntry?) {
        self.original = original
        title = original?.text("title") ?? ""
        content = original?.text("content") ?? ""
        day = original?.day
    }

    /// 新規フォームを開いただけでは日付を固定しない。最初の入力か明示的な日付選択で固定する。
    mutating func begin(at now: Date) {
        if day == nil { day = JST.day(now) }
    }

    func save(in data: inout J, now: Date) throws {
        try DailyRecords.saveJournal(in: &data, day: day ?? JST.day(now), title: title, content: content,
                                     original: original, now: now)
    }
}

extension DailyRecords {
    static func saveJournal(in data: inout J, day: String, title: String, content: String,
                            original: LogEntry? = nil, now: Date) throws {
        let name = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let body = content.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty || !body.isEmpty else { throw LogIssue("タイトルか本文を入力してください。") }
        if original?.day != day {
            guard day >= "1900-01-01", day <= JST.day(now) else {
                throw LogIssue("1900年1月1日から今日までの日付を選んでください。")
            }
        }
        try write(.journal, in: &data, day: day, original: original, now: now) {
            $0["title"] = .string(name.isEmpty ? "無題" : name)
            $0["content"] = .string(body)
        }
    }

    static func saveWeekly(in data: inout J, monday: String, content: String,
                           original: LogEntry? = nil, now: Date) throws {
        guard LogCalendar.monday(monday) == monday, monday <= JST.day(now) else {
            throw LogIssue("今週までの週を選んでください。")
        }
        guard !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw LogIssue("本文を入力してください。")
        }
        try write(.weekly, in: &data, day: monday, original: original, now: now) {
            $0["content"] = .string(content)
        }
    }
}
