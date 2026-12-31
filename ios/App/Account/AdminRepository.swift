import FirebaseFirestore
import Foundation

@MainActor
struct AdminRepository {
    let session: SessionController
    let store: DailyStore

    var pendingProfile: PendingProfile? {
        guard session.store === store, session.grant.allowsAdmin else { return nil }
        return store.adminRegistration.pending(in: store)
    }

    private func access() throws -> CloudAccess {
        try Task.checkCancellation()
        guard store.canUseCloud, store.isAdmin, session.grant.allowsAdmin else { throw AccountError.denied }
        return try session.requireCloud(for: store)
    }

    func list() async throws -> [ManagedAccount] {
        let cloud = try access()
        return try await cloud.gate.run {
            // createdAt のない旧プロフィールも対象。isAdmin 欄は認可・表示に使わない。
            let profiles = try await cloud.read(cloud.collection("accounts"))
            _ = try access()
            let grants = try await cloud.read(cloud.collection("accountAdminGrants"))
            _ = try access()
            let admins = Set(grants.map(\.documentID))
            guard admins.contains(cloud.uid) else { throw AccountError.denied }
            return profiles.map {
                ManagedAccount(uid: $0.documentID, fields: $0.data(), granted: admins.contains($0.documentID))
            }.sorted { $0.createdAt == $1.createdAt ? $0.uid < $1.uid : $0.createdAt > $1.createdAt }
        }
    }

    func register(email: String, password: String, displayName: String, isAdmin: Bool,
                  emulatorPort: Int? = nil) async throws -> PendingProfile {
        let cloud = try access()
        let credentials = try LoginCredentials(email: email, password: password, register: true)
        do {
            return try await cloud.gate.run {
                try await store.adminRegistration.register(in: store) {
                    let grant = try cloud.document("accountAdminGrants/" + cloud.uid)
                    let created = try await RegistrationAuth.create(using: grant.firestore, credentials: credentials,
                                                                     emulatorPort: emulatorPort) {
                        _ = try access()
                        guard try await cloud.read(grant).exists else { throw AccountError.denied }
                        _ = try access()
                    }
                    let name = displayName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                        ? created.email.components(separatedBy: "@")[0] : displayName
                    return PendingProfile(uid: created.uid, email: created.email, displayName: name, isAdmin: isAdmin,
                                          sessionID: store.sessionID)
                }
            }
        } catch CloudError.timeout {
            throw AccountError.authUnknown
        }
    }

    func save(_ created: PendingProfile) async throws {
        guard created.sessionID == store.sessionID else { throw CloudError.inactive }
        try await store.adminRegistration.save(created, in: store) { profile in
            try await apply(.create(profile))
        }
    }

    func edit(_ target: ManagedAccount, displayName: String, isAdmin: Bool) async throws {
        try await apply(.edit(target, displayName, isAdmin))
    }

    func delete(_ target: ManagedAccount) async throws {
        try await apply(.delete(target))
    }

    private func apply(_ change: AdminMutation) async throws {
        let cloud = try access()
        let actor = cloud.uid
        let uid = change.uid
        guard !actor.contains("/"), !uid.contains("/") else { throw CloudError.invalidPath }
        let ownGrant = try cloud.document("accountAdminGrants/" + actor)
        let grant = try cloud.document("accountAdminGrants/" + uid)
        let profile = try cloud.document("accounts/" + uid)
        try await cloud.transaction { tx in
            guard try tx.getDocument(ownGrant).exists else { throw AccountError.denied }
            let fields = try tx.getDocument(profile).data()
            let granted = actor == uid ? true : try tx.getDocument(grant).exists
            let current = fields.map { ManagedAccount(uid: uid, fields: $0, granted: granted) }
            let write = try change.plan(actor: actor, grant: .granted, current: current, hasGrant: granted)
            if write.alreadySaved { return }
            if let fields = write.fields {
                if case .create = change { tx.setData(fields, forDocument: profile) }
                else { tx.updateData(fields, forDocument: profile) }
            } else {
                tx.deleteDocument(profile)
            }
            switch write.grant {
            case .keep: break
            case .add: tx.setData([:], forDocument: grant)
            case .remove: tx.deleteDocument(grant)
            }
        }
        _ = try access()
    }
}
