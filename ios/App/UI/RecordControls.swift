import SwiftUI

struct RecordDatePicker: View {
    @Binding private var day: String
    private let title: String
    private let range: ClosedRange<Date>

    init(_ title: String = "日付", day: Binding<String>,
         range: ClosedRange<Date> = Date.distantPast...Date.distantFuture) {
        self.title = title
        self._day = day
        self.range = range
    }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 4) {
                step(-1, label: "前の日", symbol: "chevron.left")
                Spacer(minLength: 0)
                picker.fixedSize()
                Spacer(minLength: 0)
                step(1, label: "次の日", symbol: "chevron.right")
            }
            VStack(spacing: 4) {
                picker
                HStack(spacing: 24) {
                    step(-1, label: "前の日", symbol: "chevron.left")
                    step(1, label: "次の日", symbol: "chevron.right")
                }
            }
        }
        .environment(\.calendar, JST.calendar)
        .environment(\.timeZone, JST.calendar.timeZone)
        .environment(\.locale, Locale(identifier: "ja_JP"))
        .buttonStyle(.borderless)
    }

    private var picker: some View {
        DatePicker(title, selection: Binding(
            get: { min(range.upperBound, max(JST.date(day) ?? Date(), range.lowerBound)) },
            set: { day = JST.day($0) }
        ), in: range, displayedComponents: .date)
        .labelsHidden()
        .accessibilityLabel(title)
        .monospacedDigit()
        .frame(minHeight: 44)
    }

    private func step(_ amount: Int, label: String, symbol: String) -> some View {
        let date = JST.date(day).flatMap { JST.calendar.date(byAdding: .day, value: amount, to: $0) }
        return Button {
            if let date, range.contains(date) { day = JST.day(date) }
        } label: {
            Image(systemName: symbol).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .accessibilityLabel(label)
        .disabled(date.map(range.contains) != true)
    }
}

/// 編集の有無だけをこのウィンドウに伝える。別の画面に移った後の通知は無視する。
struct DraftProtection: ViewModifier {
    @Environment(AppNavigation.self) private var navigation: AppNavigation?
    @State private var editor = UUID()
    @State private var page: String?
    let editing: Bool

    func body(content: Content) -> some View {
        content
            .onChange(of: editing, initial: true) {
                guard let navigation else { return }
                let id = page ?? navigation.selection
                page = id
                navigation.protectDraft(editor, page: id, editing: editing)
            }
            .onDisappear {
                if let page { navigation?.protectDraft(editor, page: page, editing: false) }
            }
    }
}

struct RecordEditor<Content: View>: View {
    @Environment(\.dismiss) private var dismiss
    @State private var saving = false
    @State private var discard = false
    @State private var issue: String?
    private let title: String
    private let isDirty: Bool
    private let canSave: Bool
    private let save: @MainActor () async throws -> Void
    private let content: Content

    init(_ title: String, isDirty: Bool = true, canSave: Bool = true,
         save: @escaping @MainActor () async throws -> Void, @ViewBuilder content: () -> Content) {
        self.title = title
        self.isDirty = isDirty
        self.canSave = canSave
        self.save = save
        self.content = content()
    }

    var body: some View {
        NavigationStack {
            Form { content }
                .scrollDismissesKeyboard(.interactively)
                .disabled(saving)
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("戻る") {
                            if isDirty { discard = true } else { dismiss() }
                        }
                        .keyboardShortcut(.cancelAction)
                        .disabled(saving)
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        if saving {
                            ProgressView().accessibilityLabel("保存中")
                        } else {
                            Button("保存", action: submit)
                                .keyboardShortcut("s", modifiers: .command)
                                .disabled(!canSave || discard || issue != nil)
                        }
                    }
                }
                .confirmationDialog("入力した変更を破棄しますか？", isPresented: $discard, titleVisibility: .visible) {
                    Button("破棄して戻る", role: .destructive) { dismiss() }
                    Button("編集を続ける", role: .cancel) {}
                }
                .alert("保存できませんでした", isPresented: .init(get: { issue != nil }, set: {
                    if !$0 { issue = nil }
                })) {
                    Button("編集に戻る", role: .cancel) {}
                } message: {
                    Text(issue ?? "")
                }
        }
        .interactiveDismissDisabled(saving || isDirty)
        .modifier(DraftProtection(editing: saving || isDirty))
    }

    private func submit() {
        guard !saving, canSave, !discard, issue == nil else { return }
        saving = true
        Task {
            defer { saving = false }
            do {
                try await save()
                dismiss()
            } catch {
                issue = (error as? LocalizedError)?.errorDescription ?? "入力内容と端末の空き容量を確認してください。"
            }
        }
    }
}

struct DeleteRecordButton: View {
    @Environment(DailyStore.self) private var store
    @State private var pending: Int?
    @State private var deleting = false
    @State private var issue: String?
    private let target: String
    private let message: String
    private let delete: @MainActor () async throws -> Void

    init(_ target: String, message: String = "この操作は取り消せません。",
         delete: @escaping @MainActor () async throws -> Void) {
        self.target = target
        self.message = message
        self.delete = delete
    }

    var body: some View {
        Button(role: .destructive) {
            guard !deleting, pending == nil else { return }
            pending = store.revision
        } label: {
            if deleting { ProgressView().accessibilityLabel("削除中") }
            else {
                Label("削除", systemImage: "trash")
                    .foregroundStyle(DailyTheme.destructive)
                    .frame(minHeight: 44)
            }
        }
        .buttonStyle(.borderless)
        .disabled(deleting || !store.isCurrent)
        .accessibilityLabel("\(target)を削除")
        .onChange(of: [target, message]) { pending = nil }
        .confirmationDialog("「\(target)」を削除しますか？", isPresented: .init(
            get: { pending != nil }, set: { if !$0 { pending = nil } }
        ), titleVisibility: .visible, presenting: pending) { revision in
            Button("削除する", role: .destructive) {
                guard !deleting else { return }
                deleting = true
                Task {
                    defer { deleting = false }
                    do {
                        guard store.isCurrent, store.revision == revision else { throw ProfileError.conflict }
                        try await delete()
                    } catch {
                        issue = (error as? LocalizedError)?.errorDescription ?? "記録を削除できませんでした。"
                    }
                }
            }
            Button("キャンセル", role: .cancel) {}
        } message: { _ in Text(message) }
        .alert("削除できませんでした", isPresented: .init(get: { issue != nil }, set: {
            if !$0 { issue = nil }
        })) {
            Button("閉じる", role: .cancel) {}
        } message: { Text(issue ?? "") }
    }
}
