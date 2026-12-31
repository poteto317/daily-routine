import SwiftUI

struct AppShell: View {
    @Environment(SessionController.self) private var session
    @Environment(AppNavigation.self) private var navigation
    @Environment(\.horizontalSizeClass) private var width
    @Environment(\.weatherService) private var weather
    @Environment(SyncController.self) private var sync
    @State private var windowID = UUID()
    @State private var showingMenu = false
    @State private var pendingSelection: String?
    let store: DailyStore

    var body: some View {
        RoutedPages { routes in
            shell(routes)
        }
    }

    private func shell(_ routes: AppRoutes) -> some View {
        HStack(spacing: 0) {
            if width == .regular {
                AppMenu(entries: routes.menu) { choose($0, in: routes) }
                    .frame(width: 264)
                Divider()
            }
            NavigationStack(path: Binding(get: { navigation.path }, set: { navigation.back(to: $0) })) {
                screen("home", routes: routes)
                    .navigationDestination(for: String.self) { id in
                        screen(id, routes: routes)
                    }
            }
        }
        .sheet(isPresented: $showingMenu, onDismiss: {
            if let id = pendingSelection { choose(id, in: routes) }
            pendingSelection = nil
        }) {
            NavigationStack {
                AppMenu(entries: routes.menu) { id in
                    pendingSelection = id
                    showingMenu = false
                }
                .navigationTitle("メニュー")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("閉じる") { showingMenu = false }.keyboardShortcut(.cancelAction)
                    }
                }
            }
        }
        .onChange(of: width) { if width == .regular { showingMenu = false } }
        .syncConfirmation()
        .environment(\.syncWindow, windowID)
        .task(id: store.sessionID) {
            await sync.attach(windowID, session: session)
            guard !Task.isCancelled, store.canUseCloud else { return }
            await WeatherPreload.run(store: store, service: weather)
        }
        .onDisappear { sync.detach(windowID) }
    }

    private func choose(_ id: String, in routes: AppRoutes) {
        guard store.isCurrent, routes.contains(id) else { return }
        navigation.select(id)
    }

    private func screen(_ id: String, routes: AppRoutes) -> some View {
        Group {
            if store.isCurrent && navigation.shows(id, in: routes) {
                if let page = AppPage(rawValue: id) { page.content }
                else if let list = AppPage.listID(id) { TodoView(listID: list) }
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if width != .regular {
                ToolbarItem(placement: .topBarLeading) {
                    Button("メニュー", systemImage: "line.3.horizontal") { showingMenu = true }
                        .keyboardShortcut("m", modifiers: [.command, .shift])
                        .accessibilityIdentifier("shell.menu")
                }
            }
            if sync.enabled {
                ToolbarItem(placement: .topBarTrailing) { SyncButton() }
            }
        }
    }
}

/// 表示中の各ウィンドウで権限・機能・Todo の変更を監視し、戻る履歴にも反映する。
struct RoutedPages<Content: View>: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @ViewBuilder let content: (AppRoutes) -> Content

    var body: some View {
        let routes = AppRoutes(store: store)
        content(routes)
            .onChange(of: routes, initial: true) { navigation.reconcile(routes) }
            .onChange(of: navigation.path) { navigation.reconcile(routes) }
            .onChange(of: navigation.protectingDraft) { navigation.reconcile(routes) }
            .onChange(of: store.isCurrent) { if !store.isCurrent { navigation.open("home") } }
    }
}
