import SwiftUI

struct ExpenseEditor: View {
    @Environment(DailyStore.self) private var store
    @State private var draft: ExpenseDraft
    private let saved: (String) -> Void

    init(draft: ExpenseDraft, saved: @escaping (String) -> Void) {
        _draft = State(initialValue: draft)
        self.saved = saved
    }

    var body: some View {
        let issue = draft.issue(today: store.today)
        let editing = draft.original != nil
        RecordEditor(editing ? "支出を編集" : "支出を記録", isDirty: draft.isDirty,
                     canSave: issue == nil && (!editing || draft.isDirty), save: save) {
            Section(header: BudgetFormHeading("日付")) {
                RecordDatePicker(day: $draft.date,
                                 range: (JST.date("0001-01-01") ?? .distantPast)...(JST.date("9999-12-31") ?? .distantFuture))
                if !editing, let report = try? BudgetMonth(store.data, month: String(store.today.prefix(7)), today: store.today),
                   !report.missing.isEmpty {
                    Menu("今月の未入力の日から選ぶ", systemImage: "calendar.badge.plus") {
                        ForEach(report.missing, id: \.self) { date in
                            Button(BudgetDate.label(date)) { draft.date = date }
                        }
                    }
                }
            }
            Section {
                BudgetAmountField("金額（円）", text: $draft.amount)
                if let issue, !draft.amount.isEmpty {
                    Label(issue, systemImage: "exclamationmark.triangle").foregroundStyle(DailyTheme.warm)
                }
                if draft.date < store.today {
                    Button("出費なし（0 円）", systemImage: "leaf") { draft.amount = "0" }
                        .frame(minHeight: 44)
                        .accessibilityIdentifier("budget.zero")
                }
                BudgetCategoryPicker(categories: draft.categories, categoryID: $draft.categoryID)
            } header: {
                BudgetFormHeading("支出")
            } footer: {
                Text("出費なしは、今日より前の日に記録できます。その日は日割り計算の残り日数から外れます。")
                    .foregroundStyle(Color.primary.opacity(0.8))
            }
            if let row = draft.original {
                Section(header: BudgetFormHeading("登録情報")) {
                    LabeledContent("登録元", value: BudgetLabels.origin(row))
                    LabeledContent("追加時刻", value: Expenses.usedTime(row))
                    if draft.detaches {
                        Label("変更すると買い物との関連が解除されます。購入履歴は残ります。", systemImage: "exclamationmark.triangle")
                            .foregroundStyle(DailyTheme.warm)
                    }
                }
            }
        }
        .onChange(of: store.data["budgetCategories"], initial: true) {
            draft.refreshCategories(from: store.data)
        }
    }

    private func save() async throws {
        let date = draft.date
        try await store.edit { data in
            store.refreshClock()
            try draft.save(in: &data, today: store.today)
        }
        saved(date)
    }
}

struct BudgetFormHeading: View {
    let label: String

    init(_ label: String) { self.label = label }

    var body: some View {
        Text(label)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Color.primary)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
    }
}

struct BudgetAmountField: View {
    private let title: String
    @Binding private var text: String
    @FocusState private var focused: Bool

    init(_ title: String, text: Binding<String>) {
        self.title = title
        _text = text
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.subheadline).foregroundStyle(Color.primary.opacity(0.8))
            TextField("例 1500", text: $text)
                .font(.title3.monospacedDigit().weight(.semibold))
                .keyboardType(.numberPad)
                .focused($focused)
                .accessibilityLabel(title)
                .accessibilityIdentifier("budget.amount")
                .frame(minHeight: 44)
                .toolbar {
                    ToolbarItemGroup(placement: .keyboard) {
                        if focused {
                            Spacer()
                            Button("完了") { focused = false }
                        }
                    }
                }
        }
    }
}

struct BudgetCategoryPicker: View {
    let categories: [J]
    @Binding var categoryID: String?

    var body: some View {
        Picker("カテゴリ", selection: $categoryID) {
            if categoryID == nil { Text("選び直してください").tag(String?.none) }
            Text("未分類").tag(String?.some(""))
            if let categoryID, !categoryID.isEmpty, !categories.contains(where: { $0["id"].string == categoryID }) {
                Text("削除済みのカテゴリ").tag(String?.some(categoryID))
            }
            ForEach(categories.indices, id: \.self) { index in
                Text(verbatim: categories[index]["name"].string ?? "").tag(categories[index]["id"].string)
            }
        }
        .accessibilityIdentifier("budget.category")
    }
}

enum BudgetLabels {
    static func origin(_ row: J) -> String {
        switch row["origin"] {
        case "manual": "手入力"
        case "shopping": "買い物リスト"
        case "receipt": "レシート"
        default: "登録元不明"
        }
    }
}

enum BudgetDate {
    static func label(_ day: String, includeMonth: Bool = true) -> String {
        guard let date = JST.date(day) else { return day }
        let parts = JST.calendar.dateComponents([.month, .day, .weekday], from: date)
        let weekday = JST.calendar.shortWeekdaySymbols[(parts.weekday ?? 1) - 1]
        let month = includeMonth ? "\(parts.month ?? 0)月" : ""
        return "\(month)\(parts.day ?? 0)日（\(weekday)）"
    }
}
