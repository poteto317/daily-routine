import FirebaseAuth
import FirebaseCore
import XCTest
@testable import DailyRoutine

final class AuthTests: XCTestCase {
    func testHostNeverEnablesAutomaticMessagingOrBundlesLiveOptions() {
        let bundle = Bundle.main
        XCTAssertEqual(bundle.object(forInfoDictionaryKey: "FirebaseMessagingAutoInitEnabled") as? Bool, false)
        XCTAssertEqual(bundle.object(forInfoDictionaryKey: "FirebaseAppDelegateProxyEnabled") as? Bool, false)
        #if targetEnvironment(simulator)
        XCTAssertNil(bundle.url(forResource: "GoogleService-Info", withExtension: "plist"))
        #endif
    }
}

extension AuthTests {
    private func isolatedDirectory() throws -> URL {
        let folder = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        addTeardownBlock { try FileManager.default.removeItem(at: folder) }
        return folder
    }

    @MainActor
    func testLocalOnlyPersistsOfflineAndCannotGainPrivileges() async throws {
        let root = try isolatedDirectory()
        let first = SessionController(localDirectory: root)
        await first.start()
        let store = try XCTUnwrap(first.store)
        XCTAssertTrue(store.isLocalOnly)
        XCTAssertFalse(store.canUseCloud)
        XCTAssertNil(first.cloud)
        store.isAdmin = true
        XCTAssertFalse(store.isAdmin)
        XCTAssertNil(store.email)
        XCTAssertFalse(store.isAnonymous)
        try await store.edit { $0["settings"]["theme"] = "dark" }
        let second = SessionController(localDirectory: root)
        await second.start()
        let restored = try XCTUnwrap(second.store)
        XCTAssertEqual(restored.uid, store.uid)
        XCTAssertNotEqual(restored.sessionID, store.sessionID)
        XCTAssertEqual(restored.data["settings"]["theme"], "dark")
        let normal = try await DailyStore.open(uid: restored.uid, profiles: ProfileStore(directory: root))
        XCTAssertEqual(normal.data["settings"]["theme"], "light")
        XCTAssertFalse(normal.canUseCloud)
        XCTAssertFalse(normal.isLocalOnly)
        XCTAssertThrowsError(try second.requireCloud(for: restored))
    }

    #if DEBUG && targetEnvironment(simulator)
    @MainActor
    func testUITestRequiresExplicitFlagAndResetIsScopedToItsOwnDirectory() async throws {
        let root = try isolatedDirectory()
        let local = SessionController(localDirectory: root)
        await local.start()
        let record = try XCTUnwrap(local.store)
        try await record.edit { $0["settings"]["theme"] = "local" }

        XCTAssertEqual(AppLaunch.resolve(environment: [:], arguments: []), .unavailable)
        XCTAssertEqual(AppLaunch.resolve(environment: [:], arguments: ["-UITestAdmin"]), .unavailable)
        let mode = AppLaunch.resolve(environment: [:], arguments: ["-UITestSession", "-UITestAdmin"])
        let first = try XCTUnwrap(FirebaseBootstrap.makeSession(mode: mode, directory: root))
        await first.start()
        let store = try XCTUnwrap(first.store)
        XCTAssertFalse(store.isLocalOnly)
        XCTAssertFalse(store.canUseCloud)
        XCTAssertTrue(store.isAdmin)
        XCTAssertNil(first.cloud)
        try await store.edit { $0["settings"]["theme"] = "test" }
        let resumed = try XCTUnwrap(FirebaseBootstrap.makeSession(
            mode: AppLaunch.resolve(environment: [:], arguments: ["-UITestSession"]), directory: root))
        await resumed.start()
        XCTAssertEqual(resumed.store?.data["settings"]["theme"], "test")
        XCTAssertEqual(resumed.store?.isAdmin, false)
        let clear = try XCTUnwrap(FirebaseBootstrap.makeSession(mode: AppLaunch.resolve(
            environment: [:], arguments: ["-UITestSession", "-UITestReset"]), directory: root))
        await clear.start()
        XCTAssertEqual(clear.store?.data["settings"]["theme"], "light")
        let unchanged = SessionController(localDirectory: root)
        await unchanged.start()
        XCTAssertEqual(unchanged.store?.data["settings"]["theme"], "local")
    }
    #endif

    @MainActor
    func testXCTestTakesPrecedenceOverEveryLaunchArgument() {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let host = AppLaunch.resolve(environment: ["XCTestConfigurationFilePath": "unit"],
                                     arguments: ["-UITestSession", "-UITestReset", "-UITestAdmin"])
        XCTAssertNil(FirebaseBootstrap.makeSession(mode: host))
        XCTAssertTrue(FirebaseApp.allApps?.isEmpty ?? true)
    }

    func testWrongBundleProjectOrMissingOptionFailsClosed() {
        let bundle = "io.github.poteto317.dailyroutine"
        let basic = ["PROJECT_ID": "daily-routine-app-8a832", "BUNDLE_ID": bundle,
                     "GOOGLE_APP_ID": "1:42:ios:abc123", "GCM_SENDER_ID": "42",
                     "API_KEY": "AIza" + String(repeating: "x", count: 35)]
        XCTAssertTrue(FirebaseBootstrap.valid(basic, bundleID: bundle))
        XCTAssertFalse(FirebaseBootstrap.valid(basic, bundleID: bundle + ".local"))
        for (field, invalid) in [
            "BUNDLE_ID": "example.other", "PROJECT_ID": "demo-daily-routine", "GCM_SENDER_ID": "45",
            "API_KEY": " ", "GOOGLE_APP_ID": "1:42:ios:invalid",
        ] {
            var values = basic
            values[field] = invalid
            XCTAssertFalse(FirebaseBootstrap.valid(values, bundleID: bundle), field)
            values.removeValue(forKey: field)
            XCTAssertFalse(FirebaseBootstrap.valid(values, bundleID: bundle), field)
        }
    }

    func testCredentialsValidationAndAuthErrorsKeepSecretsPrivate() throws {
        XCTAssertThrowsError(try LoginCredentials(email: "bad", password: "secret!", register: false))
        XCTAssertThrowsError(try LoginCredentials(email: "a@b.example", password: "12345", register: true))
        let login = try LoginCredentials(email: " a@b.example ", password: "secret!", register: true)
        XCTAssertEqual(login.email, "a@b.example")
        XCTAssertFalse(String(reflecting: login).contains("secret!"))
        XCTAssertFalse(String(describing: login).contains("secret!"))
        let backendError = NSError(domain: AuthErrors.domain, code: AuthErrorCode.invalidCredential.rawValue,
                                   userInfo: [NSLocalizedDescriptionKey: "secret!"])
        let text = LoginFailure.message(backendError)
        XCTAssertFalse(text.contains("secret!"))
        XCTAssertTrue(text.contains("パスワード"))
        XCTAssertTrue(LoginFailure.message(NSError(domain: AuthErrors.domain,
            code: AuthErrorCode.networkError.rawValue)).contains("通信"))
        XCTAssertFalse(LoginFailure.message(NSError(domain: "unknown", code: 0,
            userInfo: [NSLocalizedDescriptionKey: "secret!"])).contains("secret!"))
    }

    func testInitialProfileMatchesOwnerRuleAndNeverGrantsPrivileges() {
        let user = SessionUser(uid: "u", email: "test@example.com", isAnonymous: false)
        XCTAssertEqual(user.profile(at: Date(timeIntervalSince1970: 0)), [
            "email": "test@example.com", "displayName": "test", "isAdmin": false, "isAnonymous": false,
            "isTestUser": true, "createdAt": "1970-01-01T00:00:00.000Z", "updatedAt": "1970-01-01T00:00:00.000Z",
        ])
        let guest = SessionUser(uid: "g", email: nil, isAnonymous: true).profile(at: Date())
        XCTAssertEqual(guest["displayName"], "匿名ユーザー")
        XCTAssertEqual(guest["email"], "")
        XCTAssertEqual(guest["isAnonymous"], true)
        XCTAssertEqual(guest["isAdmin"], false)
    }

    func testServerGrantMustBeCommittedAndPresent() {
        XCTAssertFalse(GrantSnapshot.cached.allowsAdmin)
        XCTAssertFalse(GrantSnapshot(exists: true, cached: true, pending: false).allowsAdmin)
        XCTAssertFalse(GrantSnapshot(exists: true, cached: false, pending: true).allowsAdmin)
        XCTAssertFalse(GrantSnapshot(exists: false, cached: false, pending: false).allowsAdmin)
        XCTAssertTrue(GrantSnapshot(exists: true, cached: false, pending: false).allowsAdmin)
    }
}

extension AuthTests {
    @MainActor
    func testRequestReturnsAtDeadlineWithoutWaitingForSDKAndIgnoresLateSuccess() async throws {
        XCTAssertEqual(CloudRequest().timeout, .seconds(30))
        let delayed = SuspendedValue<Int>()
        let task = Task {
            try await CloudRequest(timeout: .milliseconds(50)).run { await delayed.wait() }
        }
        try await waitFor { delayed.isWaiting }
        // SDK が取り消しを無視しても、呼び出し元は復帰できる。
        let fallback = Task {
            try await Task.sleep(for: .seconds(1))
            delayed.complete(999)
        }
        defer { fallback.cancel() }
        do { _ = try await task.value; XCTFail("期限後の応答が採用された") }
        catch { XCTAssertEqual(error as? CloudError, .timeout) }
        XCTAssertTrue(delayed.isWaiting)
        delayed.complete(42)
        try await waitFor { delayed.didReturn }
        let next = try await CloudRequest().run { 17 }
        XCTAssertEqual(next, 17)
    }

    @MainActor
    func testCancelledRequestReturnsWhileUnderlyingCallIsStillWaiting() async throws {
        let delayed = SuspendedValue<Int>()
        let task = Task {
            try await CloudRequest(timeout: .seconds(1)).run { await delayed.wait() }
        }
        try await waitFor { delayed.isWaiting }
        task.cancel()
        do { _ = try await task.value; XCTFail("取り消した要求が成功した") }
        catch { XCTAssertTrue(error is CancellationError) }
        delayed.complete(2)
    }

    @MainActor
    func testSessionRejectsNewRequestAndLateReplyAfterSameUIDReturns() async throws {
        let first = SessionGate(uid: "a", sessionID: UUID(), currentUID: { "a" })
        let next = SessionGate(uid: "a", sessionID: UUID(), currentUID: { "a" })
        XCTAssertFalse(SessionGate.permits(previous: first.identity, current: next.identity))
        let delayed = SuspendedValue<Int>()
        let task = Task { try await first.run { await delayed.wait() } }
        try await waitFor { delayed.isWaiting }
        first.invalidate()
        delayed.complete(7)
        do { _ = try await task.value; XCTFail("古い応答が採用された") }
        catch { XCTAssertEqual(error as? CloudError, .inactive) }
        do {
            _ = try await first.run { XCTFail("失効した要求を開始した"); return 0 }
            XCTFail("失効した要求が成功した")
        } catch { XCTAssertEqual(error as? CloudError, .inactive) }
        let result = try await next.run { 8 }
        XCTAssertEqual(result, 8)
        let switched = SessionGate(uid: "a", sessionID: UUID(), currentUID: { "b" })
        XCTAssertThrowsError(try switched.check())
    }

    func testCloudValuesPreserveBooleansNumbersAndNullAndRefuseMalformedObjects() throws {
        let value: J = ["items": [true, 1, 9_007_199_254_740_993, .null, ["name": "水"]]]
        let fields = try CloudValue.fields(value)
        let items = try XCTUnwrap(fields["items"] as? [Any])
        XCTAssertTrue(items[3] is NSNull)
        XCTAssertEqual(try CloudValue.json(fields), value)
        XCTAssertThrowsError(try CloudValue.fields([]))
        XCTAssertThrowsError(try CloudValue.fields(["bad": .double(.infinity)]))
        XCTAssertThrowsError(try CloudValue.json(["date": Date()]))
    }

    @MainActor
    private func waitFor(_ ready: () -> Bool) async throws {
        let end = ContinuousClock.now.advanced(by: .seconds(2))
        while !ready() {
            guard ContinuousClock.now < end else { throw WaitFailure.timeout }
            try await Task.sleep(for: .milliseconds(1))
        }
    }
}

private enum WaitFailure: Error { case timeout }

@MainActor
private final class SuspendedValue<T> {
    private var continuation: CheckedContinuation<T, Never>?
    var isWaiting: Bool { continuation != nil }
    private(set) var didReturn = false

    func wait() async -> T {
        let result: T = await withCheckedContinuation { continuation = $0 }
        didReturn = true
        return result
    }

    func complete(_ value: T) {
        continuation?.resume(returning: value)
        continuation = nil
    }
}

extension AuthTests {
    @MainActor
    func testRestoringAndRevokingGrantHidesAdminPageAndLateGrantCannotReopenIt() async throws {
        let backend = TestAuthentication()
        let controller = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()))
        await controller.start()
        XCTAssertNil(controller.store)
        XCTAssertEqual(controller.phase, .restoring)
        backend.emit(backend.owner)
        try await waitFor { controller.store != nil }
        let first = try XCTUnwrap(controller.store)
        XCTAssertFalse(first.isAdmin)
        let oldGrant = try XCTUnwrap(backend.grant)
        oldGrant(.granted)
        XCTAssertTrue(first.isAdmin)
        let navigation = AppNavigation()
        navigation.open("account-admin")
        navigation.reconcile(AppRoutes(store: first))
        XCTAssertEqual(navigation.selection, "account-admin")
        oldGrant(.cached)
        navigation.reconcile(AppRoutes(store: first))
        XCTAssertFalse(first.isAdmin)
        XCTAssertEqual(navigation.selection, "home")
        oldGrant(.granted)
        oldGrant(.failed)
        XCTAssertFalse(first.isAdmin)
        backend.emit(nil)
        XCTAssertFalse(first.isCurrent)
        XCTAssertNil(controller.store)
        let login = try LoginCredentials(email: "b@example.com", password: "secret!", register: true)
        await controller.login(login)
        try await waitFor { controller.store?.uid == "b" }
        let middle = try XCTUnwrap(controller.store)
        XCTAssertFalse(AppRoutes(store: middle).contains("account-admin"))
        XCTAssertFalse(middle.isAdmin)
        XCTAssertTrue(controller.logout())
        XCTAssertFalse(middle.isCurrent)
        await controller.login(try LoginCredentials(email: "a@example.com", password: "secret!", register: false))
        try await waitFor { controller.store?.uid == "a" }
        let last = try XCTUnwrap(controller.store)
        XCTAssertNotEqual(first.sessionID, last.sessionID)
        oldGrant(.granted)
        XCTAssertFalse(last.isAdmin)
        backend.grant?(.granted)
        XCTAssertTrue(last.isAdmin)
        backend.grant?(.absent)
        XCTAssertFalse(last.isAdmin)
    }

    @MainActor
    func testSignOutFailureDoesNotReportSuccessAndCredentialsNeverReachProfile() async throws {
        let root = try isolatedDirectory()
        let backend = TestAuthentication()
        let controller = SessionController(backend: backend, profiles: ProfileStore(directory: root))
        await controller.start()
        backend.emit(nil)
        let credentials = try LoginCredentials(email: "a@example.com", password: "secret!", register: false)
        await controller.login(credentials)
        try await waitFor { controller.store != nil }
        let store = try XCTUnwrap(controller.store)
        try await store.editLocal { $0["value"] = "記録" }
        let files = try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
        XCTAssertEqual(files.count, 1)
        let body = try String(contentsOf: XCTUnwrap(files.first), encoding: .utf8)
        XCTAssertFalse(body.contains("secret!"))
        XCTAssertFalse(body.contains(credentials.email))
        backend.rejectLogout = true
        XCTAssertFalse(controller.logout())
        XCTAssertNotNil(controller.problem)
        XCTAssertTrue(store.isCurrent)
        backend.rejectLogout = false
        XCTAssertTrue(controller.logout())
        XCTAssertNil(controller.store)
        await controller.login(nil)
        try await waitFor { controller.store?.isAnonymous == true }
        XCTAssertNil(controller.store?.local.fields["value"])
    }

    @MainActor
    func testLateAuthenticationAfterTimeoutIsNotAdopted() async throws {
        let backend = TestAuthentication()
        let delayed = SuspendedValue<SessionUser>()
        backend.delayed = delayed
        let controller = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()),
                                           request: CloudRequest(timeout: .milliseconds(50)))
        await controller.start()
        backend.emit(nil)
        let login = Task { await controller.login(nil) }
        try await waitFor { delayed.isWaiting }
        await login.value
        XCTAssertEqual(controller.phase, .signedOut)
        XCTAssertFalse(controller.busy)
        XCTAssertNotNil(controller.problem)
        delayed.complete(backend.owner)
        try await waitFor { delayed.didReturn }
        await Task.yield()
        XCTAssertNil(controller.store)
        XCTAssertNil(backend.currentUser)
        backend.delayed = nil
        await controller.login(nil)
        try await waitFor { controller.store?.isAnonymous == true }
    }

    @MainActor
    func testAnonymousRetryCannotStartBeforeTimedOutLoginAndLogoutFinish() async throws {
        let backend = TestAuthentication()
        let delayed = SuspendedValue<SessionUser>()
        backend.delayed = delayed
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()),
                                        request: CloudRequest(timeout: .milliseconds(60)))
        await session.start()
        backend.emit(nil)
        let credentials = try LoginCredentials(email: "a@example.com", password: "secret!", register: false)
        let first = Task { await session.login(credentials) }
        try await waitFor { delayed.isWaiting }
        let fallback = Task {
            try await Task.sleep(for: .seconds(2))
            delayed.complete(backend.owner)
        }
        defer { fallback.cancel() }
        await first.value
        XCTAssertFalse(session.busy)
        XCTAssertNotNil(session.problem)
        XCTAssertTrue(delayed.isWaiting)
        XCTAssertTrue(session.finishingLogin)
        XCTAssertTrue(session.loginBlocked)
        await session.verifyApp()
        XCTAssertEqual(session.verification, .idle)

        // A の応答前に B を要求する。B を許すと、A の完了が共通の currentUser を上書きする。
        backend.delayed = nil
        await session.login(nil)
        XCTAssertNil(backend.currentUser)
        XCTAssertEqual(session.phase, .signedOut)
        XCTAssertNil(session.store)

        backend.rejectLogout = true
        delayed.complete(backend.owner)
        try await waitFor { delayed.didReturn && !session.finishingLogin }
        XCTAssertTrue(session.loginBlocked)
        XCTAssertEqual(session.phase, .failed)
        XCTAssertNil(session.store)
        await session.login(nil)
        XCTAssertEqual(backend.currentUser, backend.owner)
        await session.retry()
        XCTAssertEqual(session.phase, .failed)
        backend.rejectLogout = false
        await session.retry()
        XCTAssertNil(backend.currentUser)
        XCTAssertEqual(session.phase, .signedOut)
        XCTAssertFalse(session.loginBlocked)
        XCTAssertNil(session.problem)

        await session.login(nil)
        try await waitFor { session.store?.isAnonymous == true }
        XCTAssertEqual(backend.currentUser?.uid, session.store?.uid)
    }

    @MainActor
    func testCancelledLoginBlocksOnlyWhileUnderlyingAuthIsInFlight() async throws {
        let backend = TestAuthentication()
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()))
        await session.start()
        backend.emit(nil)
        let beforeStart = Task { await session.login(nil) }
        beforeStart.cancel()
        await beforeStart.value
        XCTAssertFalse(session.loginBlocked)
        XCTAssertNil(backend.currentUser)

        let delayed = SuspendedValue<SessionUser>()
        backend.delayed = delayed
        let first = Task { await session.login(nil) }
        try await waitFor { delayed.isWaiting }
        first.cancel()
        try await waitFor { session.finishingLogin }
        await first.value
        XCTAssertFalse(session.busy)
        XCTAssertTrue(session.loginBlocked)
        backend.delayed = nil
        await session.login(nil)
        XCTAssertNil(backend.currentUser)
        delayed.complete(backend.owner)
        try await waitFor { !session.loginBlocked }
        XCTAssertNil(backend.currentUser)
        XCTAssertNil(session.store)
        await session.login(nil)
        try await waitFor { session.store?.isAnonymous == true }
    }

    @MainActor
    func testProfileFailureDoesNotBlockOfflineRecordAndRetryIsExplicit() async throws {
        let backend = TestAuthentication()
        backend.rejectProfile = true
        let controller = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()))
        await controller.start()
        backend.emit(backend.owner)
        try await waitFor { controller.profileProblem != nil }
        let store = try XCTUnwrap(controller.store)
        try await store.editLocal { $0["draft"] = "残す" }
        backend.rejectProfile = false
        controller.retryProfile()
        try await waitFor { controller.profileProblem == nil && !controller.savingProfile }
        XCTAssertEqual(store.local["draft"], "残す")
        XCTAssertTrue(store.isCurrent)
    }
}

@MainActor
private final class TestAuthentication: SessionBackend {
    let owner = SessionUser(uid: "a", email: "a@example.com", isAnonymous: false)
    var currentUser: SessionUser?
    var change: ((SessionUser?) -> Void)?
    var grant: ((GrantSnapshot) -> Void)?
    var delayed: SuspendedValue<SessionUser>?
    var rejectLogout = false
    var rejectProfile = false
    var rejectAppCheck = false

    func emit(_ user: SessionUser?) {
        currentUser = user
        change?(user)
    }

    func observe(_ changed: @escaping (SessionUser?) -> Void) -> () -> Void {
        change = changed
        return { [weak self] in self?.change = nil }
    }

    func login(_ credentials: LoginCredentials?) async throws -> SessionUser {
        let user: SessionUser
        if let delayed { user = await delayed.wait() }
        else if let credentials {
            user = SessionUser(uid: credentials.register ? "b" : "a", email: credentials.email, isAnonymous: false)
        } else {
            user = SessionUser(uid: "guest", email: nil, isAnonymous: true)
        }
        emit(user)
        return user
    }

    func logout() throws {
        if rejectLogout { throw LoginFailure.failed }
        emit(nil)
    }

    func verifyApp() async throws {
        if rejectAppCheck { throw CloudError.unconfirmed }
    }

    func services(for store: DailyStore) throws -> SessionServices {
        SessionServices(cloud: nil, ensureProfile: {
            if self.rejectProfile { throw CloudError.unconfirmed }
        }, watchGrant: { [weak self] update in
            self?.grant = update
            return { [weak self] in self?.grant = nil }
        })
    }
}

extension AuthTests {
    @MainActor
    func testReplacedGrantListenerNeverRestoresPreviouslyRevokedGrant() async throws {
        let backend = TestAuthentication()
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()))
        await session.start()
        backend.emit(backend.owner)
        try await waitFor { session.store != nil }
        let store = try XCTUnwrap(session.store)
        let old = try XCTUnwrap(backend.grant)
        old(.failed)
        session.refreshGrant()
        backend.grant?(.absent)
        old(.granted)
        XCTAssertFalse(store.isAdmin)
        XCTAssertEqual(session.grant, .absent)
    }

    @MainActor
    func testInterveningSignOutNotificationInvalidatesStoreEvenWhenUIDAlreadyReturned() async throws {
        let backend = TestAuthentication()
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()))
        await session.start()
        backend.emit(backend.owner)
        try await waitFor { session.store != nil }
        let store = try XCTUnwrap(session.store)
        backend.grant?(.granted)
        let navigation = AppNavigation()
        navigation.open("account-admin")
        navigation.reconcile(AppRoutes(store: store))
        XCTAssertEqual(navigation.selection, "account-admin")
        // SDK ではすでに A に戻っていても、待機していた A → 未認証 の通知が届く。
        backend.change?(nil)
        XCTAssertFalse(store.isCurrent)
        XCTAssertFalse(store.isAdmin)
        XCTAssertNil(session.store)
        navigation.reconcile(AppRoutes(store: store))
        XCTAssertEqual(navigation.selection, "home")
    }

    @MainActor
    func testRestorationDeadlineRetryIgnoresPreviousListener() async throws {
        let backend = TestAuthentication()
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()),
                                        request: CloudRequest(timeout: .milliseconds(60)))
        await session.start()
        let expired = try XCTUnwrap(backend.change)
        try await waitFor { session.phase == .failed }
        await session.retry()
        expired(nil)
        XCTAssertEqual(session.phase, .restoring)
        backend.emit(backend.owner)
        try await waitFor { session.store != nil }
    }

    @MainActor
    func testInvalidFirestorePathsFailBeforeReachingSDK() {
        XCTAssertNoThrow(try CloudAccess.validatePath("users/one/dailyHistory/2026-01", document: true))
        XCTAssertNoThrow(try CloudAccess.validatePath("users/one/syncSnapshots", document: false))
        for malformed in ["", "/users/one", "users//one", "users/", "users/..", "users/one/dailyHistory"] {
            XCTAssertThrowsError(try CloudAccess.validatePath(malformed, document: true), malformed)
        }
    }
}

extension AuthTests {
    @MainActor
    func testPreLoginVerificationReportsResultsWithoutSigningIn() async throws {
        let backend = TestAuthentication()
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: try isolatedDirectory()))
        await session.start()
        backend.emit(nil)
        backend.rejectAppCheck = true
        await session.verifyApp()
        XCTAssertEqual(session.verification, .failed)
        XCTAssertNil(session.store)
        backend.rejectAppCheck = false
        await session.verifyApp()
        XCTAssertEqual(session.verification, .verified)
        XCTAssertNil(session.store)
        XCTAssertEqual(session.phase, .signedOut)
    }

    @MainActor
    func testCorruptAnonymousProfileRemainsIdentifiableForLogoutWarning() async throws {
        let root = try isolatedDirectory()
        let profiles = ProfileStore(directory: root)
        let previous = try await DailyStore.open(uid: "guest", isAnonymous: true, profiles: profiles)
        try await previous.editLocal { $0["test"] = 1 }
        let file = try XCTUnwrap(FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil).first)
        let broken = Data("{".utf8)
        try broken.write(to: file)
        let backend = TestAuthentication()
        let session = SessionController(backend: backend, profiles: profiles)
        await session.start()
        backend.emit(SessionUser(uid: "guest", email: nil, isAnonymous: true))
        try await waitFor { session.phase == .failed }
        XCTAssertNil(session.store)
        XCTAssertTrue(session.isAnonymous)
        XCTAssertTrue(session.canLogout)
        XCTAssertEqual(try Data(contentsOf: file), broken)
    }
}
