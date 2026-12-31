import CryptoKit
import Foundation
import os

/// 同期済みの編集番号は端末の時刻と切り離す。時刻が同じでも未送信の変更が残る。
struct ProfileSync: Codable, Equatable, Sendable {
    let deviceID: String
    var syncedRevision = 0
    var editedAt = 0
    var syncedAt = 0
    var remoteTime: Int?
    var remoteDevice: String?
    var remoteTag: String?

    /// 取引の応答が失われても、次回の起動時に同じ履歴を照合できるようにする。
    struct Unconfirmed: Codable, Equatable, Sendable {
        let id: String
        let revision: Int
        let contentTag: String
    }
    var unconfirmed: Unconfirmed?
}

struct Profile: Codable, Equatable, Sendable {
    let format: Int
    var data: J
    var local: J
    var revision: Int
    var sync: ProfileSync

    static func initial() -> Profile {
        Profile(format: 1, data: Payload.empty, local: [:], revision: 0,
                sync: ProfileSync(deviceID: UUID().uuidString))
    }

    func validated() throws -> Profile {
        guard format == 1, case .object = local, revision >= 0, revision < Int.max,
              (0...revision).contains(sync.syncedRevision),
              !sync.deviceID.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              sync.editedAt >= 0, sync.editedAt < Int.max, sync.syncedAt >= 0,
              (sync.remoteTime == nil) == (sync.remoteDevice == nil),
              (sync.remoteTime ?? 0) >= 0 else { throw ProfileError.corrupt }
        if let pending = sync.unconfirmed {
            guard UUID(uuidString: pending.id) != nil, !pending.contentTag.isEmpty,
                  (sync.syncedRevision...revision).contains(pending.revision) else { throw ProfileError.corrupt }
        }
        var result = self
        result.data = try Payload.normalized(data)
        return result
    }
}

enum ProfileError: LocalizedError {
    case corrupt, inaccessible, conflict, writeFailed, inactive

    var errorDescription: String? {
        switch self {
        case .corrupt: "端末の記録が壊れているため、読み書きを中止しました。"
        case .inaccessible: "端末の記録を読み込めません。ロックを解除して再度お試しください。"
        case .conflict: "保存先の記録が変わりました。記録を開き直してください。"
        case .writeFailed: "端末に保存できませんでした。空き容量を確認し、再度お試しください。"
        case .inactive: "ログイン状態が変わったため、操作を中止しました。"
        }
    }
}

/// 失効と最終書き込みの順序を固定する。待機中に失効した世代は書き込めない。
final class ProfileSession: Sendable {
    let id = UUID()
    private let active = OSAllocatedUnfairLock(initialState: true)

    func invalidate() { active.withLock { $0 = false } }

    func whileActive(_ action: () throws -> Void) throws {
        try active.withLock { isActive in
            guard isActive else { throw ProfileError.inactive }
            try action()
        }
    }
}

/// 複数ウインドウが別々の ProfileStore を作っても照合から書き込みまでを直列に扱う。
@globalActor
actor ProfileDisk {
    static let shared = ProfileDisk()
}

struct ProfileStore: Sendable {
    struct Snapshot: Sendable {
        let profile: Profile
        let fingerprint: SHA256.Digest?
    }

    private let directory: URL

    init(directory: URL = .applicationSupportDirectory.appending(path: "Profiles", directoryHint: .isDirectory)) {
        self.directory = directory
    }

    private func file(_ uid: String) throws -> URL {
        guard !uid.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw ProfileError.inactive }
        let key = SHA256.hash(data: Data(uid.utf8)).map { String(format: "%02x", $0) }.joined()
        return directory.appending(path: "profile-\(key).json", directoryHint: .notDirectory)
    }

    private func read(_ url: URL) throws -> Data? {
        do { return try Data(contentsOf: url) }
        catch CocoaError.fileReadNoSuchFile { return nil }
        catch { throw ProfileError.inaccessible }
    }

    @ProfileDisk
    func load(uid: String) throws -> Snapshot {
        guard let bytes = try read(file(uid)) else {
            return Snapshot(profile: .initial(), fingerprint: nil)
        }
        do {
            let profile = try JSONDecoder().decode(Profile.self, from: bytes).validated()
            return Snapshot(profile: profile, fingerprint: SHA256.hash(data: bytes))
        } catch {
            throw ProfileError.corrupt
        }
    }

    /// 同じ保存先を別の画面で開いた場合も、古いコピーで最新の記録を置き換えない。
    @ProfileDisk
    func save(_ proposed: Profile, uid: String, session: ProfileSession,
              replacing previous: SHA256.Digest?) throws -> Snapshot {
        let profile = try proposed.validated()
        let url = try file(uid)
        do {
            let bytes = try JSONEncoder().encode(profile)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            var folder = directory
            var attributes = URLResourceValues()
            attributes.isExcludedFromBackup = true
            try folder.setResourceValues(attributes)
            let existing = try read(url).map { SHA256.hash(data: $0) }
            guard existing == previous else { throw ProfileError.conflict }
            try Task.checkCancellation()
            try session.whileActive {
                try bytes.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            }
            return Snapshot(profile: profile, fingerprint: SHA256.hash(data: bytes))
        } catch let error as ProfileError {
            throw error
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw ProfileError.writeFailed
        }
    }
}
