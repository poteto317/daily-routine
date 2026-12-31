import SwiftUI

struct APIKeyView: View {
    @Environment(DailyStore.self) private var store

    var body: some View {
        DailyPage("API キー", systemImage: "key.fill", subtitle: "AI エージェントなど外部ツールとの連携") {
            if store.canUseCloud {
                APIKeySettings().id(store.sessionID)
            } else {
                DailySection("連携を利用できません", systemImage: "lock.fill") {
                    Text("この環境では API キーを確認・発行・失効できません。")
                }
            }
        }
    }
}

private struct APIKeySettings: View {
    @Environment(DailyStore.self) private var store
    @Environment(SessionController.self) private var session
    @Environment(\.scenePhase) private var phase
    @State private var keys: [APIKeyInfo]?
    @State private var readOnly = false
    @State private var operation: Task<Void, Never>?
    @State private var problem: String?
    @State private var revoked = false
    @State private var confirmation: Change?
    @State private var issued: IssuedAPIKey?

    private struct Change {
        let keys: [APIKeyInfo]
        let readOnly: Bool?
        var title: String { readOnly == nil ? "失効" : "再発行" }
    }

    private var repository: APIKeyRepository { .init(session: session, store: store) }

    var body: some View {
        DailySection("発行状況", systemImage: "shield.lefthalf.filled") {
            if let keys {
                if keys.isEmpty {
                    Text(revoked ? "すべてのキーを失効しました。" : "未発行").font(.headline)
                } else {
                    TimelineView(.periodic(from: .now, by: 1)) { context in
                        ForEach(keys, id: \.hash) { key in
                            APIKeySummary(key: key, now: context.date)
                            Divider()
                        }
                    }
                }
            }
            if let problem {
                Label(problem, systemImage: "exclamationmark.circle").foregroundStyle(.red)
            }
            if operation != nil {
                ProgressView("サーバーに確認中…")
            }
            Button("状態を更新", systemImage: "arrow.clockwise", action: refresh)
                .buttonStyle(.bordered).controlSize(.large)
                .disabled(operation != nil)
        }
        DailySection("新しいキーの権限", systemImage: "checkmark.shield", tint: DailyTheme.teal) {
            Toggle("読み取り専用にする", isOn: $readOnly)
            Text(readOnly ? "一覧の取得だけを許可します。" : "データの取得、追加、変更、削除を許可します。")
            Text("有効期間は90日です。発行済みの権限は再発行するまで変わりません。")
                .font(.subheadline).foregroundStyle(.secondary)
            if store.isAnonymous {
                Text("匿名のままログアウトするとこのキーを失効できません。ログアウト前に失効してください。")
                    .foregroundStyle(DailyTheme.warm)
            }
            if let keys {
                RecordActions {
                    Button(keys.isEmpty ? "キーを発行" : "キーを再発行") {
                        let action = Change(keys: keys, readOnly: readOnly)
                        if keys.isEmpty { change(action) } else { confirmation = action }
                    }.buttonStyle(.borderedProminent)
                    if !keys.isEmpty {
                        Button("キーを失効", role: .destructive) {
                            confirmation = Change(keys: keys, readOnly: nil)
                        }.buttonStyle(.bordered)
                    }
                }
            }
        }
        .disabled(keys == nil || operation != nil)
        .confirmationDialog("現在のキーをすべて無効にしますか？", isPresented: Binding(
            get: { confirmation != nil }, set: { if !$0 { confirmation = nil } }
        ), titleVisibility: .visible, presenting: confirmation) { action in
            Button(action.title + "する", role: .destructive) { change(action) }
            Button("キャンセル", role: .cancel) {}
        } message: { action in
            if let readOnly = action.readOnly {
                Text("現在のキーはすべて使えなくなります。新しいキー（\(readOnly ? "読み取り専用" : "読み書き可")）は一度だけ表示されます。")
            } else {
                Text("連携中のツールは新しいキーを設定するまで利用できなくなります。")
            }
        }
        DailySection("キーの取り扱い", systemImage: "hand.raised.fill", tint: DailyTheme.warm) {
            Text("キーを知る人は、あなたの権限で記録にアクセスできます。他の人と共有せず、安全な場所に保管してください。")
            Text("書き込みはキーごとに1分間に60回までです。API で記録を更新したら、同期画面でクラウドの記録をダウンロードしてください。")
                .font(.subheadline).foregroundStyle(.secondary)
        }
        .sheet(item: $issued, onDismiss: refresh) { key in
            IssuedKeySheet(key: key, repository: repository)
        }
        .onAppear(perform: refresh)
        .onDisappear(perform: leave)
        .onChange(of: phase) { _, next in
            if next != .active { leave() }
            else if keys == nil { refresh() }
        }
    }

    private func leave() {
        operation?.cancel()
        operation = nil
        confirmation = nil
        issued?.erase()
        issued = nil
        keys = nil
    }

    private func refresh() {
        guard operation == nil, store.canUseCloud, phase == .active else { return }
        problem = nil
        keys = nil
        revoked = false
        operation = Task {
            do {
                let confirmed = try await repository.list()
                guard !Task.isCancelled, store.canUseCloud else { return }
                keys = confirmed
            } catch {
                guard !Task.isCancelled else { return }
                problem = "発行状況を確認できません。通信状態を確認して、もう一度更新してください。"
            }
            operation = nil
        }
    }

    private func change(_ action: Change) {
        guard operation == nil, action.keys == keys, phase == .active else { return }
        problem = nil
        revoked = false
        keys = nil
        operation = Task {
            do {
                if let scope = action.readOnly {
                    let new = try await repository.issue(confirmed: action.keys, readOnly: scope)
                    guard !Task.isCancelled, store.canUseCloud, phase == .active else { new.erase(); return }
                    keys = [new.info]
                    issued = new
                } else {
                    try await repository.revoke(confirmed: action.keys)
                    guard !Task.isCancelled, store.canUseCloud else { return }
                    keys = []
                    revoked = true
                }
            } catch {
                guard !Task.isCancelled else { return }
                problem = AccountError.message(error)
            }
            operation = nil
        }
    }
}

struct APIKeySummary: View {
    let key: APIKeyInfo
    let now: Date

    var body: some View {
        let active = key.active(at: now)
        VStack(alignment: .leading, spacing: 5) {
            Label((active ? "有効" : "無効") + " ・ " + (key.readOnly ? "読み取り専用" : "読み書き可"),
                  systemImage: active ? "checkmark.circle.fill" : "clock.badge.exclamationmark")
                .font(.headline)
                .foregroundStyle(active ? DailyTheme.teal : DailyTheme.warm)
            if let created = key.createdAt { Text("発行　" + time(created)) }
            Text("期限　" + (key.expiresAt.map(time) ?? "確認できません。再発行が必要です。"))
        }
        .font(.subheadline)
        .accessibilityElement(children: .combine)
    }

    private func time(_ date: Date) -> String {
        var format = Date.FormatStyle(date: .abbreviated, time: .standard, locale: Locale(identifier: "ja_JP"))
        format.timeZone = JST.calendar.timeZone
        return date.formatted(format) + "（日本時間）"
    }
}
