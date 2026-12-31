import Foundation
import Observation

@MainActor @Observable
final class SessionController {
    enum Phase { case restoring, signedOut, opening, ready, failed }
    enum Verification { case idle, checking, verified, failed }

    private(set) var phase = Phase.restoring
    private(set) var store: DailyStore?
    private(set) var syncController: SyncController?
    private(set) var busy = false
    private(set) var problem: String?
    private(set) var verification = Verification.idle
    private(set) var profileProblem: String?
    private(set) var savingProfile = false
    private(set) var grant = GrantSnapshot.pending

    var cloud: CloudAccess? { services?.cloud }
    var isAnonymous: Bool { user?.isAnonymous == true }
    var canLogout: Bool { backend != nil && user != nil }
    var finishingLogin: Bool { awaitingSDK && !signingIn }
    var loginBlocked: Bool { busy || awaitingSDK || mustFinishLogout }
    private let backend: SessionBackend?
    private let profiles: ProfileStore
    private let request: CloudRequest
    private let access: DailyStore.Access
    private var user: SessionUser?
    private var services: SessionServices?
    private var generation = UUID()
    private var observerID = UUID()
    private var grantID = UUID()
    private var mustFinishLogout = false
    private var signingIn = false
    private var awaitingSDK = false
    private var started = false
    @ObservationIgnored private var removeObserver: (() -> Void)?
    @ObservationIgnored private var removeGrant: (() -> Void)?
    @ObservationIgnored private var opening: Task<Void, Never>?
    @ObservationIgnored private var saving: Task<Void, Never>?
    @ObservationIgnored private var restoreDeadline: Task<Void, Never>?

    #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
    private var resetDirectory: URL?
    private var testAdmin = false
    #endif

    init(backend: SessionBackend, profiles: ProfileStore, request: CloudRequest = CloudRequest()) {
        self.backend = backend
        self.profiles = profiles
        self.request = request
        self.access = .firebase
    }

    init(localDirectory: URL) {
        backend = nil
        profiles = ProfileStore(directory: localDirectory.appending(path: "LocalProfiles", directoryHint: .isDirectory))
        request = CloudRequest()
        access = .localOnly
        user = SessionUser(uid: "local-owner", email: nil, isAnonymous: false)
    }

    #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
    init(uiTestDirectory: URL, reset: Bool, admin: Bool, anonymous: Bool) {
        let directory = uiTestDirectory.appending(path: "UITestProfiles", directoryHint: .isDirectory)
        backend = nil
        profiles = ProfileStore(directory: directory)
        request = CloudRequest()
        access = .uiTest
        resetDirectory = reset ? directory : nil
        testAdmin = admin && !anonymous
        user = SessionUser(uid: anonymous ? "ui-guest" : "ui-owner", email: nil, isAnonymous: anonymous)
    }
    #endif

    deinit {
        removeObserver?()
        removeGrant?()
        opening?.cancel()
        saving?.cancel()
        restoreDeadline?.cancel()
    }

    /// 起動時だけ SDK の確定通知で利用者を復元する。それ以後のログインは要求の成功も必須。
    func start() async {
        guard !started else { return }
        started = true
        if let backend {
            restoreDeadline = Task { [weak self, request] in
                do { try await Task.sleep(for: request.timeout) } catch { return }
                guard let self, self.phase == .restoring else { return }
                self.phase = .failed
                self.problem = "ログイン状態を確認できません。再度お試しください。"
            }
            observe(backend)
            return
        }
        #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
        if let resetDirectory {
            do { try FileManager.default.removeItem(at: resetDirectory) }
            catch CocoaError.fileNoSuchFile {}
            catch {
                problem = "検証用データを初期化できませんでした。"
                phase = .failed
                return
            }
            self.resetDirectory = nil
        }
        #endif
        if let user { await open(user, generation: generation) }
    }

    func retry() async {
        guard phase == .failed else { return }
        problem = nil
        if mustFinishLogout { rejectUnexpectedLogin(); return }
        discard()
        removeObserver?()
        removeObserver = nil
        started = false
        phase = .restoring
        await start()
    }

    func login(_ credentials: LoginCredentials?) async {
        guard let backend, phase == .signedOut, !loginBlocked else { return }
        busy = true
        signingIn = true
        problem = nil
        verification = .idle
        let attempt = generation
        defer { busy = false; signingIn = false }
        do {
            let loggedIn = try await request.run {
                // SDK は中止しても完了前に共通の currentUser と永続状態を書き換える。
                // 呼び出し側の期限と分け、旧処理の終了・ログアウトまで次の認証を開始しない。
                self.awaitingSDK = true
                defer {
                    if !self.signingIn { self.endInterruptedLogin(backend) }
                    self.awaitingSDK = false
                }
                return try await backend.login(credentials)
            }
            guard generation == attempt, backend.currentUser == loggedIn else { throw CloudError.inactive }
            signingIn = false
            accept(loggedIn)
            // ログイン前の通知を新しいセッションに適用しない。
            observe(backend)
        } catch {
            guard generation == attempt else { return }
            problem = LoginFailure.message(error)
            if !awaitingSDK { endInterruptedLogin(backend) }
        }
    }

    private func endInterruptedLogin(_ backend: SessionBackend) {
        if backend.currentUser != nil { rejectUnexpectedLogin() }
        else { observe(backend) }
    }

    @discardableResult
    func logout() -> Bool {
        guard let backend, canLogout else { return false }
        do {
            try backend.logout()
            guard backend.currentUser == nil else { throw LoginFailure.failed }
            if user != nil { accept(nil) }
            return true
        } catch {
            problem = "ログアウトできませんでした。もう一度お試しください。"
            return false
        }
    }

    func verifyApp() async {
        guard let backend, phase == .signedOut, !loginBlocked else { return }
        busy = true
        defer { busy = false }
        verification = .checking
        do {
            try await request.run { try await backend.verifyApp() }
            verification = .verified
        } catch { verification = .failed }
    }

    func requireCloud(for owner: DailyStore) throws -> CloudAccess {
        guard owner.canUseCloud, store === owner, let cloud else { throw CloudError.unavailable }
        try cloud.check()
        return cloud
    }

    private func observe(_ backend: SessionBackend) {
        observerID = UUID()
        removeObserver?()
        removeObserver = backend.observe { [weak self, observerID] current in
            guard let self, self.observerID == observerID else { return }
            self.authChanged(current)
        }
    }

    private func authChanged(_ current: SessionUser?) {
        guard let backend, !signingIn, !awaitingSDK, !mustFinishLogout else { return }
        if phase == .restoring {
            guard backend.currentUser == current else { return }
            restoreDeadline?.cancel()
            accept(current)
        } else if phase == .failed && user == nil {
            // 復元の時間切れ後に届いた通知は採用せず、再試行時に改めて照合する。
            return
        } else if current != user || backend.currentUser != user {
            // SDK が元の UID に戻っていても、途中のログアウトで前の世代は無効になる。
            if backend.currentUser == nil { accept(nil) }
            else { rejectUnexpectedLogin() }
        }
    }

    private func rejectUnexpectedLogin() {
        discard()
        user = nil
        mustFinishLogout = true
        do {
            try backend?.logout()
            guard backend?.currentUser == nil else { throw LoginFailure.failed }
            mustFinishLogout = false
            phase = .signedOut
            // 強制ログアウト前にキューへ入った通知を次の利用者に適用しない。
            if let backend { observe(backend) }
        } catch {
            phase = .failed
            problem = "前の認証を終了できませんでした。「再試行」でログアウトしてから、もう一度ログインしてください。"
        }
    }

    private func accept(_ accepted: SessionUser?) {
        discard()
        user = accepted
        problem = nil
        verification = .idle
        guard let accepted else { phase = .signedOut; return }
        phase = .opening
        opening = Task { [weak self, generation] in await self?.open(accepted, generation: generation) }
    }

    private func discard() {
        generation = UUID()
        syncController?.stop()
        syncController = nil
        cloud?.invalidate()
        store?.invalidate()
        store = nil
        services = nil
        removeGrant?()
        removeGrant = nil
        opening?.cancel()
        saving?.cancel()
        grant = .pending
        profileProblem = nil
        savingProfile = false
    }

    private func open(_ user: SessionUser, generation: UUID) async {
        phase = .opening
        do {
            let opened = try await DailyStore.open(uid: user.uid, email: user.email,
                                                   isAnonymous: user.isAnonymous, profiles: profiles, access: access)
            #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
            if access == .uiTest, UITestScenarios.midnight { try await UITestScenarios.prepareMidnight(opened) }
            #endif
            guard self.generation == generation, backend == nil || backend?.currentUser == user else {
                opened.invalidate()
                return
            }
            let resources = try backend?.services(for: opened)
            var gateway = resources?.syncGateway
            #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
            if access == .uiTest, UITestScenarios.recovery { gateway = SimulatedSyncGateway() }
            #endif
            syncController = SyncController(store: opened, gateway: gateway)
            store = opened
            services = resources
            phase = .ready
            if resources != nil {
                refreshGrant()
                retryProfile()
            }
            #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
            if access == .uiTest { opened.isAdmin = testAdmin }
            #endif
        } catch {
            guard self.generation == generation else { return }
            problem = (error as? ProfileError)?.localizedDescription ?? "利用者の記録を開けませんでした。"
            phase = .failed
        }
    }

    func refreshGrant() {
        guard let store, let services else { return }
        grantID = UUID()
        removeGrant?()
        apply(.pending, to: store)
        do {
            removeGrant = try services.watchGrant { [weak self, weak store, grantID] status in
                guard let self, let store, self.grantID == grantID,
                      self.store === store, store.isCurrent else { return }
                self.apply(status, to: store)
            }
        } catch { apply(.failed, to: store) }
    }

    private func apply(_ status: GrantSnapshot, to store: DailyStore) {
        grant = status
        store.isAdmin = status.allowsAdmin
    }

    func retryProfile() {
        guard let store, let services, !savingProfile else { return }
        savingProfile = true
        profileProblem = nil
        saving = Task { [weak self, weak store] in
            do {
                try await services.ensureProfile()
            } catch {
                guard let self, let store, self.store === store, store.isCurrent else { return }
                self.profileProblem = "プロフィールを確認できませんでした。端末の記録は引き続き使えます。"
            }
            guard let self, let store, self.store === store else { return }
            self.savingProfile = false
        }
    }
}
