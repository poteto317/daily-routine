import Foundation

struct SyncMonths: Sendable {
    let base: J
    let documents: [String: J]
    var manifest: J { .array(documents.keys.sorted().map(J.string)) }

    init(_ data: J) {
        base = .object(data.fields.filter { $0.key != "dailyHistory" })
        var groups = [String: [String: J]]()
        for (date, entry) in data["dailyHistory"].fields {
            groups[Self.key(date), default: [:]][date] = entry
        }
        documents = groups.mapValues { ["entries": .object($0)] }
    }

    static func key(_ date: String) -> String {
        guard date.range(of: #"^[0-9]{4}-[0-9]{2}-"#, options: .regularExpression) != nil else { return "other" }
        return String(date.prefix(7))
    }
}

struct SyncUpload: Sendable {
    let expected: RemoteRevision?
    let deviceID: String
    let id: String
    let contentTag: String
    let split: SyncMonths
    private(set) var warningBytes: Int?

    init(data: J, expected: RemoteRevision?, deviceID: String, id: String = UUID().uuidString) throws {
        self.expected = expected
        self.deviceID = deviceID
        self.id = try SyncDocuments.documentID(id)
        let body = try SyncPayload.checked(data, complete: true)
        contentTag = try RemoteRevision.tag(body)
        split = SyncMonths(body)
        var header = snapshot(at: Int(Date().timeIntervalSince1970 * 1000))
        header["updatedAt"] = header["uploadedAt"]
        let largest = try ([header] + split.documents.values).map(SyncBatch.byteCount).max() ?? 0
        warningBytes = largest >= 786_432 ? largest : nil
    }

    var main: J { ["data": split.base, "dailyHistoryMonths": split.manifest] }

    func snapshot(at time: Int) -> J {
        var document = main
        document["id"] = .string(id)
        document["deviceId"] = .string(deviceID)
        document["uploadedAt"] = .int(time)
        return document
    }
}

struct SyncBatch {
    enum Change { case set(J), promotion(J), delete }
    var changes = [String: Change]()
    var latest: RemoteRevision?

    static func byteCount(_ data: J) throws -> Int {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.withoutEscapingSlashes]
        let bytes = try encoder.encode(data).count
        guard bytes < 1_048_576 else { throw SyncError.tooLarge }
        return bytes
    }

    func validate(allowLarge: Bool) throws {
        var total = 0
        for case .set(let data) in changes.values {
            try SyncPayload.validateFirestore(data)
            let size = try Self.byteCount(data)
            guard allowLarge || size < 786_432 else { throw SyncError.confirmationNeeded }
            total += size
        }
        guard total < 10_485_760, changes.count <= 500 else { throw SyncError.tooLarge }
    }
}
