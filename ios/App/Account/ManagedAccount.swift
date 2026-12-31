import Foundation

struct ManagedAccount: Equatable, Identifiable {
    let uid: String
    let email: String
    let displayName: String
    let isAdmin: Bool
    let isAnonymous: Bool
    let isTestUser: Bool
    let createdAt: String
    let updatedAt: String

    var id: String { uid }
    var kind: String { isAnonymous ? "匿名" : isTestUser ? "テスト" : "通常" }

    init(uid: String, fields: [String: Any], granted: Bool) {
        self.uid = uid
        email = fields["email"] as? String ?? ""
        displayName = fields["displayName"] as? String ?? ""
        isAdmin = granted
        isAnonymous = fields["isAnonymous"] as? Bool == true
        isTestUser = fields["isTestUser"] as? Bool == true
        createdAt = fields["createdAt"] as? String ?? ""
        updatedAt = fields["updatedAt"] as? String ?? ""
    }
}

struct PendingProfile: Equatable {
    let uid: String
    let email: String
    let displayName: String
    let isAdmin: Bool
    let sessionID: UUID
}

struct AdminWrite {
    enum Grant { case keep, add, remove }
    let fields: [String: Any]?
    let grant: Grant
    var alreadySaved = false
}

enum AdminMutation {
    case create(PendingProfile)
    case edit(ManagedAccount, String, Bool)
    case delete(ManagedAccount)

    var uid: String {
        switch self {
        case .create(let profile): profile.uid
        case .edit(let target, _, _), .delete(let target): target.uid
        }
    }

    func plan(actor: String, grant: GrantSnapshot, current: ManagedAccount?, hasGrant: Bool) throws -> AdminWrite {
        guard grant.allowsAdmin, !actor.isEmpty else { throw AccountError.denied }
        if actor == uid {
            guard case .edit(_, _, true) = self, hasGrant else { throw AccountError.ownAccount }
        }
        if let current, current.isAdmin != hasGrant { throw AccountError.conflict }
        let now = JST.iso(Date())
        switch self {
        case .create(let profile):
            if let current {
                // 応答だけを失った場合でも、既存のプロフィール・権限は上書きしない。
                guard current.uid == profile.uid, current.email == profile.email,
                      current.displayName == profile.displayName, current.isAdmin == profile.isAdmin,
                      !current.isAnonymous, !current.isTestUser else { throw AccountError.conflict }
                return AdminWrite(fields: nil, grant: .keep, alreadySaved: true)
            }
            guard !hasGrant else { throw AccountError.conflict }
            return AdminWrite(fields: [
                "email": profile.email, "displayName": profile.displayName, "isAdmin": false,
                "isAnonymous": false, "isTestUser": false, "createdAt": now, "updatedAt": now
            ], grant: profile.isAdmin ? .add : .keep)
        case let .edit(target, name, admin):
            guard current == target else { throw AccountError.conflict }
            return AdminWrite(fields: ["displayName": name, "updatedAt": now],
                              grant: hasGrant == admin ? .keep : admin ? .add : .remove)
        case .delete(let target):
            guard current == target else { throw AccountError.conflict }
            return AdminWrite(fields: nil, grant: .remove)
        }
    }
}
