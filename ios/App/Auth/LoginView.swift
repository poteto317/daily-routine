import SwiftUI

struct LoginUnavailableView: View {
    var body: some View {
        ContentUnavailableView {
            #if LOCAL_ONLY
            Label("端末版を開けません", systemImage: "calendar.badge.exclamationmark")
            #else
            Label("ログインできません", systemImage: "calendar.badge.exclamationmark")
            #endif
        } description: {
            #if LOCAL_ONLY
            Text("Xcode で DailyRoutineLocal とバンドル ID io.github.poteto317.dailyroutine.local を確認し、インストール済みのアプリを削除せずにやり直してください。")
            #elseif DEBUG && targetEnvironment(simulator)
            Text("シミュレータでは Firebase に接続しません。端末専用版を起動するか、検証用の起動引数を設定してください。")
            #else
            Text("アプリの設定と、この端末で App Attest が利用できるかを確認してください。")
            #endif
        }
    }
}

struct LoginView: View {
    @Environment(SessionController.self) private var session
    @Environment(\.scenePhase) private var scene
    @State private var email = ""
    @State private var password = ""
    @State private var register = false
    @State private var validation: String?
    @State private var showLoginError = true
    @FocusState private var focus: Field?

    private enum Field { case email, password }

    var body: some View {
        ScrollView {
            VStack(spacing: 24) {
                header
                VStack(alignment: .leading, spacing: 16) {
                    Text(register ? "新規登録" : "アカウントでログイン")
                        .font(.title2.bold())
                        .accessibilityAddTraits(.isHeader)
                    fields
                    if session.finishingLogin {
                        ProgressView("前の認証を終了しています。完了後にもう一度ログインしてください。")
                            .font(.callout)
                            .accessibilityIdentifier("login.finishing")
                    } else if let message = validation ?? (showLoginError ? session.problem : nil) {
                        Label(message, systemImage: "exclamationmark.circle.fill")
                            .foregroundStyle(.red)
                            .font(.callout)
                    }
                    actions
                }
                .padding(22)
                .background(.background, in: RoundedRectangle(cornerRadius: 24))
                .shadow(color: .black.opacity(0.06), radius: 16, y: 6)
                AppVerificationView()
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 20)
            .padding(.vertical, 32)
            .frame(maxWidth: .infinity)
        }
        .background {
            LinearGradient(colors: [.accentColor.opacity(0.16), Color(uiColor: .systemGroupedBackground)],
                           startPoint: .top, endPoint: .center).ignoresSafeArea()
        }
        .scrollDismissesKeyboard(.interactively)
        .disabled(session.loginBlocked)
        .onChange(of: scene) { _, phase in
            if phase == .background { password = "" }
        }
        .onDisappear { password = "" }
    }

    private var header: some View {
        VStack(spacing: 12) {
            Image(systemName: "calendar")
                .font(.system(size: 44, weight: .medium))
                .foregroundStyle(.white)
                .frame(width: 82, height: 82)
                .background(.blue.gradient, in: RoundedRectangle(cornerRadius: 21))
                .accessibilityHidden(true)
            Text("デイリールーティン")
                .font(.title.bold())
                .accessibilityAddTraits(.isHeader)
            Text("Web 版と同じアカウントで、日々の記録を共有できます。")
                .foregroundStyle(.secondary)
        }
        .multilineTextAlignment(.center)
    }

    private var fields: some View {
        Group {
            TextField("メールアドレス", text: $email)
                .keyboardType(.emailAddress)
                .textContentType(.username)
                .submitLabel(.next)
                .focused($focus, equals: .email)
                .onSubmit { focus = .password }
                .onChange(of: email) { clearIssue() }
                .accessibilityIdentifier("login.email")
            SecureField("パスワード", text: $password)
                .textContentType(register ? .newPassword : .password)
                .submitLabel(.go)
                .focused($focus, equals: .password)
                .onSubmit(submit)
                .onChange(of: password) { clearIssue() }
                .accessibilityIdentifier("login.password")
        }
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .textFieldStyle(.roundedBorder)
        .controlSize(.large)
        .privacySensitive()
    }

    @ViewBuilder
    private var actions: some View {
        Button(action: submit) {
            Group {
                if session.busy && session.verification != .checking {
                    ProgressView("処理中…")
                } else {
                    Text(register ? "アカウント作成" : "ログイン").bold()
                }
            }
            .frame(maxWidth: .infinity, minHeight: 34)
        }
        .buttonStyle(.borderedProminent)
        .controlSize(.large)
        Button(register ? "ログインに戻る" : "新規アカウントを作成") {
            register.toggle()
            clearIssue()
        }
        .frame(maxWidth: .infinity, minHeight: 44)
        Divider()
        Button {
            focus = nil
            password = ""
            validation = nil
            Task {
                await session.login(nil)
                showLoginError = true
            }
        } label: {
            Label("匿名でログイン", systemImage: "person.crop.circle.dashed")
                .frame(maxWidth: .infinity, minHeight: 34)
        }
        .buttonStyle(.bordered)
        .controlSize(.large)
        Text("匿名の記録は別の端末と共有できません。ログアウトすると同じ匿名アカウントには戻れません。")
            .font(.footnote)
            .foregroundStyle(.secondary)
    }

    private func submit() {
        guard !session.loginBlocked else { return }
        do {
            let credentials = try LoginCredentials(email: email, password: password, register: register)
            focus = nil
            validation = nil
            Task {
                await session.login(credentials)
                showLoginError = true
            }
        } catch {
            validation = LoginFailure.message(error)
            focus = error as? LoginFailure == .invalidEmail ? .email : .password
        }
    }

    private func clearIssue() {
        validation = nil
        showLoginError = false
    }
}

private struct AppVerificationView: View {
    @Environment(SessionController.self) private var session

    var body: some View {
        VStack(spacing: 6) {
            Button("アプリの設定と保護を確認") { Task { await session.verifyApp() } }
                .frame(minHeight: 44)
            switch session.verification {
            case .idle: EmptyView()
            case .checking: ProgressView("確認中…")
            case .verified: Label("設定を確認し、App Check の発行に成功しました。", systemImage: "checkmark.shield")
            case .failed: Label("App Check の発行を確認できませんでした。", systemImage: "exclamationmark.shield")
            }
        }
        .multilineTextAlignment(.center)
        .font(.callout)
    }
}
