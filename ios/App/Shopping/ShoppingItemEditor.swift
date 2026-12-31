import SwiftUI

struct ShoppingItemEditor: View {
    @Environment(DailyStore.self) private var store
    @State private var draft: ShoppingItemDraft
    private let initial: ShoppingItemDraft
    private let saved: (J) -> Void

    init(draft: ShoppingItemDraft, saved: @escaping (J) -> Void) {
        initial = draft
        _draft = State(initialValue: draft)
        self.saved = saved
    }

    var body: some View {
        let changed = draft != initial
        let title = draft.original == nil ? "品目を追加" : "品目を編集"
        RecordEditor(title, isDirty: changed, canSave: changed && draft.issue(today: store.today) == nil, save: save) {
            Section {
                ShoppingField(title: "品名", hint: "例　牛乳、洗濯用洗剤", text: $draft.name, identifier: "shopping.name")
                if !draft.name.isEmpty, ShoppingInput.trim(draft.name).isEmpty { ShoppingIssue(issue: .name) }
                Picker("買い方", selection: $draft.kind) {
                    ForEach(ShoppingKind.allCases, id: \.self) { kind in
                        Text(kind.title).tag(kind)
                    }
                }
                .pickerStyle(.inline)
                .accessibilityIdentifier("shopping.kind")
                if draft.kind == .wish {
                    Label("保存後に製品ごとの購入先や予定価格を比較できます。", systemImage: "rectangle.split.2x1")
                        .font(.callout)
                        .foregroundStyle(DailyTheme.teal)
                }
            }
            if draft.kind == .recurring { schedule }
            Section {
                ShoppingField(title: "メモ（任意）", hint: "数量やサイズなど", text: $draft.note,
                              identifier: "shopping.note", multiline: true)
            }
        }
    }

    private var schedule: some View {
        Section {
            ShoppingField(title: "購入間隔（日）", hint: "1〜3650", text: $draft.interval,
                          identifier: "shopping.interval", keyboard: .numberPad)
            if draft.issue(today: store.today) == .days {
                ShoppingIssue(issue: .days)
            }
            VStack(alignment: .leading) {
                Text("次回購入日").font(.subheadline).foregroundStyle(Color.primary.opacity(0.80))
                RecordDatePicker("次回購入日", day: Binding(
                    get: { draft.due(today: store.today) ?? store.today },
                    set: { draft.manualDue = $0 }
                ), range: (JST.date("0001-01-01") ?? .distantPast)...(JST.date("9999-12-31") ?? .distantFuture))
                RecordActions {
                    Button {
                        draft.manualDue = store.today
                    } label: {
                        Text("今日").frame(minWidth: 44)
                    }
                    .accessibilityIdentifier("shopping.today")
                    Button("間隔から再計算") { draft.recalculate() }
                        .accessibilityIdentifier("shopping.recalculate")
                }
                .buttonStyle(.bordered)
                .tint(DailyTheme.blue)
                .font(.callout.weight(.medium))
                .padding(.top, 6)
            }
            if draft.issue(today: store.today) == .date {
                Text("次回購入日を選んでください。").foregroundStyle(DailyTheme.warm)
            }
            Toggle("購入間隔を自動調整", isOn: $draft.automatic)
                .tint(DailyTheme.teal)
                .accessibilityIdentifier("shopping.automatic")
        } header: {
            BudgetFormHeading("繰り返しの予定")
        } footer: {
            Text(draft.automatic ? "見送ると間隔が延び、早く買うと短くなります。"
                 : "購入間隔は固定します。見送ると次回購入日だけが延びます。")
                .font(.subheadline).foregroundStyle(Color.primary.opacity(0.80))
        }
    }

    private func save() async throws {
        let input = draft
        store.refreshClock()
        var result: J?
        try await store.edit { result = try input.save(in: &$0, today: store.today) }
        if let result { saved(result) }
    }
}
