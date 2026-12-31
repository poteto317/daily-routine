import SwiftUI

struct AdminEditor: View {
    let target: ManagedAccount?
    let repository: AdminRepository
    let saved: () -> Void

    @Environment(\.scenePhase) private var phase
    @State private var email = ""
    @State private var password = ""
    @State private var name: String
    @State private var administrator: Bool
    @State private var verified = false
    @State private var editing = true

    private var pending: PendingProfile? { target == nil ? repository.pendingProfile : nil }

    init(target: ManagedAccount?, repository: AdminRepository, saved: @escaping () -> Void) {
        self.target = target
        self.repository = repository
        self.saved = saved
        _name = State(initialValue: target?.displayName ?? "")
        _administrator = State(initialValue: target?.isAdmin == true)
    }

    private var dirty: Bool {
        if let target { return name != target.displayName || administrator != target.isAdmin }
        return pending == nil && (!email.isEmpty || !password.isEmpty || !name.isEmpty || administrator)
    }

    private var changesRole: Bool {
        guard let target else { return false }
        return administrator != target.isAdmin
    }

    private var canSave: Bool {
        guard repository.store.isAdmin, repository.session.grant.allowsAdmin else { return false }
        if target == nil, repository.store.adminRegistration.saving { return false }
        if pending != nil { return true }
        if target == nil { return !email.isEmpty && !password.isEmpty }
        return dirty && (!changesRole || verified)
    }

    var body: some View {
        RecordEditor(target == nil ? "新規アカウント作成" : "アカウント編集",
                     isDirty: dirty, canSave: canSave, save: save) {
            if let pending {
                Section("プロフィールの再保存") {
                    Label("ログイン情報は登録済みです。", systemImage: "person.crop.circle.badge.checkmark")
                    Text("「保存」でこの UID のプロフィールと権限だけを再登録します。画面を閉じてもログアウトするまでは管理画面から再保存できます。")
                    identity(email: pending.email, uid: pending.uid)
                    Text("表示名　" + pending.displayName)
                    Text(pending.isAdmin ? "管理者" : "一般")
                }
            } else {
                if let target {
                    Section("対象の利用者") { identity(email: target.email, uid: target.uid) }
                } else {
                    Section("ログイン情報") {
                        TextField("メールアドレス", text: $email)
                            .textInputAutocapitalization(.never)
                            .keyboardType(.emailAddress)
                            .autocorrectionDisabled()
                        SecureField("パスワード（6文字以上）", text: $password)
                            .textContentType(.newPassword)
                        Text("管理者のログインを保ったまま、Firebase Authentication に新しいアカウントを登録します。")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
                Section("プロフィール") {
                    TextField("表示名", text: $name)
                    if target == nil {
                        Text("空欄の場合はメールアドレスの @ より前の部分を使います。")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
                Section("権限") {
                    Toggle("管理者権限", isOn: $administrator)
                        .disabled(target?.uid == repository.store.uid)
                        .onChange(of: administrator) { verified = false }
                    if target?.uid == repository.store.uid {
                        Text("自分の管理者権限は変更できません。")
                    } else if administrator {
                        Text("ほかの利用者の一覧表示、作成、編集、プロフィール削除、権限変更が可能になります。")
                    } else if changesRole {
                        Text("この利用者はアカウント管理を使えなくなります。ログインと個人の記録には影響しません。")
                    }
                    if changesRole {
                        if administrator {
                            Text("表示名やメールアドレスだけで判断せず、Firebase Authentication で UID を照合してください。")
                                .foregroundStyle(DailyTheme.warm)
                        }
                        Toggle(administrator ? "登録済みの UID を照合した" : "権限を外す対象を確認した", isOn: $verified)
                    }
                }
            }
        }
        .privacySensitive()
        .onDisappear { editing = false; password = "" }
        .onChange(of: phase) { _, next in if next == .background { password = "" } }
    }

    @ViewBuilder private func identity(email: String, uid: String) -> some View {
        Text(verbatim: email.isEmpty ? "メールアドレスなし" : email)
        Text("UID　" + uid).font(.body.monospaced()).textSelection(.enabled)
    }

    private func save() async throws {
        guard canSave else { throw AccountError.denied }
        do {
            if let target {
                try await repository.edit(target, displayName: name, isAdmin: administrator)
            } else {
                let profile: PendingProfile
                if let pending {
                    profile = pending
                } else {
                    defer { password = "" }
                    do {
                        profile = try await repository.register(email: email, password: password,
                                                             displayName: name, isAdmin: administrator)
                    } catch let error as AccountError {
                        throw error
                    } catch let error as CloudError {
                        throw error
                    } catch {
                        throw AccountError.invalid(LoginFailure.message(error))
                    }
                }
                guard editing else { throw AccountError.pendingProfile }
                try await repository.save(profile)
            }
            guard repository.store.isAdmin else { throw AccountError.denied }
            saved()
        } catch {
            throw AccountError.invalid(AccountError.message(error))
        }
    }
}
