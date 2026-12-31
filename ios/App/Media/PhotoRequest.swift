import Foundation

enum PhotoOperation: String {
    case receipt = "scanBudgetReceipt"
    case workout = "identifyWorkoutExercise"

    /// 写真以外のキーや、端末用のメモなどが紛れ込んだリクエストは拒否する。
    func validate(_ fields: J) throws {
        guard fields.fields.count == 1 else { throw PhotoError.invalidRequest }
        switch self {
        case .receipt:
            guard case let .array(names) = fields["categories"], names.count <= 100,
                  names.allSatisfy({ Self.valid($0, limit: 100) }) else { throw PhotoError.invalidRequest }
        case .workout:
            guard case let .array(exercises) = fields["exercises"], (1...200).contains(exercises.count),
                  exercises.allSatisfy({
                      $0.fields.count == 2 && Self.valid($0["id"], limit: 200) && Self.valid($0["name"], limit: 200)
                  }) else { throw PhotoError.invalidRequest }
        }
    }

    static let whitespace = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: "\u{FEFF}"))

    private static func valid(_ field: J, limit: Int) -> Bool {
        guard let text = field.string, text.utf16.count <= limit else { return false }
        return !text.trimmingCharacters(in: whitespace).isEmpty
    }
}

/// 判定中に元データの並びが変わっても、応答には確認した時と同じ候補を渡す。
struct PhotoPurpose: Equatable {
    let operation: PhotoOperation
    let options: [J]

    static func receipt(_ rows: [J]) -> Self { Self(.receipt, rows: rows, limit: 100) }
    static func workout(_ rows: [J]) -> Self { Self(.workout, rows: rows, limit: 200) }

    private init(_ operation: PhotoOperation, rows: [J], limit: Int) {
        self.operation = operation
        options = Array(rows.lazy.compactMap { row -> J? in
            guard let id = row["id"].string, !id.trimmingCharacters(in: PhotoOperation.whitespace).isEmpty,
                  operation == .receipt || (id.utf16.count <= 200 && row["deleted"] != true),
                  let raw = row["name"].string else { return nil }
            let text = raw.trimmingCharacters(in: PhotoOperation.whitespace)
            var units = text.utf16.prefix(limit)
            if let last = units.last, UTF16.isLeadSurrogate(last) { units = units.dropLast() }
            let name = String(decoding: units, as: UTF16.self).trimmingCharacters(in: PhotoOperation.whitespace)
            guard !name.isEmpty else { return nil }
            return ["id": .string(id), "name": .string(name)]
        }.prefix(limit))
    }

    var fields: J {
        switch operation {
        case .receipt: ["categories": .array(options.map { $0["name"] })]
        case .workout: ["exercises": .array(options)]
        }
    }
}

@MainActor
struct PhotoRequest {
    private let verify: @MainActor (DailyStore) async throws -> CloudCredentials
    private let send: @MainActor (PhotoOperation, J, DailyStore, CloudCredentials) async throws -> J

    init(session: SessionController) {
        self.init(verify: { store in
            try await session.requireCloud(for: store).photoCredentials()
        }, send: { operation, body, store, credentials in
            try await session.requireCloud(for: store).callPhoto(operation, payload: body, credentials: credentials)
        })
    }

    init(verify: @escaping @MainActor (DailyStore) async throws -> CloudCredentials,
         send: @escaping @MainActor (PhotoOperation, J, DailyStore, CloudCredentials) async throws -> J) {
        self.verify = verify
        self.send = send
    }

    static func denial(for store: DailyStore) -> PhotoError? {
        guard store.canUseCloud else { return .unavailable }
        return store.isAnonymous ? .anonymous : nil
    }

    func call(_ name: String, jpeg: Data, fields: J, store: DailyStore) async throws -> J {
        func check() throws {
            try Task.checkCancellation()
            guard store.isCurrent else { throw CloudError.inactive }
            if let reason = Self.denial(for: store) { throw reason }
        }
        try check()
        guard let operation = PhotoOperation(rawValue: name) else { throw PhotoError.invalidRequest }
        try operation.validate(fields)
        var body = fields
        body["image"] = .string(try await PhotoProcessor.encoded(jpeg))
        try check()
        let credentials = try await verify(store)
        try check()
        try credentials.validate()
        let result = try await send(operation, body, store, credentials)
        try check()
        return result
    }
}
