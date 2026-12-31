import SwiftUI
import UserNotifications

/// iPad の複数ウィンドウも、端末につき一つの通知センターと処理順を共有する。
@MainActor
private enum NotificationRuntime {
    static let remote = NotificationRemote()
    static let coordinator: NotificationCoordinator = {
        #if DEBUG && targetEnvironment(simulator) && !LOCAL_ONLY
        if UITestScenarios.recovery { return NotificationCoordinator(device: SimulatedNotificationDevice()) }
        #endif
        let client = NotificationConfiguration.enabled ? remote : nil
        let cleanupFile = NotificationConfiguration.useDevice
            ? URL.applicationSupportDirectory.appending(path: "notification-cleanup.json") : nil
        let coordinator = NotificationCoordinator(device: SystemNotificationDevice(), remote: client, cleanupFile: cleanupFile)
        client?.tokenChanged = { [weak coordinator] in
            Task { await coordinator?.refresh(forceServer: true) }
        }
        return coordinator
    }()
}

@MainActor
final class NotificationAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil)
        -> Bool {
        if NotificationConfiguration.useDevice { UNUserNotificationCenter.current().delegate = self }
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        if NotificationConfiguration.enabled { NotificationRuntime.remote.registered(token) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        if NotificationConfiguration.enabled { NotificationRuntime.remote.registered(nil) }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                             withCompletionHandler completion: @escaping (UNNotificationPresentationOptions) -> Void) {
        let entry = DeliveredNotice(notification)
        Task { @MainActor in
            let coordinator = NotificationRuntime.coordinator
            let options = coordinator.presentation(id: entry.id, remote: entry.remote)
            completion(options)
            if !options.isEmpty {
                await coordinator.received(entry)
                await coordinator.refresh()
            }
        }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                             withCompletionHandler completion: @escaping () -> Void) {
        let entry = DeliveredNotice(response.notification)
        Task { @MainActor in
            await NotificationRuntime.coordinator.received(entry)
            completion()
        }
    }
}

extension View {
    @MainActor
    func notificationLifecycle(_ coordinator: NotificationCoordinator? = nil) -> some View {
        modifier(NotificationLifecycle(coordinator: coordinator ?? NotificationRuntime.coordinator))
    }
}

private struct NotificationLifecycle: ViewModifier {
    @Environment(SessionController.self) private var session
    @Environment(\.scenePhase) private var phase
    let coordinator: NotificationCoordinator

    func body(content: Content) -> some View {
        content
            .environment(coordinator)
            .safeAreaInset(edge: .top) {
                // ログアウト後の警告は、認証済み画面を離れていても見える位置に置く。
                if let message = coordinator.cleanupProblem {
                    VStack(alignment: .leading, spacing: 8) {
                        Label(message, systemImage: "exclamationmark.triangle.fill")
                            .foregroundStyle(DailyTheme.warm)
                        Button("通知の削除を再試行") { Task { await coordinator.refresh() } }
                            .buttonStyle(.bordered)
                            .controlSize(.large)
                            .disabled(coordinator.refreshing)
                    }
                    .padding()
                    .frame(maxWidth: .infinity)
                    .background(DailyTheme.surface)
                }
            }
            .onChange(of: session.store.map(NotificationInput.init), initial: true) { _, _ in update() }
            .onChange(of: session.phase) { _, _ in update() }
            .onChange(of: phase) { _, value in if value == .active { update() } }
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.significantTimeChangeNotification)) { _ in
                update()
            }
    }

    private func update() {
        Task { @MainActor in
            if NotificationConfiguration.enabled { NotificationRuntime.remote.session = session }
            switch session.phase {
            case .ready:
                if let store = session.store, store.isCurrent { await coordinator.bind(store) }
            case .signedOut, .failed:
                await coordinator.bind(nil)
            case .opening, .restoring:
                break
            }
        }
    }
}
