import SwiftUI

struct PomodoroSettingsEditor: View {
    @Environment(DailyStore.self) private var store
    let initial: Pomodoro.MinuteDraft
    @State private var focus: String
    @State private var rest: String
    @FocusState private var selected: TimeSetting?

    init(initial: Pomodoro.MinuteDraft) {
        self.initial = initial
        _focus = State(initialValue: initial.initialFocus)
        _rest = State(initialValue: initial.initialRest)
    }

    var body: some View {
        let changed = focus != initial.initialFocus || rest != initial.initialRest
        let valid = TimeSetting.focus.parse(focus) != nil && TimeSetting.rest.parse(rest) != nil
        RecordEditor("時間設定", isDirty: changed, canSave: valid && store.isCurrent, save: save) {
            Section {
                minutes("集中", text: $focus, field: .focus)
                minutes("休憩", text: $rest, field: .rest)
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

    private func minutes(_ title: String, text: Binding<String>, field: TimeSetting) -> some View {
        let range = field.range
        return VStack(alignment: .leading, spacing: 8) {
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
                    get: { field.parse(text.wrappedValue) ?? range.lowerBound },
                    set: { text.wrappedValue = String($0) }
                ), in: range)
                .labelsHidden().accessibilityLabel("\(title)時間")
                .accessibilityValue("\(text.wrappedValue)分")
            }
        }
    }

    private func save() async throws {
        guard let focus = TimeSetting.focus.parse(focus), let rest = TimeSetting.rest.parse(rest)
        else { throw TimerIssue.settings }
        try await store.edit { try initial.save(focus: focus, rest: rest, in: &$0) }
    }
}
