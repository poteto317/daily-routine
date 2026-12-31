import SwiftUI

struct SettingsView: View {
    @Environment(DailyStore.self) private var store
    @Environment(SessionController.self) private var session
    @Environment(AppNavigation.self) private var navigation
    @State private var presented: Panel?
    @State private var saving = false
    @State private var problem: String?

    private struct Panel: Identifiable {
        enum Page { case times, order, visibility, backup, privacy }
        let id = UUID()
        let page: Page
        let settings: J
        let entries: [MenuEntry]
        let admin: Bool
    }

    var body: some View {
        Form {
            DailyHeading(title: "設定", systemImage: "gearshape.fill",
                         subtitle: store.isLocalOnly ? "端末版" : store.email ?? (store.isAnonymous ? "匿名アカウント" : nil))
                .privacySensitive()
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            if store.isLocalOnly { LocalStorageNotice() }
            Section {
                panel(.backup, "バックアップ", "externaldrive.fill")
            } footer: {
                Text("JSON で書き出し・取り込み。Web 版や Android 版と記録を移せます。")
            }
            appearance
            Section("よく使う設定") {
                panel(.times, "時間の設定", "clock")
                route("notifications", "通知設定", "bell.badge")
                panel(.visibility, "機能の表示", "eye")
                panel(.order, "メニューの並び順", "list.number")
            }
            Section("記録と地域") {
                if store.data["settings"]["visibleFeatures"]["workoutTracker"] != false {
                    route("exercises", "運動の種目", "figure.run")
                }
                if store.weatherEnabled { route("location", "天気の地域", "map") }
                route("train", "電車の遅延設定", "tram")
            }
            SyncControlsSection()
            Section("データとアカウント") {
                if store.isLocalOnly {
                    Text("端末版では、写真の AI 判定、報告、API キー、管理機能、FCM 配信は利用できません。手入力と端末の通知は利用できます。")
                        .font(.callout).foregroundStyle(DailyTheme.caption)
                } else {
                    if store.data["settings"]["visibleFeatures"]["syncManagement"] != false {
                        route("sync-management", "同期履歴管理", "clock.arrow.circlepath")
                    }
                    route("api-key", "API キー管理", "key")
                    SessionFeedback()
                }
                panel(.privacy, "利用規約・プライバシー", "hand.raised")
                if session.canLogout { LogoutButton() }
            }
            VersionSection()
        }
        .accessibilityIdentifier("settings.form")
        .scrollContentBackground(.hidden)
        .background(DailyTheme.background)
        .frame(maxWidth: 860)
        .disabled(saving || !store.isCurrent)
        .overlay { if saving { ProgressView("保存中…").padding().background(.regularMaterial, in: .rect(cornerRadius: 14)) } }
        .alert("設定を保存できませんでした", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("閉じる") { problem = nil }
        } message: { Text(problem ?? "") }
        .sheet(item: $presented) { panel in
            switch panel.page {
            case .times: TimeSettingsEditor(original: panel.settings)
            case .visibility:
                VisibilityEditor(original: panel.settings["visibleFeatures"], entries: panel.entries, admin: panel.admin)
            case .order: MenuOrderEditor(entries: panel.entries, admin: panel.admin)
            case .backup, .privacy:
                NavigationStack {
                    Group {
                        if panel.page == .backup { BackupView() }
                        else { PrivacyView() }
                    }
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("閉じる") { presented = nil } } }
                }
            }
        }
        .onChange(of: store.isAdmin) {
            if presented?.page == .order || presented?.page == .visibility { presented = nil }
        }
    }

    private var appearance: some View {
        Section("表示と操作") {
            Picker("テーマ", selection: preference("theme", default: "light")) {
                Text("ライト").tag("light")
                Text("ダーク").tag("dark")
                Text("端末に合わせる").tag("auto")
            }
            .accessibilityIdentifier("settings.theme")
            Picker("予定を左にスワイプ", selection: preference("swipeAction", default: "delete")) {
                Text("編集").tag("edit")
                Text("削除").tag("delete")
            }
            .accessibilityIdentifier("settings.swipe")
        }
    }

    private func preference(_ key: String, default fallback: String) -> Binding<String> {
        let original = store.data["settings"][key]
        return Binding(get: { original.string ?? fallback }, set: { next in
            guard !saving, original.string != next else { return }
            saving = true
            Task {
                defer { saving = false }
                do {
                    try await store.edit { data in
                        guard data["settings"][key] == original else { throw JSONFileError.changed }
                        data["settings"][key] = .string(next)
                    }
                } catch { problem = error.localizedDescription }
            }
        })
    }

    private func panel(_ page: Panel.Page, _ title: String, _ icon: String) -> some View {
        button(title, icon) {
            presented = Panel(page: page, settings: store.data["settings"],
                              entries: menuEntries(for: store, includeHidden: page == .visibility), admin: store.isAdmin)
        }
    }

    private func route(_ id: String, _ title: String, _ icon: String) -> some View {
        button(title, icon) { navigation.open(id) }
            .accessibilityIdentifier("settings." + id)
    }

    private func button(_ title: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                Label(title, systemImage: icon)
                Spacer()
                Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(.secondary).accessibilityHidden(true)
            }
            .frame(minHeight: 44).contentShape(Rectangle())
        }
    }
}

private struct VersionSection: View {
    @Environment(DailyStore.self) private var store
    @State private var result: VersionCheck?
    @State private var checking = false
    private let name = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "—"
    private let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "—"

    var body: some View {
        Section("現在のバージョン") {
            Text("iOS \(name)（ビルド \(build)）").monospacedDigit()
            if checking { ProgressView("更新を確認中…") }
            else if let result { Text(result.message).font(.callout) }
            Button("更新を確認", systemImage: "arrow.clockwise") { checking = true }
                .disabled(checking)
                .frame(minHeight: 44)
                .task(id: checking) {
                    guard checking, store.isCurrent else { return }
                    let response = await VersionCheck.check(installed: Int(build) ?? 0)
                    guard !Task.isCancelled, store.isCurrent else { return }
                    result = response
                    checking = false
                }
                .onDisappear { checking = false }
        }
    }
}
