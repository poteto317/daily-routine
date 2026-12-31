import FirebaseAppCheck
import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import Foundation

/// 管理者のログインを切り替えない。SDK が完了するまで一時アプリの後始末を維持する。
@MainActor
enum RegistrationAuth {
    static func create(using database: Firestore, credentials: LoginCredentials, emulatorPort: Int?,
                       authorize: () async throws -> Void) async throws -> (uid: String, email: String) {
        #if LOCAL_ONLY || (targetEnvironment(simulator) && !DEBUG)
        throw CloudError.unavailable
        #else
        let options = database.app.options
        #if targetEnvironment(simulator)
        guard AppLaunch.current == .testHost, let emulatorPort, emulatorPort == 19099,
              options.projectID == "demo-daily-routine",
              database.settings.host == "127.0.0.1:18080", !database.settings.isSSLEnabled
        else { throw CloudError.unavailable }
        #else
        guard AppLaunch.current == .firebase, emulatorPort == nil else { throw CloudError.unavailable }
        #endif

        let name = "registration-" + UUID().uuidString
        FirebaseApp.configure(name: name, options: options)
        guard let app = FirebaseApp.app(name: name) else { throw CloudError.unavailable }
        app.isDataCollectionDefaultEnabled = false
        let auth = Auth.auth(app: app)
        do {
            #if targetEnvironment(simulator)
            auth.useEmulator(withHost: "127.0.0.1", port: emulatorPort)
            #else
            // 起動時に設定した App Attest を一時アプリでも使用し、管理者のトークンは転用しない。
            guard let check = AppCheck.appCheck(app: app) else { throw CloudError.unavailable }
            let token = try await check.token(forcingRefresh: false)
            guard !token.token.isEmpty, token.expirationDate > Date() else { throw CloudError.unconfirmed }
            #endif
            try await authorize()
            try Task.checkCancellation()
            let result = try await auth.createUser(withEmail: credentials.email, password: credentials.password)
            let identity = (result.user.uid, result.user.email ?? credentials.email)
            try? auth.signOut()
            await app.delete()
            return identity
        } catch {
            try? auth.signOut()
            await app.delete()
            throw error
        }
        #endif
    }
}
