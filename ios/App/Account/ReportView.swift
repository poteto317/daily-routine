import SwiftUI

struct ReportView: View {
    @Environment(DailyStore.self) private var store

    var body: some View {
        DailyPage("報告・問い合わせ", systemImage: "megaphone.fill", subtitle: "不具合や改善の提案、ご質問を開発者へ") {
            if store.canReport {
                ReportForm().id(store.sessionID)
            } else {
                DailySection("送信にはログインが必要です", systemImage: "lock.fill") {
                    Text(store.isAnonymous
                         ? "匿名ログインでは送信できません。メールアドレスでログインしてください。"
                         : "この環境では Firebase への報告を送信できません。")
                }
            }
        }
    }
}

private struct ReportForm: View {
    @Environment(SessionController.self) private var session
    @Environment(DailyStore.self) private var store
    @State private var draft = ReportDraft()
    @State private var sending = false
    @State private var problem: String?
    @State private var sent = false
    @FocusState private var focused: Bool

    var body: some View {
        DailySection("お問い合わせ内容", systemImage: "square.and.pencil") {
            field("タイトル（任意）", text: $draft.title, limit: 100, lines: 1...1)
            field("報告・問い合わせの内容（必須）", text: $draft.description, limit: 2_000, lines: 4...12)
            field("再現手順（任意）", text: $draft.steps, limit: 2_000, lines: 2...8)
            Text("現在は本文のみ送信できます。画像は添付できません。")
                .font(.footnote).foregroundStyle(.secondary)
        }
        .disabled(sending)
        .onChange(of: draft) { _, value in
            if value != ReportDraft() { sent = false }
            problem = nil
        }

        DailySection("送信前の確認", systemImage: "hand.raised.fill", tint: DailyTheme.teal) {
            Text("氏名、パスワード、API キーなどの個人情報や機密情報を含めないでください。")
                .font(.body.weight(.medium))
            Group {
                Text("報告内容と利用者 ID、アプリと OS のバージョン、画面名、言語、タイムゾーン、送信日時を Firebase に送ります。")
                Text("報告内容はスクラムかんばんに掲載され、プロジェクトの閲覧者が確認できます。起票時に Anthropic の Claude で文章を整える場合があります。")
            }.font(.subheadline).foregroundStyle(.secondary)
            if let problem {
                Label(problem, systemImage: "exclamationmark.circle").foregroundStyle(.red)
            } else if sent {
                Label("報告を送信しました。ご協力ありがとうございます。", systemImage: "checkmark.circle.fill")
                    .foregroundStyle(DailyTheme.teal)
            }
            Button {
                guard !sending else { return }
                focused = false
                if let reason = draft.problem { problem = reason; return }
                sending = true
                problem = nil
                sent = false
            } label: {
                if sending { ProgressView("送信中…") }
                else { Label("報告を送信", systemImage: "paperplane.fill") }
            }
            .controlSize(.large).buttonStyle(.borderedProminent)
            .disabled(sending)
            .keyboardShortcut(.return, modifiers: .command)
        }
        .task(id: sending) {
            guard sending else { return }
            defer { sending = false }
            do {
                _ = try await ReportRepository(session: session, store: store).submit(draft)
                guard store.canReport, !Task.isCancelled else { return }
                draft = ReportDraft()
                sent = true
            } catch {
                if store.canReport { problem = AccountError.message(error) }
            }
        }
    }

    private func field(_ title: String, text: Binding<String>, limit: Int, lines: ClosedRange<Int>) -> some View {
        let count = ReportDraft.trimmed(text.wrappedValue).utf16.count
        return VStack(alignment: .leading, spacing: 5) {
            Text(title).font(.subheadline.weight(.medium))
            TextField(title, text: text, axis: .vertical)
                .lineLimit(lines)
                .textFieldStyle(.roundedBorder)
                .frame(minHeight: 44)
                .focused($focused)
                .privacySensitive()
            Text("\(count) / \(limit) 文字")
                .font(.caption)
                .foregroundStyle(count > limit ? Color.red : Color.secondary)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
    }
}
