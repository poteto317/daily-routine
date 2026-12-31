import SwiftUI

struct AccountAdminView: View {
    @Environment(DailyStore.self) private var store
    @Environment(SessionController.self) private var session

    var body: some View {
        DailyPage("アカウント管理", systemImage: "person.2.fill", subtitle: "利用者のプロフィールと管理者権限") {
            if !store.canUseCloud {
                DailySection("利用できません", systemImage: "lock.fill") {
                    Text("この環境ではアカウントを管理できません。")
                }
            } else if session.grant.allowsAdmin && store.isAdmin {
                AdminDirectory().id(store.sessionID)
            } else {
                DailySection("管理者専用", systemImage: "lock.fill") {
                    switch session.grant {
                    case .pending: ProgressView("管理者権限を確認中…")
                    case .cached, .failed:
                        Text("サーバーで管理者権限を確認できません。")
                        Button("再確認", action: session.refreshGrant).buttonStyle(.bordered).controlSize(.large)
                    case .absent, .granted: Text("アクセス権限がありません。")
                    }
                }
            }
        }
    }
}

private struct AdminDirectory: View {
    private struct Selection: Identifiable {
        let id = UUID()
        let target: ManagedAccount?
    }

    @Environment(DailyStore.self) private var store
    @Environment(SessionController.self) private var session
    @Environment(\.horizontalSizeClass) private var width
    @Environment(\.dynamicTypeSize) private var type
    @State private var members: [ManagedAccount]?
    @State private var selection: Selection?
    @State private var discarding: PendingProfile?
    @State private var busy = false
    @State private var issue: String?
    @State private var generation = UUID()

    private var columns: [GridItem] {
        let count = width == .regular && !type.isAccessibilitySize ? 2 : 1
        return Array(repeating: GridItem(.flexible(), spacing: 18, alignment: .topLeading), count: count)
    }

    private var repository: AdminRepository { .init(session: session, store: store) }

    var body: some View {
        DailySection("利用者", systemImage: "person.crop.circle.badge.checkmark", tint: DailyTheme.teal) {
            RecordActions {
                if repository.pendingProfile == nil {
                    Button("新規作成", systemImage: "person.badge.plus") {
                        selection = Selection(target: nil)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(store.adminRegistration.saving)
                }
                Button("更新", systemImage: "arrow.clockwise") {
                    generation = UUID()
                }.buttonStyle(.bordered)
            }
            .disabled(busy || selection != nil)
            if busy { ProgressView("サーバーに確認中…") }
            if let issue { Label(issue, systemImage: "exclamationmark.circle").foregroundStyle(.red) }
            Text("管理者はほかの利用者の表示名と権限を変更し、プロフィールを削除できます。自分の削除や権限変更はできません。")
                .font(.subheadline).foregroundStyle(.secondary)
        }
        .task(id: generation) { await refresh() }
        .sheet(item: $selection) { item in
            if store.isAdmin, session.grant.allowsAdmin {
                AdminEditor(target: item.target, repository: repository) {
                    membersChanged()
                }
            }
        }
        if let pending = repository.pendingProfile {
            DailySection("プロフィールの保存待ち", systemImage: "clock.badge.exclamationmark", tint: DailyTheme.warm) {
                Text(verbatim: pending.email).privacySensitive()
                Text("ログイン情報は登録済みです。同じ UID でプロフィールと権限の保存を再試行できます。ログアウトすると再保存用の情報が消えます。")
                    .font(.subheadline)
                RecordActions {
                    Button("再保存の確認") { selection = Selection(target: nil) }
                        .buttonStyle(.borderedProminent)
                    Button("再保存をやめる", role: .destructive) { discarding = pending }
                        .buttonStyle(.bordered)
                }
                .disabled(busy || selection != nil || store.adminRegistration.saving)
            }
            .confirmationDialog("再保存用の情報を破棄しますか？", isPresented: Binding(
                get: { discarding != nil }, set: { if !$0 { discarding = nil } }
            ), titleVisibility: .visible, presenting: discarding) { confirmed in
                Button("破棄する", role: .destructive) {
                    store.adminRegistration.discard(confirmed, in: store)
                }
                Button("キャンセル", role: .cancel) {}
            } message: { confirmed in
                Text("UID " + confirmed.uid + " の再保存ができなくなります。認証情報やサーバーの記録は削除されません。")
            }
        }
        if let members {
            DailySection("登録済み（\(members.count)件）", systemImage: "person.text.rectangle") {
                if members.isEmpty { Text("登録済みのプロフィールはありません。").foregroundStyle(.secondary) }
                LazyVGrid(columns: columns, alignment: .leading, spacing: 14) {
                    ForEach(members) { member in
                        AdminRow(account: member, owner: store.uid) {
                            selection = Selection(target: member)
                        } remove: {
                            guard !busy, selection == nil else { throw AccountError.conflict }
                            busy = true
                            defer { busy = false }
                            do {
                                try await repository.delete(member)
                                membersChanged()
                            } catch {
                                throw AccountError.invalid(AccountError.message(error))
                            }
                        }
                        .padding(.top, 14)
                        .overlay(alignment: .top) { Divider() }
                    }
                }
                .disabled(busy || selection != nil)
            }
        }
    }

    private func membersChanged() {
        members = nil
        generation = UUID()
    }

    private func refresh() async {
        guard store.isAdmin, session.grant.allowsAdmin else { return }
        let current = generation
        busy = true
        issue = nil
        members = nil
        defer { if current == generation { busy = false } }
        do {
            let loaded = try await repository.list()
            guard !Task.isCancelled, current == generation, store.isAdmin else { return }
            members = loaded
        } catch {
            guard !Task.isCancelled, current == generation, store.isAdmin else { return }
            issue = AccountError.message(error)
        }
    }
}

struct AdminRow: View {
    let account: ManagedAccount
    let owner: String
    let edit: () -> Void
    let remove: @MainActor () async throws -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(account.displayName.isEmpty ? "名前未設定" : account.displayName,
                  systemImage: account.isAdmin ? "person.crop.circle.badge.checkmark" : "person.fill")
                .font(.headline)
            Text(verbatim: account.email.isEmpty ? "メールアドレスなし" : account.email)
                .font(.subheadline)
            Text(account.kind + " ・ " + (account.isAdmin ? "管理者" : "一般") + (account.uid == owner ? " ・ 自分" : ""))
                .font(.subheadline.weight(.medium))
                .foregroundStyle(account.isAdmin ? DailyTheme.blue : DailyTheme.teal)
            Text("UID　" + account.uid).textSelection(.enabled)
                .font(.caption.monospaced()).foregroundStyle(.secondary)
            Text("登録日　" + date(account.createdAt) + "　更新日　" + date(account.updatedAt))
                .font(.caption).foregroundStyle(.secondary)
            RecordActions {
                Button("編集", systemImage: "pencil", action: edit).buttonStyle(.bordered)
                if account.uid != owner {
                    DeleteRecordButton(account.email.isEmpty ? account.uid : account.email,
                        message: "UID \(account.uid) のプロフィールと管理者権限を削除します。Firebase Authentication のログイン情報や同期済みの記録は残ります。次のログインで一般のプロフィールが再作成されます。", delete: remove)
                }
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .privacySensitive()
    }

    private func date(_ text: String) -> String {
        let stamp = (try? Date(text, strategy: .iso8601.time(includingFractionalSeconds: true)))
            ?? (try? Date(text, strategy: .iso8601))
        return stamp.map(JST.day) ?? "不明"
    }
}
