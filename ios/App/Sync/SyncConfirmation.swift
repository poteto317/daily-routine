import SwiftUI

private struct SyncWindowKey: EnvironmentKey {
    static let defaultValue: UUID? = nil
}

extension EnvironmentValues {
    var syncWindow: UUID? {
        get { self[SyncWindowKey.self] }
        set { self[SyncWindowKey.self] = newValue }
    }
}

extension View {
    /// ヘッダー、設定、履歴からの確認を受けるため、認証済み画面の共通の起点に 1 回付ける。
    func syncConfirmation() -> some View {
        modifier(SyncConfirmation())
    }
}

private struct SyncConfirmation: ViewModifier {
    @Environment(SyncController.self) private var sync
    @Environment(DailyStore.self) private var store
    @Environment(\.syncWindow) private var window
    @State private var shown: SyncPrompt?
    @State private var notice: String?

    func body(content: Content) -> some View {
        content
            .onChange(of: sync.pending?.id, initial: true) { _, _ in
                shown = sync.pending?.window == window ? sync.pending : nil
            }
            .alert(title, isPresented: Binding(get: { shown != nil }, set: { if !$0 { shown = nil } }),
                   presenting: shown) { prompt in
                switch prompt.action {
                case .choose:
                    Button("端末の記録を使う") { submit(prompt, .upload) }
                    Button("クラウドの記録を使う") { submit(prompt, .download) }
                case .download: Button("ダウンロード") { submit(prompt) }
                case .upload, .large: Button("アップロード") { submit(prompt) }
                case .restore: Button("この端末に復元", role: .destructive) { submit(prompt) }
                case .delete: Button("削除", role: .destructive) { submit(prompt) }
                }
                Button("キャンセル", role: .cancel) { sync.cancel(id: prompt.id) }
            } message: { prompt in
                Text(details(prompt))
            }
            .overlay(alignment: .bottom) {
                if let notice {
                    Label(notice, systemImage: sync.issue == nil ? "icloud.fill" : "exclamationmark.triangle.fill")
                        .font(.callout.weight(.medium))
                        .padding()
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
                        .padding()
                        .frame(maxWidth: 550)
                        .allowsHitTesting(false)
                }
            }
            .task(id: sync.issue ?? sync.message) {
                notice = sync.issue ?? sync.message
                guard let notice else { return }
                AccessibilityNotification.Announcement(notice).post()
                do { try await Task.sleep(for: .seconds(5)) } catch { return }
                self.notice = nil
            }
    }

    private func submit(_ prompt: SyncPrompt, _ mode: SyncMode? = nil) {
        Task { await sync.confirm(mode, id: prompt.id) }
    }

    private var title: String {
        switch shown?.action {
        case .choose: "両方に変更があります"
        case .upload: "クラウドに保存しますか？"
        case .large: "同期データの容量が大きくなっています"
        case .download: "端末にダウンロードしますか？"
        case .restore: "この履歴を復元しますか？"
        case .delete: "この履歴を削除しますか？"
        case nil: "クラウド同期"
        }
    }

    private func details(_ prompt: SyncPrompt) -> String {
        let local = SyncDisplay.time(store.sync.editedAt)
        let remote = SyncDisplay.time(prompt.remote?.lastModified)
        let times = "端末　\(local)\nクラウド　\(remote)"
        switch prompt.action {
        case .choose:
            return "\(times)\n\n選んだ側の記録でもう一方を上書きします。キャンセルすると両方の記録を保持します。"
        case .upload:
            return "\(times)\n\n端末の記録でクラウドを更新し、最新の履歴を5件まで残します。"
        case .large(let size):
            return "最大の文書が約 \(size / 1024) KB あり、容量の上限に近づいています。保存に失敗する場合があります。送信を続けますか？"
        case .download:
            return "\(times)\n\nクラウドの記録でこの端末を更新します。未送信の編集は失われます。"
        case .restore(let entry):
            return "\(SyncDisplay.time(entry.record.revision.lastModified)) の記録でこの端末を上書きします。クラウドは変更しません。"
        case .delete(let entry, let history):
            let target = SyncDisplay.time(entry.record.revision.lastModified)
            let effect: String
            switch history.impact(of: entry) {
            case .historyOnly: effect = "クラウドの現行記録は変更しません。"
            case .promote(let next):
                effect = "\(SyncDisplay.time(next.record.revision.lastModified)) の履歴がクラウドの現行記録になります。"
            case .clearCloud: effect = "最後の履歴です。クラウドの現行記録も削除します。"
            }
            return "\(target) の履歴を削除します。\(effect)\n\n端末の記録は残ります。取り消しはできません。"
        }
    }
}
