import SwiftUI
import UniformTypeIdentifiers

struct IssuedKeySheet: View {
    let key: IssuedAPIKey
    let repository: APIKeyRepository
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var copied = false
    @State private var copying = false
    @State private var problem: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                DailyHeading(title: "キーを発行しました", systemImage: "key.fill", tint: DailyTheme.teal)
                APIKeySummary(key: key.info, now: Date())
                if let problem {
                    Text(problem).foregroundStyle(.red)
                } else if phase == .active, repository.store.canUseCloud, let secret = key.secret {
                    Text("この画面を閉じるか、アプリを離れると再表示できません。2分後に表示を終了します。")
                    Text(verbatim: secret)
                        .font(.body.monospaced())
                        .fixedSize(horizontal: false, vertical: true)
                        .padding().background(DailyTheme.background, in: .rect(cornerRadius: 12))
                        .privacySensitive()
                        .accessibilityLabel("発行した API キー。コピーして利用してください。")
                    Button(copied ? "コピーしました" : "キーをコピー", systemImage: copied ? "checkmark" : "doc.on.doc") {
                        copying = true
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(copying)
                    if copying { ProgressView("キーの状態を確認中…") }
                    Text("この端末のクリップボードに1分間だけコピーします。")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Button("閉じる") {
                    key.erase()
                    dismiss()
                }.buttonStyle(.bordered)
            }
            .frame(maxWidth: 560, alignment: .leading)
            .controlSize(.large)
            .padding(24)
        }
        .onDisappear { key.erase() }
        .onChange(of: phase) { _, next in
            if next != .active { key.erase(); dismiss() }
        }
        .task {
            do { try await Task.sleep(for: .seconds(120)) } catch { return }
            key.erase()
            dismiss()
        }
        .task(id: copying) {
            guard copying else { return }
            defer { copying = false }
            let current = try? await repository.list()
            guard !Task.isCancelled, phase == .active, repository.store.canUseCloud, let secret = key.secret else { return }
            guard current == [key.info], key.info.active(at: Date()) else {
                key.erase()
                problem = "発行したキーの有効性を確認できないため、表示を終了しました。発行状況を確認してください。"
                return
            }
            UIPasteboard.general.setItems([[UTType.utf8PlainText.identifier: secret]],
                                          options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(60)])
            copied = true
        }
    }
}
