import Foundation

/// 利用者の切替時に失効した通知を判別する。OS に残った ID のハッシュだけを
/// 削除が確認できるまで保持し、タップ起動でも古い通知を履歴に取り込まない。
@MainActor
final class NotificationCleanup {
    private let file: URL?
    private var loaded = false
    private var needsRemoval = false
    private var revoked = Set<String>()

    init(file: URL?) {
        self.file = file
    }

    func restore() throws -> Bool {
        guard let file, !loaded else { return false }
        do {
            let bytes = try Data(contentsOf: file)
            let ids = try JSONDecoder().decode(Set<String>.self, from: bytes)
            guard !ids.isEmpty, ids.allSatisfy({ Data(base64Encoded: $0)?.count == 32 }) else {
                throw NotificationIssue.storage
            }
            revoked.formUnion(ids)
            needsRemoval = true
            loaded = true
            return true
        } catch CocoaError.fileReadNoSuchFile {
            loaded = true
            return false
        }
    }

    func begin(booked: Set<String>) {
        revoked = Set(booked.map(DeviceNotice.digest))
    }

    func revoke(_ ids: Set<String>) {
        revoked.formUnion(ids.map(DeviceNotice.digest))
    }

    func contains(_ id: String) -> Bool {
        !revoked.isEmpty && revoked.contains(DeviceNotice.digest(id))
    }

    func rebooked(_ ids: Set<String>) {
        if !revoked.isEmpty { revoked.subtract(ids.map(DeviceNotice.digest)) }
    }

    func saveRemaining(_ ids: Set<String>) throws {
        guard var file else { return }
        let bytes = try JSONEncoder().encode(Set(ids.map(DeviceNotice.digest)))
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try bytes.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        needsRemoval = true
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try file.setResourceValues(values)
    }

    /// OS の削除確認後も、既に届いたタップが遅れて処理される可能性がある。
    /// メモリ上の判定は同じ ID が改めて登録されるまで維持する。
    func cleared() throws {
        guard let file, needsRemoval else { return }
        do { try FileManager.default.removeItem(at: file) }
        catch CocoaError.fileNoSuchFile {}
        needsRemoval = false
    }
}
