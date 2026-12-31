#if DEBUG && targetEnvironment(simulator)
import FirebaseAppCheck
import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import XCTest
@testable import DailyRoutine

/// テストごとの名前付きアプリで Auth と Firestore だけを使う。接続先は firebase.json と固定で合わせる。
@MainActor
final class FirebaseEmulator {
    private let app: FirebaseApp
    private let directory: URL
    let auth: Auth
    let database: Firestore
    let session: SessionController

    init() throws {
        let environment = ProcessInfo.processInfo.environment
        let authHost = environment["FIREBASE_AUTH_EMULATOR_HOST"]
        let firestoreHost = environment["FIRESTORE_EMULATOR_HOST"]
        if authHost == nil && firestoreHost == nil {
            throw XCTSkip("Auth と Firestore のローカルエミュレータで実行してください。")
        }
        guard AppLaunch.current == .testHost, authHost == "127.0.0.1:19099",
              firestoreHost == "127.0.0.1:18080" else { throw CloudError.unavailable }

        let name = "emulator-" + UUID().uuidString
        let options = FirebaseOptions(googleAppID: "1:100000000000:ios:0000000000000000", gcmSenderID: "100000000000")
        options.projectID = "demo-daily-routine"
        // Installations が確認する長さを満たす架空値。プロジェクトや実際の鍵は使わない。
        options.apiKey = "AFAKE00" + UUID().uuidString.replacingOccurrences(of: "-", with: "")
        // SDK のシミュレータ用既定プロバイダも使わず、外部へトークンを要求しない。
        AppCheck.setAppCheckProviderFactory(nil)
        FirebaseApp.configure(name: name, options: options)
        app = try XCTUnwrap(FirebaseApp.app(name: name))
        app.isDataCollectionDefaultEnabled = false
        auth = Auth.auth(app: app)
        auth.useEmulator(withHost: "127.0.0.1", port: 19099)
        database = Firestore.firestore(app: app)
        let settings = FirestoreSettings()
        settings.host = "127.0.0.1:18080"
        settings.isSSLEnabled = false
        settings.cacheSettings = MemoryCacheSettings()
        database.settings = settings
        directory = URL.temporaryDirectory.appending(path: name, directoryHint: .isDirectory)
        let backend = FirebaseSessionBackend(auth: auth, database: database, functions: nil, appCheck: nil)
        session = SessionController(backend: backend, profiles: ProfileStore(directory: directory))
    }

    static func withSession(_ action: (FirebaseEmulator) async throws -> Void) async throws {
        let fixture = try FirebaseEmulator()
        do {
            await fixture.session.start()
            try await fixture.waitFor { fixture.session.phase != .restoring }
            guard fixture.session.phase == .signedOut else { throw CloudError.unconfirmed }
            try await action(fixture)
        } catch {
            await fixture.close()
            throw error
        }
        await fixture.close()
    }

    func login(_ credentials: LoginCredentials? = nil) async throws -> DailyStore {
        await session.login(credentials)
        try await waitFor { self.session.phase != .opening && !self.session.savingProfile }
        guard let store = session.store, session.profileProblem == nil else {
            XCTFail(session.problem ?? session.profileProblem ?? "認証の確定を確認できません。")
            throw CloudError.unconfirmed
        }
        return store
    }

    func waitFor(_ complete: () -> Bool) async throws {
        let deadline = ContinuousClock.now.advanced(by: .seconds(32))
        while !complete() {
            guard ContinuousClock.now < deadline else { throw CloudError.timeout }
            try await Task.sleep(for: .milliseconds(10))
        }
    }

    func close() async {
        if session.canLogout { XCTAssertTrue(session.logout()) }
        try? await database.terminate()
        await app.delete()
        try? FileManager.default.removeItem(at: directory)
    }
}
#endif
