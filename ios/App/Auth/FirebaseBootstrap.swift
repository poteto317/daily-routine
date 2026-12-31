import DeviceCheck
import FirebaseAppCheck
import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import FirebaseFunctions
import Foundation

enum AppLaunch: Equatable {
    case testHost, unavailable
    #if LOCAL_ONLY
    case local
    #elseif DEBUG && targetEnvironment(simulator)
    case uiTest(reset: Bool, admin: Bool, anonymous: Bool)
    #elseif !targetEnvironment(simulator)
    case firebase
    #endif

    static var current: Self {
        guard NSClassFromString("XCTestCase") == nil else { return .testHost }
        let process = ProcessInfo.processInfo
        return resolve(environment: process.environment, arguments: process.arguments)
    }

    static func resolve(environment: [String: String], arguments: [String]) -> Self {
        if environment["XCTestConfigurationFilePath"] != nil || environment["XCTestBundlePath"] != nil {
            return .testHost
        }
        #if LOCAL_ONLY
        return .local
        #elseif targetEnvironment(simulator)
        #if DEBUG
        if arguments.contains("-UITestSession") {
            return .uiTest(reset: arguments.contains("-UITestReset"), admin: arguments.contains("-UITestAdmin"),
                           anonymous: arguments.contains("-UITestAnonymous"))
        }
        #endif
        return .unavailable
        #else
        return .firebase
        #endif
    }
}

enum FirebaseBootstrap {
    static func valid(_ options: [String: Any], bundleID: String?) -> Bool {
        guard bundleID == "io.github.poteto317.dailyroutine",
              options["BUNDLE_ID"] as? String == bundleID,
              options["PROJECT_ID"] as? String == "daily-routine-app-8a832",
              let sender = options["GCM_SENDER_ID"] as? String, !sender.isEmpty,
              sender.utf8.allSatisfy({ (48...57).contains($0) }),
              let appID = options["GOOGLE_APP_ID"] as? String,
              let key = options["API_KEY"] as? String,
              key.range(of: "^AIza[A-Za-z0-9_-]{35}$", options: .regularExpression) != nil,
              key.utf8.count == 39 else { return false }
        let parts = appID.components(separatedBy: ":")
        return parts.count == 4 && parts[0] == "1" && parts[1] == sender && parts[2] == "ios"
            && !parts[3].isEmpty && parts[3].allSatisfy(\.isHexDigit)
    }

    @MainActor
    static func makeSession(mode: AppLaunch, directory: URL = .applicationSupportDirectory) -> SessionController? {
        switch mode {
        case .testHost, .unavailable:
            return nil
        #if LOCAL_ONLY
        case .local:
            guard Bundle.main.bundleIdentifier == "io.github.poteto317.dailyroutine.local" else { return nil }
            return SessionController(localDirectory: directory)
        #elseif DEBUG && targetEnvironment(simulator)
        case let .uiTest(reset, admin, anonymous):
            return SessionController(uiTestDirectory: directory, reset: reset, admin: admin, anonymous: anonymous)
        #elseif !targetEnvironment(simulator)
        case .firebase:
            guard AppLaunch.current == .firebase, let backend = liveBackend() else { return nil }
            return SessionController(backend: backend, profiles: ProfileStore())
        #endif
        }
    }

    #if !LOCAL_ONLY
    @MainActor
    private static func liveBackend() -> FirebaseSessionBackend? {
        let bundle = Bundle.main
        guard FirebaseApp.allApps?.isEmpty != false, DCAppAttestService.shared.isSupported,
              let url = bundle.url(forResource: "GoogleService-Info", withExtension: "plist"),
              let data = try? Data(contentsOf: url),
              let fields = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
              valid(fields, bundleID: bundle.bundleIdentifier),
              let options = FirebaseOptions(contentsOfFile: url.path) else { return nil }

        FirebaseConfiguration.shared.setLoggerLevel(.error)
        AppCheck.setAppCheckProviderFactory(AppAttestProviderFactory())
        FirebaseApp.configure(options: options)
        guard let app = FirebaseApp.app(), let appCheck = AppCheck.appCheck(app: app) else { return nil }
        let database = Firestore.firestore(app: app)
        let settings = FirestoreSettings()
        settings.cacheSettings = MemoryCacheSettings()
        database.settings = settings
        return FirebaseSessionBackend(auth: Auth.auth(app: app), database: database,
                                      functions: Functions.functions(app: app, region: "asia-northeast1"),
                                      appCheck: appCheck)
    }
    #endif
}
