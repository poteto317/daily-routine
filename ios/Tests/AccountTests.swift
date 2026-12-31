import SwiftUI
import CryptoKit
import FirebaseFirestore
import XCTest
@testable import DailyRoutine

final class AccountTests: XCTestCase {
    @MainActor
    func testLocalAndAnonymousCannotSendEvenWithValidText() async throws {
        XCTAssertEqual(AppLaunch.current, .testHost)
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let session = SessionController(localDirectory: directory)
        await session.start()
        let local = try XCTUnwrap(session.store)
        let anonymous = try await DailyStore.open(uid: "guest", isAnonymous: true,
                                                  profiles: ProfileStore(directory: directory), access: .firebase)
        for store in [local, anonymous] {
            XCTAssertFalse(store.canReport)
            do {
                _ = try await ReportRepository(session: session, store: store).submit(ReportDraft(description: "報告"))
                XCTFail("送信を拒否する")
            } catch AccountError.reportDenied {}
        }
        do {
            _ = try await APIKeyRepository(session: session, store: local).issue(confirmed: [], readOnly: true)
            XCTFail("端末版で発行しない")
        } catch CloudError.unavailable {}
        do {
            _ = try await AdminRepository(session: session, store: local).list()
            XCTFail("端末版で一覧を取得しない")
        } catch AccountError.denied {}
    }

    func testReportTrimsAndEnforcesUTF16LimitsBeforeWriting() throws {
        let title = String(repeating: "字", count: 100)
        let body = String(repeating: "🍎", count: 1_000)
        var draft = ReportDraft(title: " " + title, description: body + "\n", steps: body)
        XCTAssertNil(draft.problem)
        let fields = try draft.fields(uid: "a", meta: ["url": "/bug-report"], serverTime: "time")
        XCTAssertEqual(Set(fields.keys), ["uid", "title", "description", "stepsToReproduce", "meta", "status",
                                          "createdAt", "updatedAt"])
        XCTAssertEqual(fields["description"] as? String, body)
        XCTAssertEqual(fields["title"] as? String, title)
        XCTAssertEqual(fields["stepsToReproduce"] as? String, body)
        XCTAssertEqual(fields["uid"] as? String, "a")
        XCTAssertEqual(fields["createdAt"] as? String, "time")
        XCTAssertEqual(fields["updatedAt"] as? String, "time")
        XCTAssertEqual(fields["status"] as? String, "pending")
        draft.title += "字"
        XCTAssertNotNil(draft.problem)
        draft.title = ""
        draft.steps += "字"
        XCTAssertNotNil(draft.problem)
        draft.steps = ""
        draft.description += "字"
        XCTAssertNotNil(draft.problem)
        draft.description = "\u{feff}　\n"
        XCTAssertThrowsError(try draft.fields(uid: "a", meta: [:], serverTime: 1))
    }

    @MainActor
    func testReportUnknownWriteChecksSameIDAndDoesNotDuplicate() async throws {
        let receipts = ReportReceipts()
        let body = ReportDraft(description: "本文")
        var saved = [String]()
        do {
            _ = try await receipts.submit(body) { _ in throw CloudError.timeout } write: { id in
                saved.append(id)
                throw CloudError.timeout
            }
            XCTFail("確認できない送信を成功にしない")
        } catch {}
        let different = try await receipts.submit(ReportDraft(description: "別")) { _ in false } write: { _ in }
        let confirmed = try await receipts.submit(ReportDraft(description: " 本文 ")) { saved.contains($0) } write: { _ in
            XCTFail("同じ報告が届いている")
        }
        XCTAssertEqual(saved, [confirmed])
        XCTAssertNotEqual(confirmed, different)
        let next = try await receipts.submit(body) { saved.contains($0) } write: { id in
            saved.append(id)
            throw CloudError.timeout
        }
        XCTAssertEqual(saved, [confirmed, next])
        XCTAssertNotEqual(confirmed, next)
    }

    func testGrantRequiredAndLegacyIsAdminIgnored() throws {
        let old = ManagedAccount(uid: "target", fields: ["isAdmin": true], granted: false)
        XCTAssertFalse(old.isAdmin)
        let change = AdminMutation.delete(old)
        for grant in [GrantSnapshot.cached, .pending, .absent, .failed] {
            XCTAssertThrowsError(try change.plan(actor: "me", grant: grant, current: old, hasGrant: false))
        }
        let removed = try change.plan(actor: "me", grant: .granted, current: old, hasGrant: false)
        XCTAssertEqual(removed.grant, .remove)
        XCTAssertNil(removed.fields)
    }

    func testAdminCannotDemoteOrDeleteSelfOrReplaceChangedProfile() throws {
        let owner = ManagedAccount(uid: "me", fields: [:], granted: true)
        let other = ManagedAccount(uid: "target", fields: [:], granted: false)
        let changed = ManagedAccount(uid: "target", fields: ["updatedAt": "new"], granted: false)
        let nameOnly = AdminMutation.edit(owner, "新", true)
        let plan = try nameOnly.plan(actor: "me", grant: .granted, current: owner, hasGrant: true)
        XCTAssertEqual(Set(try XCTUnwrap(plan.fields).keys), ["displayName", "updatedAt"])
        XCTAssertEqual(plan.grant, .keep)
        for action in [AdminMutation.delete(owner), .edit(owner, "新", false)] {
            XCTAssertThrowsError(try action.plan(actor: "me", grant: .granted, current: owner, hasGrant: true))
        }
        let promote = AdminMutation.edit(other, "新", true)
        XCTAssertThrowsError(try promote.plan(actor: "me", grant: .granted, current: changed, hasGrant: false))
        XCTAssertEqual(try promote.plan(actor: "me", grant: .granted, current: other, hasGrant: false).grant, .add)
    }

    @MainActor
    func testFailedProfileSaveRetriesOnlyProfileForRegisteredUID() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "admin", profiles: ProfileStore(directory: directory),
                                              access: .firebase)
        store.isAdmin = true
        let flow = store.adminRegistration
        let pending = PendingProfile(uid: "created", email: "new@example.invalid", displayName: "新",
                                     isAdmin: true, sessionID: store.sessionID)
        do {
            _ = try await flow.register(in: store) { pending }
            try await flow.save(pending, in: store) { _ in throw CloudError.timeout }
            XCTFail("保存待ちのまま")
        } catch {}
        XCTAssertEqual(flow.pending(in: store), pending)
        try await flow.save(pending, in: store) { retry in
            XCTAssertEqual(retry, pending)
            let plan = try AdminMutation.create(retry).plan(actor: "me", grant: .granted, current: nil, hasGrant: false)
            XCTAssertEqual(plan.grant, .add)
            let fields = try XCTUnwrap(plan.fields)
            XCTAssertEqual(fields["isAdmin"] as? Bool, false)
            XCTAssertNil(fields["password"])
            let confirmed = ManagedAccount(uid: retry.uid, fields: fields, granted: true)
            let duplicate = try AdminMutation.create(retry).plan(actor: "me", grant: .granted,
                                                                 current: confirmed, hasGrant: true)
            XCTAssertTrue(duplicate.alreadySaved)
            XCTAssertThrowsError(try AdminMutation.create(retry).plan(actor: "me", grant: .granted,
                                                                      current: nil, hasGrant: true))
        }
        XCTAssertNil(flow.pending(in: store))
    }

    func testAPIKeyFormatScopeLifetimeAndErasure() throws {
        let now = Date(timeIntervalSince1970: 1_700_000_000)
        for readOnly in [true, false] {
            let key = try IssuedAPIKey(readOnly: readOnly, now: now)
            let secret = try XCTUnwrap(key.secret)
            XCTAssertTrue(secret.range(of: "^drk_[a-zA-Z0-9_-]{43}$", options: .regularExpression) != nil)
            let expected = SHA256.hash(data: Data(secret.utf8)).map { String(format: "%02x", $0) }.joined()
            XCTAssertEqual(key.info.hash, expected)
            let fields = try key.info.fields(uid: "a", serverTime: "server")
            XCTAssertEqual(fields["createdAt"] as? String, "server")
            XCTAssertEqual(fields["uid"] as? String, "a")
            XCTAssertEqual((fields["expiresAt"] as? Timestamp)?.seconds, 1_707_776_000)
            if readOnly { XCTAssertEqual(fields["scope"] as? String, "read") }
            else { XCTAssertNil(fields["scope"]) }
            XCTAssertEqual(fields.count, readOnly ? 4 : 3)
            XCTAssertTrue(key.info.active(at: Date(timeIntervalSince1970: 1_707_775_999)))
            XCTAssertFalse(key.info.active(at: Date(timeIntervalSince1970: 1_707_776_000)))
            key.erase()
            XCTAssertTrue(key.secret == nil)
        }
    }

    func testMissingExpiryIsInactiveAndUnknownScopeIsRestricted() throws {
        let hash = String(repeating: "a", count: 64)
        let record = try APIKeyInfo(uid: "a", hash: hash, fields: ["uid": "a", "scope": NSNull()])
        XCTAssertFalse(record.active(at: Date()))
        XCTAssertTrue(record.readOnly)
        XCTAssertThrowsError(try APIKeyInfo(uid: "b", hash: hash, fields: ["uid": "a"]))
    }

    @MainActor
    func testKeyChangeRejectsConcurrentReplacementAndUnconfirmedOrExtraKeys() async throws {
        let old = try IssuedAPIKey(readOnly: false).info
        let next = try IssuedAPIKey(readOnly: true).info
        let other = try IssuedAPIKey(readOnly: true).info
        do {
            try await APIKeyChange().apply(confirmed: [old], next: next, read: { [other] }) { _, _ in
                XCTFail("対象の差し替え後に削除しない")
            }
            XCTFail("同件数でも内容が異なる")
        } catch AccountError.conflict {}
        for after in [[other], [next, other], [old], []] {
            var remote = [old]
            do {
                try await APIKeyChange().apply(confirmed: [old], next: next, read: { remote }) { _, _ in remote = after }
                XCTFail("再照合できないキーを表示しない")
            } catch AccountError.keyUnknown {}
        }
    }

    @MainActor
    func testKeyReissueAndRevokeCheckServerOnLostResponseWithoutRepeating() async throws {
        let old = try IssuedAPIKey(readOnly: false).info
        let next = try IssuedAPIKey(readOnly: true).info
        var remote = [old]
        for replacement in [next, nil] {
            try await APIKeyChange().apply(confirmed: remote, next: replacement, read: { remote }) { previous, issued in
                XCTAssertEqual(previous, remote)
                remote.removeAll { previous.contains($0) }
                if let issued { remote.append(issued) }
                throw CloudError.timeout
            }
            XCTAssertEqual(remote, replacement.map { [$0] } ?? [])
        }
    }
}

extension AccountTests {
    func testExpiryRetainsMillisecondsAcrossFirestoreRoundTrip() throws {
        let key = try IssuedAPIKey(readOnly: false, now: Date(timeIntervalSince1970: 1_700_000_000.625))
        let fields = try key.info.fields(uid: "a", serverTime: "server")
        let expiry = try XCTUnwrap(fields["expiresAt"] as? Timestamp)
        XCTAssertEqual(expiry.nanoseconds, 625_000_000)
        XCTAssertEqual(key.info.expiresAt?.timeIntervalSince1970, 1_707_776_000.625)
        let restored = try APIKeyInfo(uid: "a", hash: key.info.hash, fields: fields)
        XCTAssertTrue(restored.active(at: Date(timeIntervalSince1970: 1_707_776_000.624)))
        XCTAssertFalse(restored.active(at: Date(timeIntervalSince1970: 1_707_776_000.625)))
    }

    @MainActor
    func testLateInitialKeyReadCannotStartAWrite() async throws {
        let lateRead = expectation(description: "読み込みが時間切れの後に終了")
        let next = try IssuedAPIKey(readOnly: false).info
        let request = CloudRequest(timeout: .milliseconds(30))
        do {
            _ = try await request.run {
                try await APIKeyChange().apply(confirmed: [], next: next, read: {
                    await withCheckedContinuation { resume in
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { resume.resume() }
                    }
                    lateRead.fulfill()
                    return []
                }, write: { _, _ in XCTFail("時間切れ後の発行") })
            }
            XCTFail("期限までに照合が完了しない")
        } catch CloudError.timeout {}
        await fulfillment(of: [lateRead], timeout: 3)
    }

    func testReportReceiptMustMatchUIDAndExactContent() {
        let draft = ReportDraft(title: " a ", description: " b ", steps: " c ")
        var record = ["uid": "first", "title": "a", "description": "b", "stepsToReproduce": "c", "status": "issued"]
        XCTAssertTrue(draft.matches(uid: "first", saved: record))
        XCTAssertFalse(draft.matches(uid: "second", saved: record))
        record["stepsToReproduce"] = "変更"
        XCTAssertFalse(draft.matches(uid: "first", saved: record))
    }

    func testDemotingAnotherAdminDoesNotWriteTheLegacyFlag() throws {
        let other = ManagedAccount(uid: "target", fields: ["isAdmin": false], granted: true)
        XCTAssertTrue(other.isAdmin)
        let change = AdminMutation.edit(other, "表示名", false)
        let write = try change.plan(actor: "me", grant: .granted, current: other, hasGrant: true)
        XCTAssertEqual(write.grant, .remove)
        XCTAssertEqual(write.fields?["displayName"] as? String, "表示名")
        XCTAssertNil(write.fields?["isAdmin"])
        XCTAssertThrowsError(try change.plan(actor: "me", grant: .granted, current: other, hasGrant: false))
    }
}

extension AccountTests {
    func testIssuedKeyAdoptsOnlyServerConfirmedDateAndScope() throws {
        let key = try IssuedAPIKey(readOnly: true)
        let created = Timestamp(seconds: 1_700_000_000, nanoseconds: 321_000_000)
        var fields = try key.info.fields(uid: "owner", serverTime: created)
        let record = try APIKeyInfo(uid: "owner", hash: key.info.hash, fields: fields)
        try key.confirm(record)
        XCTAssertEqual(key.info.createdAt, Date(timeIntervalSince1970: 1_700_000_000.321))
        XCTAssertThrowsError(try key.confirm(nil))
        fields.removeValue(forKey: "scope")
        let changed = try APIKeyInfo(uid: "owner", hash: key.info.hash, fields: fields)
        XCTAssertThrowsError(try key.confirm(changed))
    }
}

extension AccountTests {
    @MainActor
    func testAdminAndKeyRowsWrapForCompactWidthAndLargerText() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "owner", profiles: ProfileStore(directory: directory))
        let row = ManagedAccount(uid: "sample-account", fields: [
            "email": "sample-user@example.invalid", "displayName": "テスト利用者",
            "createdAt": "2026-12-31T15:01:02.003Z", "updatedAt": "2027-01-01T00:00:00Z"
        ], granted: true)
        let key = try IssuedAPIKey(readOnly: true, now: Date(timeIntervalSince1970: 1_700_000_000)).info
        func render(width: CGFloat, type: DynamicTypeSize, scheme: ColorScheme) throws -> UIImage {
            let card = DailySection("登録済み", systemImage: "person.2") {
                AdminRow(account: row, owner: store.uid, edit: {}, remove: {})
                Divider()
                APIKeySummary(key: key, now: Date(timeIntervalSince1970: 1_700_000_300))
            }
            .padding().background(DailyTheme.background)
            .environment(store)
            .environment(\.dynamicTypeSize, type)
            .environment(\.locale, Locale(identifier: "ja_JP"))
            .environment(\.colorScheme, scheme)
            let renderer = ImageRenderer(content: card)
            renderer.proposedSize = .init(width: width, height: nil)
            let image = try XCTUnwrap(renderer.uiImage)
            XCTAssertEqual(image.size.width, width)
            return image
        }
        let wide = try render(width: 720, type: .large, scheme: .light)
        let compact = try render(width: 320, type: .large, scheme: .light)
        let accessibility = try render(width: 320, type: .accessibility3, scheme: .dark)
        XCTAssertGreaterThan(compact.size.height, wide.size.height)
        XCTAssertGreaterThan(accessibility.size.height, compact.size.height)
        for (name, image) in [("wide", wide), ("compact", compact), ("accessibility", accessibility)] {
            let proof = XCTAttachment(image: image)
            proof.name = "account-" + name
            proof.lifetime = .keepAlways
            add(proof)
        }
    }
}

extension AccountTests {
    @MainActor
    func testConcurrentRegistrationCannotCreateASecondUID() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "admin", profiles: ProfileStore(directory: directory),
                                              access: .firebase)
        store.isAdmin = true
        let flow = store.adminRegistration
        let profile = PendingProfile(uid: "first", email: "first@example.invalid", displayName: "1",
                                     isAdmin: false, sessionID: store.sessionID)
        _ = try await flow.register(in: store) {
            do {
                _ = try await flow.register(in: store) {
                    XCTFail("新規登録の完了を待っている間は認証を開始しない")
                    return profile
                }
                XCTFail("重複した操作を成功にしない")
            } catch {}
            return profile
        }
    }

    @MainActor
    func testAnotherSessionOfSameUIDCannotResumeReportOrProfile() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let session = SessionController(localDirectory: directory)
        await session.start()
        let current = try XCTUnwrap(session.store)
        let old = try await DailyStore.open(uid: current.uid, profiles: ProfileStore(directory: directory))
        let pending = PendingProfile(uid: "target", email: "first@example.invalid", displayName: "1",
                                     isAdmin: true, sessionID: old.sessionID)
        old.invalidate()
        do {
            try await AdminRepository(session: session, store: current).save(pending)
            XCTFail("異なるセッションの要求を退ける")
        } catch CloudError.inactive {}
        let body = ReportDraft(description: "内容")
        var oldID: String?
        do {
            _ = try await ReportReceipts.forStore(old).submit(body) { _ in false } write: { id in
                oldID = id
                throw CloudError.timeout
            }
            XCTFail("未確定")
        } catch CloudError.timeout {}
        let newID = try await ReportReceipts.forStore(current).submit(body) { _ in
            XCTFail("前の利用者の報告を照合しない")
            return false
        } write: { _ in }
        XCTAssertNotEqual(newID, try XCTUnwrap(oldID))
    }

    @MainActor
    func testKeyChangeWaitsForServerWhenRevokeIsUncertain() async throws {
        let key = try IssuedAPIKey(readOnly: false).info
        var attempted = false
        do {
            _ = try await APIKeyChange().apply(confirmed: [key], next: nil, read: {
                if attempted { throw CloudError.timeout }
                return [key]
            }) { _, _ in
                attempted = true
                throw CloudError.timeout
            }
            XCTFail("一覧の取得失敗を0件と数えない")
        } catch AccountError.keyUnknown {}
    }
}

@MainActor
private final class RegistrationBackend: SessionBackend {
    let owner = SessionUser(uid: "admin", email: nil, isAnonymous: false)
    var currentUser: SessionUser?
    var grant: ((GrantSnapshot) -> Void)?
    private var observer: ((SessionUser?) -> Void)?

    func observe(_ changed: @escaping (SessionUser?) -> Void) -> () -> Void {
        observer = changed
        return { [weak self] in self?.observer = nil }
    }

    func restore() { currentUser = owner; observer?(owner) }
    func login(_ credentials: LoginCredentials?) async throws -> SessionUser { currentUser = owner; return owner }
    func logout() throws { currentUser = nil }
    func verifyApp() async throws {}
    func services(for store: DailyStore) throws -> SessionServices {
        SessionServices(cloud: nil, ensureProfile: {}, watchGrant: { [weak self] update in
            self?.grant = update
            return { [weak self] in self?.grant = nil }
        })
    }
}

extension AccountTests {
    @MainActor
    private func awaitAdmin(_ session: SessionController, _ backend: RegistrationBackend) async throws -> DailyStore {
        let deadline = ContinuousClock.now.advanced(by: .seconds(3))
        while session.store == nil || backend.grant == nil {
            guard ContinuousClock.now < deadline else { throw CloudError.timeout }
            try await Task.sleep(for: .milliseconds(10))
        }
        backend.grant?(.granted)
        return try XCTUnwrap(session.store)
    }

    @MainActor
    func testCachedGrantClosesEditorAndRestoresOnlyUnfinishedProfileWhenReauthorized() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let backend = RegistrationBackend()
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: directory))
        await session.start()
        backend.restore()
        let store = try await awaitAdmin(session, backend)
        let navigation = AppNavigation()
        navigation.open("account-admin")
        navigation.reconcile(AppRoutes(store: store))
        XCTAssertEqual(navigation.selection, "account-admin")
        let created = try await store.adminRegistration.register(in: store) {
            PendingProfile(uid: "new", email: "new@example.invalid", displayName: "新", isAdmin: true,
                           sessionID: store.sessionID)
        }
        do {
            try await store.adminRegistration.save(created, in: store) { _ in throw CloudError.timeout }
            XCTFail("保存結果が不明")
        } catch AccountError.pendingProfile {}
        backend.grant?(.cached)
        navigation.reconcile(AppRoutes(store: store))
        XCTAssertEqual(navigation.selection, "home")
        for status in [GrantSnapshot.cached, .failed, .absent, .pending] {
            backend.grant?(status)
            XCTAssertNil(AdminRepository(session: session, store: store).pendingProfile)
            do {
                try await store.adminRegistration.save(created, in: store) { _ in XCTFail("再送禁止") }
                XCTFail("権限が未確定または失効")
            } catch AccountError.denied {}
        }
        backend.grant?(.granted)
        navigation.open("account-admin")
        navigation.reconcile(AppRoutes(store: store))
        XCTAssertEqual(navigation.selection, "account-admin")
        let reopened = AdminRepository(session: session, store: store)
        let pending = try XCTUnwrap(reopened.pendingProfile)
        XCTAssertEqual(pending, created)
        do {
            _ = try await store.adminRegistration.register(in: store) {
                XCTFail("認証だけ作成済みの間は新規作成しない")
                return created
            }
            XCTFail("作成を拒否する")
        } catch AccountError.conflict {}
        try await store.adminRegistration.save(pending, in: store) { saved in
            XCTAssertEqual(saved.uid, "new")
            XCTAssertEqual(saved.displayName, "新")
            XCTAssertTrue(saved.isAdmin)
        }
        XCTAssertNil(reopened.pendingProfile)
    }

    @MainActor
    func testGrantLostDuringAuthRetainsUIDUntilLogoutButNotSameUserRelogin() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let backend = RegistrationBackend()
        let session = SessionController(backend: backend, profiles: ProfileStore(directory: directory))
        await session.start()
        backend.restore()
        let first = try await awaitAdmin(session, backend)
        let created = PendingProfile(uid: "new", email: "new@example.invalid", displayName: "新", isAdmin: true,
                                     sessionID: first.sessionID)
        do {
            _ = try await first.adminRegistration.register(in: first) {
                backend.grant?(.cached)
                return created
            }
            XCTFail("権限を確認するまで結果を返さない")
        } catch AccountError.denied {}
        XCTAssertNil(AdminRepository(session: session, store: first).pendingProfile)
        backend.grant?(.granted)
        XCTAssertEqual(AdminRepository(session: session, store: first).pendingProfile, created)
        XCTAssertTrue(session.logout())
        await session.login(nil)
        let next = try await awaitAdmin(session, backend)
        XCTAssertEqual(first.uid, next.uid)
        XCTAssertNotEqual(first.sessionID, next.sessionID)
        XCTAssertNil(AdminRepository(session: session, store: next).pendingProfile)
        XCTAssertNil(AdminRepository(session: session, store: first).pendingProfile)
        do {
            try await AdminRepository(session: session, store: next).save(created)
            XCTFail("前のセッションの UID で再送しない")
        } catch CloudError.inactive {}
    }
}

extension AccountTests {
    @MainActor
    func testDiscardRequiresMatchingProfileAndLateAuthCannotSurviveLogout() async throws {
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = try await DailyStore.open(uid: "admin", profiles: ProfileStore(directory: directory),
                                              access: .firebase)
        store.isAdmin = true
        let flow = store.adminRegistration
        let created = try await flow.register(in: store) {
            PendingProfile(uid: "first", email: "first@example.invalid", displayName: "1",
                           isAdmin: false, sessionID: store.sessionID)
        }
        let second = PendingProfile(uid: "next", email: "next@example.invalid", displayName: "2",
                                    isAdmin: true, sessionID: store.sessionID)
        flow.discard(second, in: store)
        XCTAssertEqual(flow.pending(in: store), created)
        flow.discard(created, in: store)
        XCTAssertNil(flow.pending(in: store))
        do {
            _ = try await flow.register(in: store) {
                store.invalidate()
                return second
            }
            XCTFail("ログアウト後に認証の応答を返さない")
        } catch CloudError.inactive {}
        XCTAssertNil(flow.pending(in: store))
    }
}

extension AccountTests {
    @MainActor
    func testInitialKeyIssuanceIsExclusiveInOneSessionAndReleasesAfterFailure() async throws {
        let changes = APIKeyChange()
        let first = try IssuedAPIKey(readOnly: true).info
        let second = try IssuedAPIKey(readOnly: false).info
        var remote: [APIKeyInfo] = []
        var launched = false
        try await changes.apply(confirmed: [], next: first, read: {
            let snapshot = remote
            if !launched {
                launched = true
                do {
                    try await changes.apply(confirmed: [], next: second, read: { remote }) { _, _ in remote.append(second) }
                    XCTFail("同じセッションから二重発行した")
                } catch AccountError.conflict {}
            }
            return snapshot
        }) { _, _ in remote.append(first) }
        XCTAssertEqual(remote, [first])
        do {
            try await changes.apply(confirmed: [], next: second, read: { remote }) { _, _ in XCTFail() }
        } catch AccountError.conflict {}
        try await changes.apply(confirmed: [first], next: nil, read: { remote }) { _, _ in remote = [] }
        XCTAssertTrue(remote.isEmpty)
    }

    @MainActor
    func testSimultaneousInitialIssuanceOnAnotherDeviceCleansOnlyUnconfirmedOwnKey() async throws {
        let own = try IssuedAPIKey(readOnly: true).info
        let other = try IssuedAPIKey(readOnly: false).info
        var remote: [APIKeyInfo] = []
        do {
            try await APIKeyChange().apply(confirmed: [], next: own, read: { remote }) { previous, next in
                if let next {
                    XCTAssertTrue(previous.isEmpty)
                    remote = [other, next]
                } else {
                    XCTAssertEqual(previous, [own])
                    remote.removeAll { previous.contains($0) }
                }
            }
            XCTFail("競合後にキーを表示した")
        } catch AccountError.keyUnknown {}
        XCTAssertEqual(remote, [other])
    }
}
