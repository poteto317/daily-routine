import SwiftUI

struct NotificationView: View {
    @Environment(DailyStore.self) private var store
    @Environment(NotificationCoordinator.self) private var coordinator
    @Environment(\.horizontalSizeClass) private var width
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.openURL) private var openURL
    @State private var problem: String?
    @State private var change: DeliveryChange?

    private struct DeliveryChange {
        let enable: Bool
        let input: NotificationInput
    }

    var body: some View {
        if coordinator.current(store) {
            settings
        } else {
            ProgressView("通知設定を確認中…")
        }
    }

    private var settings: some View {
        DailyPage("通知設定", systemImage: "bell.badge.fill", subtitle: "予定とポモドーロの終了をお知らせします。") {
            if width == .regular && typeSize <= .xLarge {
                HStack(alignment: .top, spacing: 16) { access; preferences }
            } else {
                access
                preferences
            }
            if coordinator.canUseServer || coordinator.route != .local { delivery }
            history
        }
        .tint(DailyTheme.blue)
        .disabled(!store.isCurrent)
        .task { await coordinator.refresh() }
        .alert("設定を変更できません", isPresented: Binding(get: { problem != nil }, set: {
            if !$0 { problem = nil }
        })) {
            Button("閉じる", role: .cancel) {}
        } message: { Text(problem ?? "") }
        .confirmationDialog(change?.enable == true ? "サーバー配信に切り替えますか？" : "端末予約に戻しますか？",
                            isPresented: Binding(get: { change != nil }, set: { if !$0 { change = nil } }),
                            titleVisibility: .visible, presenting: change) { action in
            Button(action.enable ? "サーバーで配信する" : "サーバー配信を停止する") {
                Task { await coordinator.changeDelivery(action.enable, store: store, expected: action.input) }
            }
            Button("キャンセル", role: .cancel) {}
        } message: { action in
            if action.enable {
                Text("予定の識別子・曜日・開始時刻・通知までの分数と端末の通知用トークンを Firebase に送ります。予定名やメモは送らず、通知には「登録した予定」と表示します。以降の予定変更も反映します。")
            } else {
                Text("端末の通知用トークンと空の予定一覧を Firebase に送ります。停止を確認したら、端末での予約を再開します。")
            }
        }
    }

    private var access: some View {
        DailySection(permissionTitle, systemImage: coordinator.permission.allowed ? "checkmark.circle.fill" : "bell.slash",
                     tint: coordinator.permission.allowed ? DailyTheme.teal : DailyTheme.warm) {
            if let next = coordinator.next {
                VStack(alignment: .leading, spacing: 5) {
                    Text("次の端末通知（日本時間）").font(.caption).foregroundStyle(DailyTheme.caption)
                    Text(Self.display(next)).font(.title3.bold()).foregroundStyle(DailyTheme.blue)
                    Text("直近から\(coordinator.reserved)件を予約中").font(.subheadline)
                }
                .accessibilityElement(children: .combine)
            } else if coordinator.permission.allowed {
                Text("現在、端末に予約された通知はありません。").foregroundStyle(DailyTheme.caption)
            }
            if let hint { Text(hint).font(.subheadline).foregroundStyle(DailyTheme.caption) }
            if coordinator.busy || coordinator.refreshing {
                ProgressView("通知設定を反映中…").font(.subheadline)
            }
            if let result = coordinator.testResult, coordinator.permission.allowed {
                Label(result, systemImage: "checkmark.circle").foregroundStyle(DailyTheme.teal).font(.subheadline)
                    .accessibilityIdentifier("notifications.result")
            }
            if let issue = coordinator.issue {
                Label(issue, systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(DailyTheme.warm).font(.subheadline)
                    .accessibilityIdentifier("notifications.issue")
            }
            RecordActions {
                if coordinator.permission == .undetermined {
                    Button("通知を許可") { Task { await coordinator.authorize(store) } }.dailyProminent()
                }
                if coordinator.permission != .unavailable {
                    Button("通知テスト") { Task { await coordinator.test(store) } }
                        .buttonStyle(.bordered)
                        .disabled(!coordinator.permission.allowed && coordinator.permission != .undetermined)
                        .accessibilityIdentifier("notifications.test")
                }
            }
            .disabled(coordinator.busy || coordinator.refreshing)
            if coordinator.permission != .unavailable {
                Button { openSettings() } label: {
                    Label("端末の通知設定", systemImage: "gearshape").frame(minHeight: 44)
                }
                .disabled(coordinator.busy)
            }
            Button { Task { await coordinator.refresh(forceServer: true) } } label: {
                Label("予約を更新", systemImage: "arrow.clockwise").frame(minHeight: 44)
            }
            .disabled(coordinator.busy || coordinator.refreshing)
        }
    }

    private var permissionTitle: String {
        switch coordinator.permission {
        case .checking: "通知を確認中"
        case .undetermined: "通知の許可"
        case .denied: "通知はオフです"
        case .allowed: "通知を許可済み"
        case .quiet: "一部の通知を許可済み"
        case .unavailable: "通知を利用できません"
        }
    }

    private var hint: String? {
        switch coordinator.permission {
        case .checking, .allowed: nil
        case .undetermined: "許可するとアプリを閉じても通知を受け取れます。通知テストでも許可を求めます。"
        case .denied: "「端末の通知設定」で通知を許可してから戻ってください。"
        case .quiet: "音やバナーがオフの場合があります。端末の通知設定を確認してください。"
        case .unavailable: "検証用のセッションでは、端末への通知は送信しません。"
        }
    }

    private func openSettings() {
        guard NotificationConfiguration.useDevice,
              let url = URL(string: UIApplication.openNotificationSettingsURLString) else { return }
        openURL(url) { opened in
            if !opened { problem = "「設定」アプリの通知からデイリールーティンを選んでください。" }
        }
    }

    private var preferences: some View {
        DailySection("この端末で受け取る通知", systemImage: "slider.horizontal.3") {
            setting("ルーティンの通知", .routine).disabled(coordinator.route != .local)
            if let count = coordinator.activeRules {
                Text("予定 \(store.data["routines"].items.count)件 ・ 曜日別の通知設定 \(count)件")
                    .font(.subheadline.weight(.medium)).foregroundStyle(DailyTheme.teal)
            }
            Text("開始から指定した分数が経つと通知します。0分・未設定の予定は対象外です。")
                .font(.subheadline).foregroundStyle(DailyTheme.caption)
            Divider()
            setting("ポモドーロの通知", .timer)
            setting("終了音", .sound)
            if store.isLocalOnly {
                Label("端末版では、サーバー配信（FCM）は利用できません。", systemImage: "iphone")
                    .font(.footnote).foregroundStyle(DailyTheme.caption)
            }
        }
    }

    private func setting(_ title: String, _ key: NotificationSetting) -> some View {
        Toggle(title, isOn: Binding(
            get: { key.enabled(in: store.local) },
            set: { enabled in
                Task {
                    do { try await coordinator.set(key, enabled: enabled, store: store) }
                    catch { problem = (error as? ProfileError)?.localizedDescription ?? NotificationIssue.storage.localizedDescription }
                }
            }
        ))
        .frame(minHeight: 44)
        .disabled(coordinator.busy)
    }

    private var delivery: some View {
        DailySection("ルーティンの配信方法", systemImage: "antenna.radiowaves.left.and.right") {
            if coordinator.route.uncertain {
                Text("切替結果を確認できるまで、二重通知を防ぐため端末予約を保留します。").foregroundStyle(DailyTheme.warm)
            } else {
                Text(coordinator.route == .server ? "サーバーから配信しています。" : "この端末で予約しています。")
            }
            if coordinator.canUseServer {
                RecordActions {
                    if coordinator.route != .server {
                        Button("サーバーで配信") { change = DeliveryChange(enable: true, input: NotificationInput(store)) }
                            .disabled(!coordinator.permission.allowed || !NotificationSetting.routine.enabled(in: store.local)
                                      || coordinator.activeRules == nil)
                    }
                    if coordinator.route != .local {
                        Button("端末で予約") { change = DeliveryChange(enable: false, input: NotificationInput(store)) }
                    }
                }
                .buttonStyle(.bordered)
                .disabled(coordinator.busy || coordinator.refreshing)
            } else {
                Text("この構成では配信方法を変更できません。端末予約に戻すには、サーバー配信を利用できる通常版で停止してください。")
                    .font(.subheadline).foregroundStyle(DailyTheme.caption)
            }
        }
    }

    private var history: some View {
        let entries = coordinator.logs
        return DailySection("通知ログ", systemImage: "clock.arrow.circlepath") {
            if entries.isEmpty {
                Text("通知テストや予約の結果を新しい順に20件まで表示します。")
                    .font(.subheadline).foregroundStyle(DailyTheme.caption)
            } else {
                ForEach(entries) { entry in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(Self.display(entry.date)).font(.caption).foregroundStyle(DailyTheme.caption)
                        Text(entry.message).font(.subheadline)
                    }
                    .accessibilityElement(children: .combine)
                    Divider()
                }
                DeleteRecordButton("通知ログ", message: "この端末のログだけを消去します。予約は残ります。") {
                    try await coordinator.clearLogs(store, expected: entries)
                }
                .id(entries.map(\.id))
                .disabled(coordinator.busy)
            }
        }
    }

    private static func display(_ date: Date) -> String {
        let parts = JST.calendar.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        return String(format: "%d年%d月%d日 %02d:%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0,
                      parts.hour ?? 0, parts.minute ?? 0)
    }
}
