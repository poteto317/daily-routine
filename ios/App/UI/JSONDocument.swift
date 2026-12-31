import SwiftUI
import UniformTypeIdentifiers

enum JSONFileError: LocalizedError {
    case invalid, overLimit(Int), changed, access

    var errorDescription: String? {
        switch self {
        case .invalid: "ファイルの形式を確認してください。UTF-8 の JSON を読み込めます。"
        case .overLimit(let limit): "ファイルが上限の \(ByteCountFormatter.string(fromByteCount: Int64(limit), countStyle: .binary)) を超えています。"
        case .changed: "対象または記録が変更されました。内容を確認して選び直してください。"
        case .access: "ファイルを扱えませんでした。アクセス権と保存先を確認してください。"
        }
    }
}

/// ファイルの取り込みは読み取りと検証まで。書き換えは対象機能の確認後に一括で行う。
struct JSONDocument: FileDocument {
    static let defaultLimit = 32 * 1024 * 1024
    static let readableContentTypes: [UTType] = [.json]
    private let bytes: Data
    private let validate: @Sendable () throws -> Void

    private init(bytes: Data, validate: @escaping @Sendable () throws -> Void) {
        self.bytes = bytes
        self.validate = validate
    }

    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw JSONFileError.invalid }
        _ = try Self.decode(data)
        self.init(bytes: data, validate: {})
    }

    func contents() throws -> Data {
        try Task.checkCancellation()
        try validate()
        return bytes
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: try contents())
    }

    @MainActor
    static func export(_ value: J, store: DailyStore, limit: Int = defaultLimit,
                       selection: JSONSelection? = nil) async throws -> Self {
        guard store.isCurrent else { throw ProfileError.inactive }
        let check = store.revisionCheck(store.revision)
        let data = try await encode(value, limit: limit)
        try check()
        return Self(bytes: data) {
            try selection?.validate()
            try check()
        }
    }

    @MainActor
    static func load(_ url: URL, store: DailyStore, limit: Int = defaultLimit) async throws -> J {
        guard store.isCurrent else { throw ProfileError.inactive }
        let check = store.revisionCheck(store.revision)
        let value = try await read(url, limit: limit)
        try Task.checkCancellation()
        try check()
        return value
    }

    private static func encode(_ value: J, limit: Int) async throws -> Data {
        try Task.checkCancellation()
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        let data = try encoder.encode(value)
        guard data.count <= limit else { throw JSONFileError.overLimit(limit) }
        try Task.checkCancellation()
        try JSONStructure.check(data)
        return data
    }

    private static func read(_ url: URL, limit: Int) async throws -> J {
        try Task.checkCancellation()
        guard url.isFileURL else { throw JSONFileError.access }
        let granted = url.startAccessingSecurityScopedResource()
        defer { if granted { url.stopAccessingSecurityScopedResource() } }
        var failure: NSError?
        var result: Result<Data, Error>?
        NSFileCoordinator().coordinate(readingItemAt: url, error: &failure) { file in
            result = Result { try LimitedFile.read(file, limit: limit) }
        }
        guard failure == nil, let result else { throw JSONFileError.access }
        do { return try decode(result.get(), limit: limit) }
        catch LimitedFile.Failure.overLimit { throw JSONFileError.overLimit(limit) }
    }

    static func decode(_ data: Data, limit: Int = defaultLimit) throws -> J {
        guard data.count <= limit else { throw JSONFileError.overLimit(limit) }
        let bytes = data.starts(with: [0xef, 0xbb, 0xbf]) ? data.dropFirst(3) : data
        guard String(data: bytes, encoding: .utf8) != nil, !bytes.contains(0) else { throw JSONFileError.invalid }
        do {
            try JSONStructure.check(bytes)
            return try JSONDecoder().decode(J.self, from: bytes)
        } catch is CancellationError { throw CancellationError() }
        catch { throw JSONFileError.invalid }
    }
}

struct JSONRestore {
    let summary: String
    private let update: @MainActor (inout J) throws -> Void

    init(_ summary: String, update: @escaping @MainActor (inout J) throws -> Void) {
        self.summary = summary
        self.update = update
    }

    @MainActor
    func apply(to store: DailyStore, revision: Int, current: () -> Bool = { true }) async throws {
        try await store.edit { data in
            guard current(), store.revision == revision else { throw JSONFileError.changed }
            try update(&data)
        }
    }
}

/// 選択を開いた時点で対象・保存世代を固定する。元の月に戻っても中止済みの選択は再利用しない。
final class JSONSelection: Sendable {
    private let active = ProfileSession()
    private let owner: UUID
    private let revision: Int
    private let target: [String]
    private let matches: @Sendable () throws -> Void

    @MainActor
    init(store: DailyStore, target: [String]) {
        owner = store.sessionID
        revision = store.revision
        self.target = target
        matches = store.revisionCheck(store.revision)
    }

    func cancel() { active.invalidate() }

    func validate() throws {
        do { try active.whileActive { try matches() } }
        catch { throw JSONFileError.changed }
    }

    @MainActor
    func apply(_ pending: JSONRestore, to store: DailyStore, target: [String]) async throws {
        guard store.sessionID == owner, self.target == target else { throw JSONFileError.changed }
        try validate()
        try await pending.apply(to: store, revision: revision) { (try? self.validate()) != nil }
    }
}
