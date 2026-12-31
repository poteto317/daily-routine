import SwiftUI

enum SyncDisplay {
    static func time(_ milliseconds: Int?) -> String {
        guard let milliseconds, milliseconds > 0 else { return "なし" }
        let date = Date(timeIntervalSince1970: TimeInterval(milliseconds) / 1000)
        let style = Date.FormatStyle(date: .numeric, time: .standard, locale: Locale(identifier: "ja_JP"),
                                     calendar: JST.calendar, timeZone: JST.calendar.timeZone)
        return date.formatted(style)
    }

    static func source(_ device: String, current: String) -> String {
        if device == current { return "この端末" }
        return device == "api" ? "エージェント API" : "別の端末"
    }
}

struct SyncButton: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.syncWindow) private var window
    @Environment(SyncController.self) private var sync

    var body: some View {
        if sync.enabled {
            Button {
                Task { await sync.request(.smart, window: window) }
            } label: {
                Group {
                    if sync.busy { ProgressView() }
                    else { Image(systemName: symbol).foregroundStyle(tint) }
                }
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(Rectangle())
            }
            .disabled(sync.busy || sync.pending != nil)
            .accessibilityLabel("最新に同期")
            .accessibilityValue(status)
            .accessibilityIdentifier("sync.quick")
            .help(status)
        }
    }

    private var symbol: String {
        if sync.issue != nil || sync.watchIssue != nil { return "exclamationmark.icloud.fill" }
        if sync.hasRemoteChanges { return "icloud.and.arrow.down.fill" }
        if store.hasLocalChanges { return "icloud.and.arrow.up.fill" }
        return "arrow.triangle.2.circlepath.icloud"
    }

    private var tint: Color {
        if sync.issue != nil || sync.watchIssue != nil { return .red }
        return sync.hasRemoteChanges && store.hasLocalChanges ? .orange : .accentColor
    }

    private var status: String {
        if sync.busy { return "同期中" }
        if let error = sync.issue ?? sync.watchIssue { return error }
        if sync.hasRemoteChanges { return store.hasLocalChanges ? "両方に変更があります" : "クラウドに変更があります" }
        return store.hasLocalChanges ? "未送信の変更があります" : "クラウドの最新状態を確認"
    }
}

struct SyncView: View {
    @Environment(SyncController.self) private var sync

    var body: some View {
        List {
            SyncControlsSection()
            if sync.enabled { history }
        }
        .navigationTitle("クラウド同期")
        .task(id: loadList) { if loadList { await sync.list() } }
        .refreshable {
            if sync.enabled { await sync.list() }
        }
    }

    private var loadList: Bool {
        sync.enabled && sync.history == nil && sync.issue == nil
    }

    private var history: some View {
        Section {
            Button { Task { await sync.list() } } label: {
                Label("履歴を再読み込み", systemImage: "arrow.clockwise")
                    .frame(minHeight: 44)
            }
            .accessibilityIdentifier("sync.reload")
            .disabled(sync.busy || sync.pending != nil)
            if let history = sync.history {
                if history.entries.isEmpty {
                    ContentUnavailableView("同期履歴はありません", systemImage: "clock.arrow.circlepath",
                                           description: Text("アップロードするとここに記録が残ります。"))
                } else {
                    ForEach(history.entries.prefix(5)) { entry in
                        SyncHistoryRow(entry: entry, first: entry.id == history.entries.first?.id)
                    }
                }
            } else if sync.busy {
                ProgressView("履歴を確認中…")
            }
        } header: {
            Text("同期履歴")
        } footer: {
            Text("最新の5件を表示します。復元すると、この端末の記録が置き換わります。")
        }
    }
}

/// 設定画面からも同じ状態表示・操作を利用する。
struct SyncControlsSection: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.syncWindow) private var window
    @Environment(SessionController.self) private var session
    @Environment(SyncController.self) private var sync

    var body: some View {
        Section {
            if sync.enabled {
                status
                if let issue = sync.issue ?? sync.watchIssue {
                    Label(issue, systemImage: "exclamationmark.triangle.fill")
                        .foregroundStyle(.red)
                        .accessibilityIdentifier("sync.failure")
                    Button("再接続して確認") { Task { await sync.start(session: session) } }
                        .frame(minHeight: 44)
                        .disabled(sync.busy)
                } else if let message = sync.message {
                    Text(message).font(.callout).foregroundStyle(.secondary)
                }
                action("最新に同期", symbol: "arrow.triangle.2.circlepath.icloud", mode: .smart, id: "sync.smart")
                action("クラウドへアップロード", symbol: "icloud.and.arrow.up", mode: .upload, id: "sync.upload")
                action("端末にダウンロード", symbol: "icloud.and.arrow.down", mode: .download, id: "sync.download")
            } else {
                Label(store.isLocalOnly
                      ? "端末版ではクラウド同期を利用できません。設定からファイルに書き出して保管できます。"
                      : "検証用セッションではクラウドに接続しません。", systemImage: "icloud.slash")
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("sync.unavailable")
            }
        } header: {
            Text("端末とクラウド")
        } footer: {
            if sync.enabled && store.isAnonymous { Text("匿名アカウントの記録は別の端末と共有できません。") }
        }
    }

    private var status: some View {
        VStack(alignment: .leading, spacing: 10) {
            if sync.busy {
                ProgressView("クラウドを確認中…")
            } else {
                Label(statusTitle, systemImage: sync.hasRemoteChanges ? "icloud.and.arrow.down.fill" : "icloud.fill")
                    .font(.headline)
                    .foregroundStyle(Color.accentColor)
                    .accessibilityIdentifier("sync.status")
            }
            Group {
                LabeledContent("端末の更新", value: SyncDisplay.time(store.sync.editedAt))
                LabeledContent("クラウド", value: sync.checked ? SyncDisplay.time(sync.remote?.lastModified) : "未確認")
                LabeledContent("最終同期", value: SyncDisplay.time(store.sync.syncedAt))
            }
            .font(.subheadline)
            .monospacedDigit()
        }
        .padding(.vertical, 6)
    }

    private var statusTitle: String {
        if store.sync.unconfirmed != nil { return "送信結果を確認してください" }
        if sync.hasRemoteChanges && store.hasLocalChanges { return "端末とクラウドの両方に変更があります" }
        if store.hasLocalChanges { return "この端末に未送信の変更があります" }
        if sync.hasRemoteChanges { return sync.remote == nil ? "クラウドの記録が削除されました" : "クラウドに変更があります" }
        if !sync.checked { return "クラウドの状態は未確認です" }
        return sync.remote == nil ? "クラウドに記録はありません" : "同期済みです"
    }

    private func action(_ title: String, symbol: String, mode: SyncMode, id: String) -> some View {
        Button { Task { await sync.request(mode, window: window) } } label: {
            Label(title, systemImage: symbol).frame(minHeight: 44)
        }
        .accessibilityIdentifier(id)
        .disabled(sync.busy || sync.pending != nil)
    }
}

private struct SyncHistoryRow: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.syncWindow) private var window
    @Environment(SyncController.self) private var sync
    let entry: SyncEntry
    let first: Bool

    var body: some View {
        let version = entry.record.revision
        let source = SyncDisplay.source(version.deviceID, current: store.sync.deviceID)
        let totals = entry.summary
        VStack(alignment: .leading, spacing: 10) {
            Label(SyncDisplay.time(version.lastModified), systemImage: "clock.arrow.circlepath")
                .font(.headline)
                .monospacedDigit()
            Text(first ? "最新の履歴 ・ \(source)" : source)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.teal)
            Text("端末 ID   \(version.deviceID)")
                .font(.caption)
                .foregroundStyle(.secondary)
                .privacySensitive()
            Text("ルーティン \(totals.routines)件　支出 \(totals.expenses)件　日記 \(totals.journals)件　Todo \(totals.todoItems)件　運動 \(totals.workouts)件")
                .font(.subheadline)
                .fixedSize(horizontal: false, vertical: true)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 12) { actions }.fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading, spacing: 4) { actions }
            }
            .disabled(sync.busy || sync.pending != nil)
        }
        .padding(.vertical, 8)
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder private var actions: some View {
        Button { sync.ask(entry, deleting: false, window: window) } label: {
            Label("復元", systemImage: "arrow.uturn.backward").frame(minHeight: 32)
        }
        .buttonStyle(.bordered)
        .accessibilityHint(SyncDisplay.time(entry.record.revision.lastModified) + " の記録をこの端末に反映")
        Button(role: .destructive) { sync.ask(entry, deleting: true, window: window) } label: {
            Label("削除", systemImage: "trash").frame(minHeight: 32)
        }
        .buttonStyle(.bordered)
        .accessibilityHint(SyncDisplay.time(entry.record.revision.lastModified) + " の履歴を削除")
    }
}
