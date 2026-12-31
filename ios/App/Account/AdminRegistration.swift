import Observation

/// 権限の再確認で管理画面が閉じても、認証済みのプロフィールだけは同じセッション中に再保存できる。
@MainActor @Observable
final class AdminRegistration {
    private var prepared: PendingProfile?
    private(set) var saving = false

    func pending(in store: DailyStore) -> PendingProfile? {
        guard store.adminRegistration === self, store.canUseCloud, store.isAdmin,
              prepared?.sessionID == store.sessionID else { return nil }
        return prepared
    }

    func register(in store: DailyStore, create: () async throws -> PendingProfile) async throws -> PendingProfile {
        try begin(in: store)
        defer { saving = false }
        guard prepared == nil else { throw AccountError.conflict }
        let created = try await create()
        guard store.isCurrent, created.sessionID == store.sessionID else { throw CloudError.inactive }
        // 認証完了と同時に通信が途切れても、UID を失って同じアドレスを再登録することがないようにする。
        prepared = created
        guard store.isAdmin else { throw AccountError.denied }
        try Task.checkCancellation()
        return created
    }

    func save(_ created: PendingProfile, in store: DailyStore,
              persist: (PendingProfile) async throws -> Void) async throws {
        try begin(in: store)
        defer { saving = false }
        guard pending(in: store) == created else { throw AccountError.conflict }
        do {
            try await persist(created)
        } catch {
            throw AccountError.pendingProfile
        }
        guard store.isCurrent else { throw CloudError.inactive }
        prepared = nil
    }

    private func begin(in store: DailyStore) throws {
        try Task.checkCancellation()
        guard store.adminRegistration === self, store.canUseCloud, store.isAdmin else { throw AccountError.denied }
        guard !saving else { throw AccountError.conflict }
        saving = true
    }

    func discard(_ confirmed: PendingProfile, in store: DailyStore) {
        guard !saving, pending(in: store) == confirmed else { return }
        clear()
    }

    func clear() { prepared = nil }
}
