import Foundation

extension DailyStore {
    var canReport: Bool { canUseCloud && !isAnonymous }
}

struct ReportDraft: Equatable {
    var title = ""
    var description = ""
    var steps = ""

    static func trimmed(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines.union(.init(charactersIn: "\u{feff}")))
    }

    var problem: String? {
        let body = Self.trimmed(description)
        if body.isEmpty { return "報告・問い合わせの内容を入力してください。" }
        if body.utf16.count > 2_000 { return "内容は2,000文字以内で入力してください。" }
        if Self.trimmed(title).utf16.count > 100 { return "タイトルは100文字以内で入力してください。" }
        if Self.trimmed(steps).utf16.count > 2_000 { return "再現手順は2,000文字以内で入力してください。" }
        return nil
    }

    var content: [String: String] {
        ["description": Self.trimmed(description), "title": Self.trimmed(title), "stepsToReproduce": Self.trimmed(steps)]
    }

    func fields(uid: String, meta: [String: String], serverTime: Any) throws -> [String: Any] {
        guard !uid.isEmpty else { throw AccountError.reportDenied }
        if let problem { throw AccountError.invalid(problem) }
        var values: [String: Any] = content
        values["uid"] = uid
        values["status"] = "pending"
        values["meta"] = meta
        values["createdAt"] = serverTime
        values["updatedAt"] = serverTime
        return values
    }

    func matches(uid: String, saved: [String: Any]) -> Bool {
        saved["uid"] as? String == uid && content.allSatisfy { saved[$0.key] as? String == $0.value }
    }
}
