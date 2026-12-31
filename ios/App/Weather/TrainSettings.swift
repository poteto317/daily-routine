import Foundation

struct TrainSettings {
    struct Line: Identifiable {
        let id: String
        let name: String
        let company: String

        init(_ id: String, _ name: String, _ company: String) {
            self.id = id
            self.name = name
            self.company = company
        }

        var record: J { ["lineId": .string(id), "lineName": .string(name), "company": .string(company)] }
    }

    /// Web 版の settings/state/constants.ts に合わせた登録候補。
    static let lines = [
        Line("yamanote", "山手線", "JR東日本"),
        Line("chuo", "中央線", "JR東日本"),
        Line("sobu", "総武線", "JR東日本"),
        Line("keihin-tohoku", "京浜東北線", "JR東日本"),
        Line("shonan-shinjuku", "湘南新宿ライン", "JR東日本"),
        Line("ginza", "銀座線", "東京メトロ"),
        Line("marunouchi", "丸ノ内線", "東京メトロ"),
        Line("hibiya", "日比谷線", "東京メトロ"),
        Line("tozai", "東西線", "東京メトロ"),
        Line("den-en-toshi", "田園都市線", "東急電鉄"),
        Line("toyoko", "東横線", "東急電鉄")
    ]

    enum Problem: LocalizedError {
        case invalid, duplicate, unknown, disabled

        var errorDescription: String? {
            switch self {
            case .invalid: "路線の設定を読み取れません。保存したデータを確認してください。"
            case .duplicate: "この路線はすでに登録されています。"
            case .unknown: "路線を選んでください。"
            case .disabled: "電車遅延通知がオフになりました。設定を確認してください。"
            }
        }
    }

    let enabled: Bool
    let registered: [J]

    init(_ data: J) throws {
        guard case .object(let settings) = data["settings"],
              case .object(let train) = settings["trainDelay"] ?? [:],
              case .bool(let enabled) = train["enabled"] ?? false,
              case .array(let registered) = train["monitoredLines"] ?? [] else { throw Problem.invalid }
        var found = Set<String>()
        for line in registered {
            guard ["lineId", "lineName", "company"].allSatisfy({
                line[$0].string?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false
            }), let id = line["lineId"].string, found.insert(id).inserted else { throw Problem.invalid }
        }
        self.enabled = enabled
        self.registered = registered
    }

    static func setEnabled(_ value: Bool, expected: Bool, in data: inout J) throws {
        let previous = try Self(data)
        guard previous.enabled == expected else { throw ProfileError.conflict }
        data["settings"]["trainDelay"]["enabled"] = .bool(value)
        if data["settings"]["trainDelay"].fields["monitoredLines"] == nil {
            data["settings"]["trainDelay"]["monitoredLines"] = []
        }
    }

    static func add(_ id: String, to rows: [J]) throws -> [J] {
        guard let line = lines.first(where: { $0.id == id }) else { throw Problem.unknown }
        guard !rows.contains(where: { $0["lineId"].string == id }) else { throw Problem.duplicate }
        return rows + [line.record]
    }

    static func remove(_ id: String, from rows: [J]) -> [J] {
        rows.filter { $0["lineId"].string != id }
    }

    static func register(_ id: String, in data: inout J) throws {
        let current = try Self(data)
        guard current.enabled else { throw Problem.disabled }
        data["settings"]["trainDelay"]["monitoredLines"] = .array(try add(id, to: current.registered))
    }

    static func unregister(_ expected: J, in data: inout J) throws {
        let current = try Self(data)
        guard current.enabled, let id = expected["lineId"].string, current.registered.contains(expected)
        else { throw ProfileError.conflict }
        data["settings"]["trainDelay"]["monitoredLines"] = .array(remove(id, from: current.registered))
    }
}
