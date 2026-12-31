import SwiftUI

/// 同じ名前の候補でも、作業名・気分・メモを読み上げと最終確認で照合できる。
struct WorkDraftChoice: Identifiable {
    let index: Int
    let form: WorkForm
    var id: String { "work.draft.choice.\(index)" }
    var status: String { index == 0 ? "保存済み" : "未保存 \(index)" }
    var name: String { form.title.isEmpty ? "作業名なし" : form.name }
    var memo: String { form.memo.isEmpty ? "メモなし" : "メモ「\(form.notes)」" }

    var actionLabel: String {
        "\(status)の「\(name)」を使う。気分は\(form.mood.label)。\(memo)"
    }

    var confirmation: String {
        "\(status)の「\(name)」を残します。\n気分　\(form.mood.label)\n\(memo)\n\nほかの入力は元に戻せません。"
    }
}

/// 入力の差がある場合だけ、保存された内容と一時退避している内容を並べる。
struct WorkDraftChoices: View {
    @Environment(DailyStore.self) private var store
    let conflict: WorkDraftConflict
    let editor: WorkDraftInput
    let operation: TimerOperation

    private var options: [WorkDraftChoice] {
        conflict.forms.enumerated().map { WorkDraftChoice(index: $0.offset, form: $0.element) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if conflict.locked {
                Label("別の画面で下書きを復旧中です。その画面で保存するか、画面を閉じてください。",
                      systemImage: "lock.fill")
                    .foregroundStyle(DailyTheme.warm)
            } else {
                Label("残す下書きを選んでください", systemImage: "exclamationmark.triangle")
                    .font(.headline).foregroundStyle(DailyTheme.warm)
                ForEach(options) { option in
                    WorkDraftOption(option: option, conflict: conflict) { confirmed in
                        operation.perform {
                            try await store.workDraft.resolve(confirmed, choosing: option.form,
                                                             editor: editor, store: store)
                        }
                    }
                }
            }
        }
    }
}

private struct WorkDraftOption: View {
    let option: WorkDraftChoice
    let conflict: WorkDraftConflict
    let choose: (WorkDraftConflict) -> Void
    @State private var confirming = false
    @State private var snapshot: WorkDraftConflict?

    private var issue: String? {
        if option.form == conflict.current { return conflict.currentIssue }
        return conflict.others.first(where: { $0.form == option.form })?.issue
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(option.status).font(.subheadline.bold())
            Text(option.name).font(.headline)
            Text("気分　\(option.form.mood.label)")
            Text(option.memo)
            if let issue {
                Text(issue).font(.footnote).foregroundStyle(DailyTheme.warm)
            }
            Button("この下書きを使う") {
                snapshot = conflict
                confirming = true
            }
            .buttonStyle(.bordered)
            .controlSize(.large)
            .accessibilityLabel(option.actionLabel)
            .accessibilityIdentifier(option.id)
            .confirmationDialog("この下書きだけを残しますか？", isPresented: $confirming,
                                titleVisibility: .visible, presenting: snapshot) { selected in
                Button("ほかの入力を破棄して保存", role: .destructive) { choose(selected) }
                Button("キャンセル", role: .cancel) {}
            } message: { _ in
                Text(option.confirmation)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(DailyTheme.background, in: .rect(cornerRadius: 12))
    }
}
