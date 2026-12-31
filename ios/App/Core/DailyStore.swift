import Foundation
import Observation
import os

@MainActor @Observable
final class DailyStore {
    enum Access {
        case offline, localOnly, uiTest, firebase
    }

    private let access: Access
    var isLocalOnly: Bool { access == .localOnly }
    var canUseCloud: Bool {
        #if LOCAL_ONLY
        false
        #else
        isCurrent && access == .firebase
        #endif
    }

    let uid: String
    let email: String?
    let isAnonymous: Bool
    private var adminGranted = false
    var isAdmin: Bool {
        get { isCurrent && adminGranted }
        set { adminGranted = isCurrent && !isLocalOnly && newValue }
    }
    private(set) var isCurrent = true
    private(set) var now = Date()
    var today: String { JST.day(now) }

    var data: J { saved.profile.data }
    var local: J { saved.profile.local }
    var revision: Int { saved.profile.revision }
    var sync: ProfileSync { saved.profile.sync }
    var hasLocalChanges: Bool { revision != sync.syncedRevision }
    var sessionID: UUID { session.id }

    @ObservationIgnored let workDraft = WorkDraftState()
    @ObservationIgnored let adminRegistration = AdminRegistration()
    private let profiles: ProfileStore
    private let session = ProfileSession()
    private var saved: ProfileStore.Snapshot
    private let committedRevision: OSAllocatedUnfairLock<Int?>
    @ObservationIgnored private var writing = false
    @ObservationIgnored private var waiting: [CheckedContinuation<Void, Never>] = []

    static func open(uid: String, email: String? = nil, isAnonymous: Bool = false,
                     profiles: ProfileStore, access: Access = .offline) async throws -> DailyStore {
        let saved = try await profiles.load(uid: uid)
        try Task.checkCancellation()
        return DailyStore(uid: uid, email: email, isAnonymous: isAnonymous, profiles: profiles, saved: saved, access: access)
    }

    private init(uid: String, email: String?, isAnonymous: Bool, profiles: ProfileStore,
                 saved: ProfileStore.Snapshot, access: Access) {
        self.access = access
        self.uid = uid
        self.email = email
        self.isAnonymous = isAnonymous
        self.profiles = profiles
        self.saved = saved
        committedRevision = OSAllocatedUnfairLock(initialState: saved.profile.revision)
    }

    func invalidate() {
        session.invalidate()
        workDraft.clear()
        adminRegistration.clear()
        committedRevision.withLock { $0 = nil }
        isCurrent = false
        WeatherPreload.cancelIfUnavailable(in: self)
        isAdmin = false
    }

    func refreshClock(_ date: Date = Date()) {
        if isCurrent { now = date }
    }

    func edit(_ change: (inout J) throws -> Void) async throws {
        try await editBoth { data, _ in try change(&data) }
    }

    func editLocal(_ change: (inout J) throws -> Void) async throws {
        try await editBoth { _, local in try change(&local) }
    }

    func editBoth(_ change: (inout J, inout J) throws -> Void) async throws {
        try await commit { profile in
            try change(&profile.data, &profile.local)
            guard profile.data != data else { return }
            profile.revision += 1
            let editedAt = Int(Date().timeIntervalSince1970 * 1000)
            profile.sync.editedAt = max(profile.sync.editedAt + 1, editedAt)
        }
    }

    /// 保存待ちの間も UI は操作可能。変更は直前の保存の確定後に最新のコピーへ適用する。
    /// 同期時もこの入口で編集番号の検査と同期基準の更新を一緒に行う。
    func commit(_ change: (inout Profile) throws -> Void) async throws {
        if writing {
            await withCheckedContinuation { waiting.append($0) }
        }
        writing = true
        defer {
            if waiting.isEmpty { writing = false }
            else { waiting.removeFirst().resume() }
        }
        try Task.checkCancellation()
        guard isCurrent else { throw ProfileError.inactive }

        var next = saved.profile
        try change(&next)
        guard isCurrent else { throw ProfileError.inactive }
        guard next != saved.profile else { return }
        let result = try await profiles.save(next, uid: uid, session: session, replacing: saved.fingerprint)
        guard isCurrent else { throw ProfileError.inactive }
        committedRevision.withLock { $0 = result.profile.revision }
        saved = result
        WeatherPreload.cancelIfUnavailable(in: self)
    }
}

extension DailyStore {
    /// Firestore の取引はメインスレッド以外からも、書き込み直前の編集世代を確認する。
    func revisionCheck(_ expected: Int) -> @Sendable () throws -> Void {
        { [committedRevision] in
            guard committedRevision.withLock({ $0 == expected }) else { throw SyncError.changed }
        }
    }

    func receive(_ record: SyncRecord, expected: Int, stillCurrent: () -> Bool) async throws {
        try await applySync(record.data, baseline: record.revision, expected: expected, stillCurrent: stillCurrent)
    }

    func restore(_ entry: SyncEntry, expected: Int, stillCurrent: () -> Bool) async throws {
        try await applySync(entry.record.data, baseline: entry.effectiveRevision, expected: expected, stillCurrent: stillCurrent)
    }

    private func applySync(_ data: J, baseline: RemoteRevision, expected: Int, stillCurrent: () -> Bool) async throws {
        try await commit { profile in
            guard profile.revision == expected, stillCurrent(), profile.sync.unconfirmed == nil
            else { throw SyncError.changed }
            profile.data = try Payload.merge(local: profile.data, remote: LogDateMigration.corrected(data))
            profile.revision += 1
            profile.sync.record(baseline, sent: profile.revision, current: profile.revision)
        }
    }

    func beginUpload(_ transfer: SyncUpload, expected: Int) async throws -> ProfileSync.Unconfirmed {
        let pending = ProfileSync.Unconfirmed(id: transfer.id, revision: expected, contentTag: transfer.contentTag)
        try await commit { profile in
            guard profile.revision == expected, profile.sync.unconfirmed == nil else { throw SyncError.changed }
            profile.sync.unconfirmed = pending
        }
        return pending
    }

    func finishUpload(_ pending: ProfileSync.Unconfirmed, confirmed remote: RemoteRevision?) async throws {
        try await commit { profile in
            guard profile.sync.unconfirmed == pending else { throw SyncError.changed }
            if let remote {
                guard remote.deviceID == profile.sync.deviceID, remote.contentTag == pending.contentTag else {
                    throw SyncError.changed
                }
                profile.sync.record(remote, sent: pending.revision, current: profile.revision)
            }
            profile.sync.unconfirmed = nil
        }
    }
}

private extension ProfileSync {
    mutating func record(_ remote: RemoteRevision, sent: Int, current: Int) {
        syncedRevision = sent
        syncedAt = Int(Date().timeIntervalSince1970 * 1000)
        remoteTime = remote.lastModified
        remoteDevice = remote.deviceID
        remoteTag = remote.contentTag
        editedAt = current == sent ? remote.lastModified : max(editedAt, remote.lastModified + 1)
    }
}
