import Foundation

enum MatrixDevice: String, CaseIterable { case pc, sp }

enum MatrixStatus: String, CaseIterable {
    case unchecked, ok, ng, na

    var label: String {
        switch self {
        case .unchecked: "未確認"
        case .ok: "OK"
        case .ng: "NG"
        case .na: "対象外"
        }
    }
    var next: Self {
        switch self {
        case .unchecked: .ok
        case .ok: .ng
        case .ng: .na
        case .na: .unchecked
        }
    }

    static func aggregate(_ values: [Self]) -> Self {
        if values.contains(.ng) { return .ng }
        if !values.isEmpty && values.allSatisfy({ $0 == .ok }) { return .ok }
        if !values.isEmpty && values.allSatisfy({ $0 == .na }) { return .na }
        return .unchecked
    }
}

struct MatrixStats {
    let total: Int
    let ok: Int
    let ng: Int
    let unchecked: Int
    var progress: Int { total == 0 ? 0 : Int((Double(total - unchecked) * 100 / Double(total)).rounded()) }

    init(_ rows: [MatrixRow], results: J) {
        let states = rows.map { ($0.status(.pc, results: results), $0.status(.sp, results: results)) }
        total = rows.count
        ok = states.filter { $0 == .ok && $1 == .ok }.count
        ng = states.filter { $0 == .ng || $1 == .ng }.count
        unchecked = states.filter { $0 == .unchecked || $1 == .unchecked }.count
    }
}

struct MatrixRow: Identifiable {
    let id: String
    let key: String
    let label: String
    let expected: String?
    let details: [MatrixRow]
    private let initial: J

    init(_ value: J, cases: J = [:], parent: String? = nil) throws {
        guard let id = value["id"].string, let label = value[parent == nil ? "label" : "scenario"].string,
              parent == nil || value["expected"].string != nil else { throw Payload.Invalid() }
        self.id = id
        key = parent.map { $0 + "/" + id } ?? id
        self.label = label
        expected = value["expected"].string
        initial = value
        details = try cases[id].items.map { try MatrixRow($0, parent: id) }
    }

    func status(_ device: MatrixDevice, results: J) -> MatrixStatus {
        if !details.isEmpty { return .aggregate(details.map { $0.status(device, results: results) }) }
        let value = results[key][device.rawValue].string ?? initial[device.rawValue].string
        return value.flatMap(MatrixStatus.init(rawValue:)) ?? .unchecked
    }

    func note(in results: J) -> String { results[key]["note"].string ?? initial["note"].string ?? "" }

    func matches(_ text: String, filter: MatrixStatus?, results: J) -> Bool {
        if let filter, !MatrixDevice.allCases.contains(where: { status($0, results: results) == filter }) {
            return false
        }
        return text.isEmpty || [id, label, expected ?? "", note(in: results)].contains {
            $0.localizedCaseInsensitiveContains(text)
        } || details.contains { $0.matches(text, filter: nil, results: results) }
    }

    private func write(_ value: String, field: String, local: inout J) throws {
        guard case .object(let results) = local.fields["testMatrix"] ?? [:],
              case .object = results[key] ?? [:] else { throw Payload.Invalid() }
        local["testMatrix"][key][field] = .string(value)
    }

    func cycle(_ device: MatrixDevice, local: inout J) throws {
        guard details.isEmpty else { throw Payload.Invalid() }
        let next = status(device, results: local["testMatrix"]).next
        try write(next.rawValue, field: device.rawValue, local: &local)
    }

    func note(_ text: String, replacing original: String, local: inout J) throws {
        guard note(in: local["testMatrix"]) == original else { throw JSONFileError.changed }
        try write(text, field: "note", local: &local)
    }
}

struct TestMatrix {
    struct Category: Identifiable {
        let id: String
        let title: String
        let badge: String?
        let items: [MatrixRow]
    }
    let categories: [Category]

    static func load() throws -> Self {
        guard let url = Bundle.main.url(forResource: "matrix", withExtension: "json") else { throw Payload.Invalid() }
        let content = try JSONDecoder().decode(J.self, from: Data(contentsOf: url))
        guard case .array(let categories) = content["categories"], !categories.isEmpty,
              case .object = content["details"] else { throw Payload.Invalid() }
        return try Self(categories: categories.map { raw in
            guard let id = raw["id"].string, let title = raw["title"].string,
                  case .array(let rows) = raw["items"] else { throw Payload.Invalid() }
            return try Category(id: id, title: title, badge: raw["badge"]["text"].string,
                                items: rows.map { try MatrixRow($0, cases: content["details"]) })
        })
    }

    static func reset(_ local: inout J) { local.fields["testMatrix"] = nil }
}
