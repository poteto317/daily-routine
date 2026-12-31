import SwiftUI

struct PomodoroSettingsEditor: View {
    @Environment(DailyStore.self) private var store
    let initial: Pomodoro.MinuteDraft
    @State private var focus: String
    @State private var rest: String
    @FocusState private var selected: Field?
    private enum Field { case focus, rest }

    init(initial: Pomodoro.MinuteDraft) {
        self.initial = initial
        _focus = State(initialValue: initial.initialFocus)
        _rest = State(initialValue: initial.initialRest)
    }

    var body: some View {
        let changed = focus != initial.initialFocus || rest != initial.initialRest
        let valid = Self.value(focus, in: 1...90) != nil && Self.value(rest, in: 1...30) != nil
        RecordEditor("時間設定", isDirty: changed, canSave: valid && store.isCurrent, save: save) {
            Section {
                minutes("集中", text: $focus, field: .focus, range: 1...90)
                minutes("休憩", text: $rest, field: .rest, range: 1...30)
                if !valid {
                    Text(TimerIssue.settings.localizedDescription)
                        .font(.subheadline).foregroundStyle(DailyTheme.warm)
                }
            } footer: {
                Text("進行中・一時停止中の区間は変更せず、次に開始する区間から反映します。")
            }
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button(selected == .focus ? "次へ" : "完了") { selected = selected == .focus ? .rest : nil }
                }
            }
        }
    }

    private func minutes(_ title: String, text: Binding<String>, field: Field, range: ClosedRange<Int>) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(title)（\(range.lowerBound)〜\(range.upperBound)分）").font(.headline)
            RecordActions {
                TextField("\(title)時間（分）", text: text)
                    .keyboardType(.numberPad).textFieldStyle(.roundedBorder)
                    .focused($selected, equals: field)
                    .multilineTextAlignment(.center)
                    .frame(minWidth: 72, maxWidth: 96, minHeight: 44)
                    .accessibilityLabel("\(title)時間、分")
                    .accessibilityIdentifier(field == .focus ? "pomodoro.focusMinutes" : "pomodoro.breakMinutes")
                Stepper("\(title)時間", value: Binding(
                    get: { Self.value(text.wrappedValue, in: range) ?? range.lowerBound },
                    set: { text.wrappedValue = String($0) }
                ), in: range)
                .labelsHidden().accessibilityLabel("\(title)時間")
                .accessibilityValue("\(text.wrappedValue)分")
            }
        }
    }

    private static func value(_ text: String, in range: ClosedRange<Int>) -> Int? {
        let cleaned = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .applyingTransform(.fullwidthToHalfwidth, reverse: false) ?? text
        guard cleaned.utf8.allSatisfy({ (48...57).contains($0) }),
              let number = Int(cleaned), range.contains(number) else { return nil }
        return number
    }

    private func save() async throws {
        guard let focus = Self.value(focus, in: 1...90), let rest = Self.value(rest, in: 1...30)
        else { throw TimerIssue.settings }
        try await store.edit { try initial.save(focus: focus, rest: rest, in: &$0) }
    }
}
