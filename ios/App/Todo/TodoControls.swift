import SwiftUI

struct TodoTone: Identifiable {
    let id: String?
    let label: String
    let color: Color

    static let ink = Color(uiColor: UIColor { traits in
        let value = traits.userInterfaceStyle == .dark ? 0xDEE7FC : 0x38445C
        return UIColor(red: CGFloat(value >> 16) / 255, green: CGFloat((value >> 8) & 255) / 255,
                       blue: CGFloat(value & 255) / 255, alpha: 1)
    })

    var fill: Color { color.opacity(0.15) }

    static let choices: [TodoTone] = [
        .init(id: nil, label: "指定なし", color: .clear),
        .init(id: "bg-red-50", label: "赤", color: .red),
        .init(id: "bg-orange-50", label: "オレンジ", color: .orange),
        .init(id: "bg-yellow-50", label: "黄", color: .yellow),
        .init(id: "bg-green-50", label: "緑", color: .green),
        .init(id: "bg-blue-50", label: "青", color: .blue),
        .init(id: "bg-purple-50", label: "紫", color: .purple),
        .init(id: "bg-pink-50", label: "ピンク", color: .pink),
    ]

    static func find(_ id: String?) -> TodoTone {
        choices.first { $0.id == id } ?? TodoTone(id: id, label: "その他", color: .gray)
    }
}

struct TodoPalette: View {
    @Binding var selected: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("背景色 ・ \(TodoTone.find(selected).label)").font(.subheadline)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 44), spacing: 6)], alignment: .leading, spacing: 6) {
                ForEach(TodoTone.choices) { tone in
                    Button {
                        selected = tone.id
                    } label: {
                        Circle().fill(tone.color.opacity(0.45))
                            .overlay(Circle().stroke(selected == tone.id ? DailyTheme.blue : DailyTheme.outline,
                                                     lineWidth: selected == tone.id ? 2 : 1))
                            .overlay {
                                if selected == tone.id { Image(systemName: "checkmark").font(.body.bold()) }
                                else if tone.id == nil { Image(systemName: "minus") }
                            }
                            .frame(width: 34, height: 34)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(tone.label)
                    .accessibilityAddTraits(selected == tone.id ? .isSelected : [])
                }
            }
        }
    }
}

struct TodoProgressBar: View {
    let progress: TodoProgress

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack {
                Text("\(progress.completed) / \(progress.total) 件完了")
                Spacer()
                Text("\(progress.percent)%").fontWeight(.bold).foregroundStyle(DailyTheme.teal)
            }
            .font(.subheadline).foregroundStyle(TodoTone.ink).monospacedDigit()
            ProgressView(value: progress.fraction).tint(DailyTheme.teal)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("全\(progress.total)件のうち\(progress.completed)件完了")
        .accessibilityValue("\(progress.percent)パーセント")
    }
}

@MainActor @Observable
final class TodoActions {
    let history = TodoHistory()
    private var running = false
    var issue: String?
    var busy: Bool { running || history.saving }

    func perform(_ operation: @escaping @MainActor () async throws -> Void) {
        guard !busy else { return }
        running = true
        Task {
            defer { running = false }
            do { try await operation() }
            catch { issue = (error as? LocalizedError)?.errorDescription ?? "Todoを保存できませんでした。" }
        }
    }
}

struct TodoHistoryBar: View {
    @Environment(DailyStore.self) private var store
    let actions: TodoActions

    var body: some View {
        HStack(spacing: 0) {
            if actions.busy {
                ProgressView().accessibilityLabel("保存中").frame(width: 44, height: 44)
            }
            Button {
                actions.perform { try await actions.history.undo(store) }
            } label: {
                Image(systemName: "arrow.uturn.backward").frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel("元に戻す")
            .keyboardShortcut("z", modifiers: .command)
            .disabled(!actions.history.canUndo)
            Button {
                actions.perform { try await actions.history.redo(store) }
            } label: {
                Image(systemName: "arrow.uturn.forward").frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel("やり直す")
            .keyboardShortcut("z", modifiers: [.command, .shift])
            .disabled(!actions.history.canRedo)
        }
        .buttonStyle(.borderless)
        .disabled(actions.busy)
    }
}

struct TodoHistoryModifier: ViewModifier {
    @Bindable var actions: TodoActions
    var active: Bool

    func body(content: Content) -> some View {
        content
            .disabled(actions.busy)
            .toolbar {
                if active || actions.busy {
                    ToolbarItem(placement: .topBarTrailing) { TodoHistoryBar(actions: actions) }
                }
            }
            .alert("操作を完了できませんでした", isPresented: Binding(
                get: { actions.issue != nil }, set: { if !$0 { actions.issue = nil } }
            )) {
                Button("閉じる", role: .cancel) {}
            } message: { Text(actions.issue ?? "") }
    }
}
