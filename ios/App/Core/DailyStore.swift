import Foundation
import Observation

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

    private let profiles: ProfileStore
    private let session = ProfileSession()
    private var saved: ProfileStore.Snapshot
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
    }

    func invalidate() {
        session.invalidate()
        isCurrent = false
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
        saved = result
    }
}
