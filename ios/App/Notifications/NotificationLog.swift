import Foundation

struct NotificationLog: Identifiable, Equatable {
    let id: String
    let date: Date
    let message: String

    private var json: J {
        ["id": .string(id), "date": .double(date.timeIntervalSince1970), "message": .string(message)]
    }

    static func read(_ local: J) throws -> [Self] {
        guard let value = local.fields["notificationLog"] else { return [] }
        guard case .array(let rows) = value, rows.count <= 20 else { throw NotificationIssue.storage }
        var ids = Set<String>()
        return try rows.map { row in
            guard let id = row["id"].string, !id.isEmpty, ids.insert(id).inserted,
                  let time = row["date"].double, (0..<253_402_268_400).contains(time),
                  let message = row["message"].string else { throw NotificationIssue.storage }
            return Self(id: id, date: Date(timeIntervalSince1970: time), message: message)
        }
    }

    /// ログの消去と既読の印を分離し、再起動時に通知センターの同じ履歴を取り込まない。
    static func append(_ message: String, date: Date, delivery: String? = nil, to local: inout J) throws {
        if let delivery {
            let digest = DeviceNotice.digest(delivery)
            var seen = local["notificationSeen"].items
            guard !seen.contains(.string(digest)) else { return }
            seen.append(.string(digest))
            local["notificationSeen"] = .array(Array(seen.suffix(128)))
        }
        let entry = Self(id: UUID().uuidString, date: date, message: message)
        var rows = try read(local)
        rows.insert(entry, at: 0)
        rows.sort { $0.date > $1.date }
        local["notificationLog"] = .array(rows.prefix(20).map(\.json))
    }
}
