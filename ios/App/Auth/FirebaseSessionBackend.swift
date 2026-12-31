import Foundation
#if !LOCAL_ONLY
import FirebaseAppCheck
import FirebaseAuth
import FirebaseFirestore
import FirebaseFunctions
#endif

@MainActor
protocol SessionBackend: AnyObject {
    var currentUser: SessionUser? { get }
    func observe(_ changed: @escaping (SessionUser?) -> Void) -> () -> Void
    func login(_ credentials: LoginCredentials?) async throws -> SessionUser
    func logout() throws
    func verifyApp() async throws
    func services(for store: DailyStore) throws -> SessionServices
}

struct SessionServices {
    let cloud: CloudAccess?
    let ensureProfile: @MainActor () async throws -> Void
    let watchGrant: @MainActor (@escaping (GrantSnapshot) -> Void) throws -> () -> Void
    var syncGateway: (any SyncGateway)? = nil
}

#if !LOCAL_ONLY
@MainActor
final class FirebaseSessionBackend: SessionBackend {
    private let auth: Auth
    private let database: Firestore
    private let functions: Functions?
    private let appCheck: AppCheck?

    init(auth: Auth, database: Firestore, functions: Functions?, appCheck: AppCheck?) {
        self.auth = auth
        self.database = database
        self.functions = functions
        self.appCheck = appCheck
    }

    var currentUser: SessionUser? { auth.currentUser.map(SessionUser.init) }

    func observe(_ changed: @escaping (SessionUser?) -> Void) -> () -> Void {
        let token = auth.addStateDidChangeListener { _, user in
            changed(user.map(SessionUser.init))
        }
        return { [auth] in auth.removeStateDidChangeListener(token) }
    }

    func login(_ credentials: LoginCredentials?) async throws -> SessionUser {
        let result: AuthDataResult
        if let credentials {
            if credentials.register {
                result = try await auth.createUser(withEmail: credentials.email, password: credentials.password)
            } else {
                result = try await auth.signIn(withEmail: credentials.email, password: credentials.password)
            }
        } else {
            result = try await auth.signInAnonymously()
        }
        // 期限切れ後のログアウトと次の認証の解禁は SessionController が続けて行う。
        return SessionUser(result.user)
    }

    func logout() throws { try auth.signOut() }

    func verifyApp() async throws {
        guard let appCheck else { throw CloudError.unavailable }
        let issued = try await appCheck.token(forcingRefresh: true)
        guard !issued.token.isEmpty, issued.expirationDate > Date() else { throw CloudError.unconfirmed }
    }

    func services(for store: DailyStore) throws -> SessionServices {
        guard let user = currentUser, user.uid == store.uid, !user.uid.contains("/") else {
            throw CloudError.inactive
        }
        let cloud = try CloudAccess(store: store, auth: auth, database: database, functions: functions)
        let profile = try cloud.document("accounts/\(user.uid)")
        let grant = try cloud.document("accountAdminGrants/\(user.uid)")
        return SessionServices(cloud: cloud, ensureProfile: {
            try await cloud.transaction { transaction in
                guard try !transaction.getDocument(profile).exists else { return }
                let fields = try CloudValue.fields(user.profile(at: Date()))
                transaction.setData(fields, forDocument: profile)
            }
        }, watchGrant: { update in
            try cloud.observe(grant) { snapshot in
                guard let snapshot else { update(.failed); return }
                update(GrantSnapshot(exists: snapshot.exists, cached: snapshot.metadata.isFromCache,
                                     pending: snapshot.metadata.hasPendingWrites))
            }
        })
    }
}

private extension SessionUser {
    init(_ user: FirebaseAuth.User) {
        self.init(uid: user.uid, email: user.email, isAnonymous: user.isAnonymous)
    }
}
#endif
