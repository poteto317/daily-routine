import SwiftUI

@main
struct DailyRoutineApp: App {
    private let mode: AppLaunch
    private let session: SessionController?

    init() {
        mode = AppLaunch.current
        session = mode == .testHost ? nil : FirebaseBootstrap.makeSession(mode: mode)
    }

    var body: some Scene {
        WindowGroup {
            if mode == .testHost {
                // 単体テストのホストでは認証・通知・利用者ファイルに触れない。
                Color.clear
            } else {
                Group {
                    if let session {
                        ApplicationRoot()
                            .environment(session)
                            .task { await session.start() }
                    } else {
                        LoginUnavailableView()
                    }
                }
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.calendar, JST.calendar)
                .environment(\.timeZone, JST.calendar.timeZone)
            }
        }
    }
}

struct ApplicationRoot: View {
    @Environment(SessionController.self) private var session

    var body: some View {
        switch session.phase {
        case .restoring:
            ProgressView("ログイン状態を確認中…")
        case .opening:
            ProgressView("端末の記録を確認中…")
        case .signedOut:
            LoginView()
        case .failed:
            ContentUnavailableView {
                Label("記録を開けません", systemImage: "exclamationmark.triangle")
            } description: {
                Text(session.problem ?? "時間をおいて再度お試しください。")
            } actions: {
                Button("再試行") { Task { await session.retry() } }
                    .buttonStyle(.borderedProminent)
                if session.canLogout { LogoutButton() }
            }
        case .ready:
            if let store = session.store, store.isCurrent {
                AuthenticatedContent()
                    .environment(store)
                    .environment(session.navigation)
                    .id(store.sessionID)
            }
        }
    }
}

/// 認証済みの画面は利用者の交代ごとに作り直す。
private struct AuthenticatedContent: View {
    @Environment(DailyStore.self) private var store
    @Environment(SessionController.self) private var session

    var body: some View {
        NavigationStack {
            List {
                if store.isLocalOnly {
                    LocalStorageNotice()
                } else {
                    Section {
                        if store.canUseCloud {
                            Label(store.isAnonymous ? "匿名でログイン中" : "ログイン中", systemImage: "person.crop.circle")
                        } else {
                            Label("検証用セッション（クラウド未接続）", systemImage: "icloud.slash")
                        }
                        SessionFeedback()
                        if session.canLogout { LogoutButton() }
                    }
                }
            }
            .navigationTitle("デイリールーティン")
        }
    }
}
