#if DEBUG && targetEnvironment(simulator)
import FirebaseAuth
import FirebaseFirestore
import XCTest
@testable import DailyRoutine

final class AuthEmulatorTests: XCTestCase {
    @MainActor
    func testEmulatorOnlyUsesLoopbackAndMemoryCache() throws {
        let emulator = try FirebaseEmulator()
        addTeardownBlock { await emulator.close() }
        XCTAssertEqual(emulator.database.settings.host, "127.0.0.1:18080")
        XCTAssertFalse(emulator.database.settings.isSSLEnabled)
        XCTAssertTrue(emulator.database.settings.cacheSettings is MemoryCacheSettings)
        XCTAssertEqual(emulator.auth.app?.options.projectID, "demo-daily-routine")
    }

    @MainActor
    func testConcurrentInitialAPIKeyIssueInTwoWindowsLeavesOneConfirmedKey() async throws {
        try await FirebaseEmulator.withSession { emulator in
            let owner = try await emulator.login(LoginCredentials(
                email: UUID().uuidString.lowercased() + "@example.com", password: UUID().uuidString, register: true
            ))
            let operations = [true, false].map { readOnly in
                Task { @MainActor () throws -> APIKeyInfo? in
                    let keys = APIKeyRepository(session: emulator.session, store: owner)
                    do {
                        let key = try await keys.issue(confirmed: [], readOnly: readOnly)
                        defer { key.erase() }
                        XCTAssertNotNil(key.secret)
                        return key.info
                    } catch AccountError.conflict {
                        return nil
                    }
                }
            }
            var confirmed = [APIKeyInfo]()
            for operation in operations {
                if let saved = try await operation.value { confirmed.append(saved) }
            }
            let keys = APIKeyRepository(session: emulator.session, store: owner)
            let persisted = try await keys.list()
            XCTAssertEqual(confirmed.count, 1)
            XCTAssertTrue(confirmed == persisted)
            try await keys.revoke(confirmed: persisted)
            let remaining = try await keys.list()
            XCTAssertTrue(remaining.isEmpty)
        }
    }

    @MainActor
    func testAccountRegistrationOwnerRulesAndAnonymousSwitch() async throws {
        try await FirebaseEmulator.withSession { emulator in
            let email = UUID().uuidString.lowercased() + "@example.com"
            let password = UUID().uuidString
            let registered = try await emulator.login(LoginCredentials(email: email, password: password, register: true))
            let cloud = try emulator.session.requireCloud(for: registered)
            let profile = try await cloud.read(cloud.document("accounts/\(registered.uid)"))
            XCTAssertTrue((profile.data()?["email"] as? String) == email)
            XCTAssertEqual(profile.data()?["isAdmin"] as? Bool, false)
            XCTAssertFalse(registered.isAdmin)
            let own = try cloud.document("users/\(registered.uid)")
            let inserted = try await cloud.transaction { transaction in
                guard try !transaction.getDocument(own).exists else { return false }
                transaction.setData(["version": 1], forDocument: own)
                return true
            }
            XCTAssertTrue(inserted)
            let snapshots = try await cloud.read(cloud.collection("users/\(registered.uid)/syncSnapshots"))
            XCTAssertTrue(snapshots.isEmpty)
            XCTAssertTrue(emulator.session.logout())
            let guest = try await emulator.login()
            XCTAssertTrue(guest.isAnonymous)
            XCTAssertThrowsError(try cloud.check())
            let guestCloud = try emulator.session.requireCloud(for: guest)
            do {
                _ = try await guestCloud.read(own)
                XCTFail("別の利用者のデータを読み取れた")
            } catch {
                XCTAssertEqual((error as NSError).code, FirestoreErrorCode.Code.permissionDenied.rawValue)
            }
            do {
                try await guestCloud.transaction { transaction -> Void in
                    transaction.setData(["version": 2], forDocument: own)
                }
                XCTFail("別の利用者の記録を上書きできた")
            } catch {
                XCTAssertEqual((error as NSError).code, FirestoreErrorCode.Code.permissionDenied.rawValue)
            }
            let grant = try guestCloud.document("accountAdminGrants/\(guest.uid)")
            do {
                try await guestCloud.transaction { transaction -> Void in transaction.setData([:], forDocument: grant) }
                XCTFail("自分の権限を昇格できた")
            } catch {
                XCTAssertEqual((error as NSError).code, FirestoreErrorCode.Code.permissionDenied.rawValue)
            }
            XCTAssertFalse(guest.isAdmin)
            XCTAssertTrue(emulator.session.logout())
            let again = try await emulator.login(LoginCredentials(email: email, password: password, register: false))
            XCTAssertEqual(registered.uid, again.uid)
            XCTAssertNotEqual(registered.sessionID, again.sessionID)
            let fresh = try emulator.session.requireCloud(for: again)
            let unchanged = try await fresh.read(fresh.document("accounts/\(again.uid)"))
            XCTAssertTrue((unchanged.data()?["createdAt"] as? String) == (profile.data()?["createdAt"] as? String))
            let restored = try await fresh.read(own)
            XCTAssertEqual(restored.data()?["version"] as? Int, 1)
            XCTAssertThrowsError(try cloud.check())
        }
    }

    @MainActor
    func testTimeoutBlocksAnonymousRetryUntilSharedAuthHasSignedOut() async throws {
        let emulator = try FirebaseEmulator()
        addTeardownBlock { await emulator.close() }
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        addTeardownBlock { try? FileManager.default.removeItem(at: directory) }
        let backend = DelayedRegistration(emulator)
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: directory),
                                        request: CloudRequest(timeout: .seconds(1)))
        await session.start()
        try await emulator.waitFor { session.phase == .signedOut }

        let first = try LoginCredentials(email: UUID().uuidString.lowercased() + "@example.com",
                                         password: UUID().uuidString, register: true)
        let fallback = Task {
            try await Task.sleep(for: .seconds(5))
            backend.release()
        }
        defer { fallback.cancel() }
        await session.login(first)
        XCTAssertNotNil(session.problem)
        XCTAssertFalse(session.busy)
        XCTAssertTrue(backend.isWaiting)
        XCTAssertTrue(session.finishingLogin)
        await session.login(nil)
        XCTAssertTrue(emulator.auth.currentUser == nil)
        XCTAssertEqual(session.phase, .signedOut)
        XCTAssertNil(session.store)

        backend.release()
        try await emulator.waitFor { !session.finishingLogin }
        XCTAssertTrue(backend.registered)
        XCTAssertTrue(emulator.auth.currentUser == nil)
        XCTAssertNil(session.store)
        await session.login(nil)
        try await emulator.waitFor { session.store?.isAnonymous == true && !session.savingProfile }
        let guest = try XCTUnwrap(session.store)
        XCTAssertTrue(emulator.auth.currentUser?.isAnonymous == true)
        XCTAssertTrue(emulator.auth.currentUser?.uid == guest.uid)
        XCTAssertTrue(guest.isCurrent)
        XCTAssertTrue(session.logout())
    }

    @MainActor
    func testAbortingTransactionPreservesFailureAndCommitsNothing() async throws {
        try await FirebaseEmulator.withSession { emulator in
            let store = try await emulator.login()
            let cloud = try emulator.session.requireCloud(for: store)
            let record = try cloud.document("users/\(store.uid)")
            do {
                try await cloud.transaction { transaction -> Void in
                    transaction.setData(["rejected": true], forDocument: record)
                    throw CloudError.invalidData
                }
                XCTFail("拒否した取引を確定した")
            } catch { XCTAssertEqual(error as? CloudError, .invalidData) }
            let after = try await cloud.read(record)
            XCTAssertFalse(after.exists)
        }
    }

    @MainActor
    func testDelayedTransactionCannotWriteAfterTimeout() async throws {
        try await FirebaseEmulator.withSession { emulator in
            let store = try await emulator.login()
            let regular = try emulator.session.requireCloud(for: store)
            let slow = try CloudAccess(store: store, auth: emulator.auth, database: emulator.database,
                                       request: CloudRequest(timeout: .milliseconds(200)))
            let reference = try regular.document("users/\(store.uid)")
            let entered = expectation(description: "取引開始")
            let exited = expectation(description: "遅い更新の終了")
            let release = DispatchSemaphore(value: 0)
            do {
                try await slow.transaction { transaction in
                    entered.fulfill()
                    _ = release.wait(timeout: .now() + 2)
                    transaction.setData(["late": true], forDocument: reference)
                    exited.fulfill()
                }
                XCTFail("時間切れを検出しなかった")
            } catch { XCTAssertEqual(error as? CloudError, .timeout) }
            release.signal()
            await fulfillment(of: [entered, exited], timeout: 3)
            let after = try await regular.read(reference)
            XCTAssertFalse(after.exists)
        }
    }
}

/// SDK がキャンセル後も共通の Auth に成功を書き込む順序を再現する。
@MainActor
private final class DelayedRegistration: SessionBackend {
    private let base: FirebaseSessionBackend
    private var pending: CheckedContinuation<Void, Never>?
    private(set) var registered = false
    var isWaiting: Bool { pending != nil }
    var currentUser: SessionUser? { base.currentUser }

    init(_ emulator: FirebaseEmulator) {
        base = FirebaseSessionBackend(auth: emulator.auth, database: emulator.database, functions: nil, appCheck: nil)
    }

    func release() {
        pending?.resume()
        pending = nil
    }

    func login(_ credentials: LoginCredentials?) async throws -> SessionUser {
        guard credentials?.register == true else { return try await base.login(credentials) }
        await withCheckedContinuation { pending = $0 }
        let user = try await Task { try await base.login(credentials) }.value
        registered = currentUser == user && !user.isAnonymous
        return user
    }

    func logout() throws { try base.logout() }
    func observe(_ changed: @escaping (SessionUser?) -> Void) -> () -> Void { base.observe(changed) }
    func verifyApp() async throws { try await base.verifyApp() }
    func services(for store: DailyStore) throws -> SessionServices { try base.services(for: store) }
}
#endif
