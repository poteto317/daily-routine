import UIKit
#if !LOCAL_ONLY
import FirebaseMessaging
#endif

/// APNs の登録は配信を選んだセッションにだけ結び付ける。FCM の自動初期化は有効にしない。
@MainActor
final class NotificationRemote: NSObject, RoutineSubscription {
    weak var session: SessionController?
    var tokenChanged: (() -> Void)?

    #if LOCAL_ONLY
    func submit(_ rules: [NotificationSchedule.Rule], store: DailyStore) async throws -> Bool {
        throw CloudError.unavailable
    }
    func disconnect() {}
    func registered(_ token: Data?) {}
    #else
    private var client: Messaging?
    private var activeSession: UUID?
    private var operation: Task<Bool, Error>?
    private var retirement: Task<Void, Never>?
    private var apnsToken: Data?
    private var registration: CheckedContinuation<Data, Error>?
    private var registrationID: UUID?
    private var lastToken: String?

    func submit(_ rules: [NotificationSchedule.Rule], store: DailyStore) async throws -> Bool {
        guard NotificationConfiguration.enabled, store.canUseCloud, !store.isAnonymous,
              let session, operation == nil else { throw CloudError.unavailable }
        let cloud = try session.requireCloud(for: store)
        let id = store.sessionID
        activeSession = id
        let task = Task {
            try await cloud.gate.run {
                let credentials = try await cloud.notificationCredentials()
                @MainActor func verify() throws {
                    try Task.checkCancellation()
                    try cloud.check()
                    try credentials.validate()
                    guard self.activeSession == id, session.store === store else { throw CloudError.inactive }
                }
                try verify()
                await self.retirement?.value
                try verify()
                let deviceToken = try await self.register()
                try verify()
                // Messaging は既定アプリ専用。認証元との一致を notificationCredentials が検証済み。
                let messaging = Messaging.messaging()
                guard !messaging.isInstallationIdEnabled, !messaging.isAutoInitEnabled else {
                    throw CloudError.unavailable
                }
                self.client = messaging
                messaging.delegate = self
                messaging.apnsToken = deviceToken
                let service: NotificationTokenService = messaging
                let token = try await service.token()
                try verify()
                self.lastToken = token
                return try await Subscription.submit(token: token, verify: verify) {
                    try await service.renew(replacing: token, verify: verify)
                } post: { value in
                    self.lastToken = value
                    return try await Subscription.post(token: value, rules: rules, credentials: credentials, verify: verify)
                }
            }
        }
        operation = task
        defer { if activeSession == id { operation = nil } }
        return try await withTaskCancellationHandler {
            try await task.value
        } onCancel: { task.cancel() }
    }

    private func register() async throws -> Data {
        if let apnsToken { return apnsToken }
        let id = UUID()
        return try await withTaskCancellationHandler {
            try Task.checkCancellation()
            return try await withCheckedThrowingContinuation { continuation in
                registrationID = id
                registration = continuation
                UIApplication.shared.registerForRemoteNotifications()
            }
        } onCancel: {
            Task { @MainActor in
                if self.registrationID == id { self.registered(nil) }
            }
        }
    }

    func registered(_ token: Data?) {
        guard NotificationConfiguration.enabled, activeSession != nil else { return }
        let pending = registration
        registration = nil
        registrationID = nil
        if let token, !token.isEmpty {
            let changed = apnsToken != nil && apnsToken != token
            apnsToken = token
            pending?.resume(returning: token)
            if changed, pending == nil { tokenChanged?() }
        } else {
            pending?.resume(throwing: CloudError.unavailable)
        }
    }

    func disconnect() {
        guard NotificationConfiguration.enabled, activeSession != nil else { return }
        registered(nil)
        operation?.cancel()
        operation = nil
        activeSession = nil
        apnsToken = nil
        lastToken = nil
        UIApplication.shared.unregisterForRemoteNotifications()
        if let client {
            client.delegate = nil
            let service: NotificationTokenService = client
            // 次の登録と削除を並走させない。通信失敗時も端末側では登録を解除済み。
            retirement = Task { try? await service.deleteToken() }
        }
        client = nil
    }
    #endif
}

#if !LOCAL_ONLY
/// syncRoutines が受け付けるのは FCM 登録トークン。Installation ID への移行にはサーバー側の変更が必要。
protocol NotificationTokenService {
    func token() async throws -> String
    func deleteToken() async throws
}
extension NotificationTokenService {
    @MainActor
    func renew(replacing token: String, verify: @MainActor () throws -> Void) async throws -> String {
        try verify()
        let latest = try await self.token()
        try verify()
        if latest != token { return latest }
        try await deleteToken()
        try verify()
        let replacement = try await self.token()
        try verify()
        return replacement
    }
}

extension Messaging: NotificationTokenService {}

extension NotificationRemote: MessagingDelegate {
    nonisolated func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        Task { @MainActor in
            guard let fcmToken, !fcmToken.isEmpty, self.client === messaging, self.lastToken != nil,
                  self.lastToken != fcmToken, self.activeSession == self.session?.store?.sessionID else { return }
            self.lastToken = fcmToken
            self.tokenChanged?()
        }
    }
}
#endif
