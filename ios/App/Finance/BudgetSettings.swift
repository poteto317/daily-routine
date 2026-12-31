import SwiftUI

struct BudgetSettings: View {
    @Environment(DailyStore.self) private var store
    @State private var editor: BudgetEntryDraft?
    var showCategories = false

    var body: some View {
        DailyPage(showCategories ? "カテゴリ管理" : "お小遣い設定",
                  systemImage: showCategories ? "tag" : "slider.horizontal.3",
                  subtitle: showCategories ? "支出の分類を追加・変更できます。" :
                    "毎月の収入から固定費と変動費を引いた金額が、全月の予算になります。",
                  tint: DailyTheme.teal) {
            if showCategories {
                entries(.category, icon: "tag")
            } else {
                if let allowance = try? Allowance(store.data) {
                    AllowanceBreakdown(allowance: allowance)
                } else {
                    Label("収支項目の形式を確認してください。合計を計算できません。", systemImage: "exclamationmark.triangle")
                        .foregroundStyle(DailyTheme.warm)
                }
                entries(.income, icon: "arrow.down.left.circle")
                entries(.fixed, icon: "calendar.badge.clock")
                entries(.variable, icon: "cart")
                transfer
            }
        }
        .sheet(item: $editor) { draft in BudgetEntryEditor(draft: draft) }
    }

    private func entries(_ kind: BudgetEntry, icon: String) -> some View {
        let rows = kind.entries(store.data)
        return DailySection(kind.label, systemImage: icon, tint: DailyTheme.teal) {
            if rows.isEmpty {
                Text("\(kind.label)はまだありません。").font(.callout).foregroundStyle(Color.primary.opacity(0.76))
            }
            ForEach(rows.indices, id: \.self) { index in
                let row = rows[index]
                item(row, kind: kind).id(row["id"].string)
                Divider()
            }
            Button(kind.label + "を追加", systemImage: "plus") { editor = BudgetEntryDraft(kind: kind) }
                .buttonStyle(.bordered)
                .controlSize(.large)
                .accessibilityIdentifier("budget.add.\(kind.rawValue)")
        }
    }

    private func item(_ row: J, kind: BudgetEntry) -> some View {
        let name = row["name"].string ?? "名前なし"
        return VStack(alignment: .leading, spacing: 6) {
            if kind == .category {
                Text(verbatim: name).font(.headline)
            } else if let amount = try? BudgetMoney.read(row["amount"], positive: true) {
                BudgetLine(label: name, amount: amount)
            } else {
                Label("金額を確認してください。", systemImage: "exclamationmark.triangle").foregroundStyle(DailyTheme.warm)
            }
            RecordActions {
                Button("編集", systemImage: "pencil") { editor = BudgetEntryDraft(kind: kind, original: row) }
                    .frame(minHeight: 44)
                    .accessibilityLabel("\(name)を編集")
                DeleteRecordButton(name, message: kind == .category ?
                                    "支出は残り、一覧では未分類と表示されます。" :
                                    "全月の予算が変わります。支出履歴は残ります。") {
                    try await store.edit { try BudgetEntry.delete(kind, original: row, in: &$0) }
                }
            }
        }
    }

    private var transfer: some View {
        DailySection("収支項目の JSON", systemImage: "doc.badge.arrow.up") {
            Text("収入・固定費・変動費をまとめて扱います。取り込みは 1 MB まで。家計簿全体のバックアップは設定のデータ管理で行えます。")
                .font(.callout).foregroundStyle(Color.primary.opacity(0.76))
            JSONFileControls(
                name: "\(BudgetFiles.allowanceType)-\(store.today).json",
                context: "budget-allowance-settings", limit: BudgetFiles.allowanceLimit,
                export: { try BudgetFiles.exportAllowance(store.data) },
                prepareImport: { value in
                    let expected = store.data
                    let items = try BudgetFiles.parseAllowance(value)
                    return JSONRestore(items.summary) { data in
                        try items.apply(to: &data, expected: expected)
                    }
                }
            )
        }
    }
}

private struct BudgetEntryDraft: Identifiable {
    let id = UUID()
    let original: J?
    private let initialKind: BudgetEntry
    private let initialAmount: String
    var kind: BudgetEntry
    var name: String
    var amount: String

    init(kind: BudgetEntry, original: J? = nil) {
        self.kind = kind
        self.original = original
        self.initialKind = kind
        name = original?["name"].string ?? ""
        initialAmount = original.map { BudgetMoney.text($0["amount"]) } ?? ""
        amount = initialAmount
    }

    var dirty: Bool {
        name != (original?["name"].string ?? "") || kind != initialKind || amount != initialAmount
    }

    var yen: Int? { Expenses.parseYen(amount, positive: true) }
    var validAmount: Bool {
        kind == .category || yen != nil || (amount == initialAmount && original.map {
            BudgetValidation.isAmount($0["amount"], positive: true)
        } == true)
    }
}

private struct BudgetEntryEditor: View {
    @Environment(DailyStore.self) private var store
    @State var draft: BudgetEntryDraft

    var body: some View {
        let title = draft.kind.label + (draft.original == nil ? "を追加" : "を編集")
        let valid = draft.dirty && !BudgetEntry.trimmed(draft.name).isEmpty && draft.validAmount
        RecordEditor(title, isDirty: draft.dirty, canSave: valid, save: {
            let target = draft
            try await store.edit { data in
                try BudgetEntry.save(target.kind, name: target.name, amount: target.yen, original: target.original, in: &data)
            }
        }) {
            Section {
                if draft.kind.isExpense {
                    Picker("分類", selection: $draft.kind) {
                        Text("固定費").tag(BudgetEntry.fixed)
                        Text("変動費").tag(BudgetEntry.variable)
                    }
                }
                TextField(draft.kind == .category ? "カテゴリ名" : "項目名", text: $draft.name, axis: .vertical)
                    .frame(minHeight: 44)
                    .accessibilityIdentifier("budget.entry.name")
                if draft.kind != .category {
                    BudgetAmountField("月額（円）", text: $draft.amount)
                    if !draft.validAmount && !draft.amount.isEmpty {
                        Text("1 円以上の整数を入力してください。").foregroundStyle(DailyTheme.warm)
                    }
                }
            } footer: {
                if draft.kind != .category {
                    Text("変更はすべての月の予算に反映されます。")
                }
            }
        }
    }
}

struct AllowanceBreakdown: View {
    let allowance: Allowance

    var body: some View {
        DailySection("月に使える金額", systemImage: "wallet.pass", tint: DailyTheme.teal) {
            BudgetLine(label: "収入", amount: allowance.totalIncome)
            BudgetLine(label: "固定費", amount: -allowance.totalFixed)
            BudgetLine(label: "変動費", amount: -allowance.totalVariable)
            Divider()
            BudgetLine(label: "月の予算", amount: allowance.allowance)
                .font(.headline)
                .foregroundStyle(allowance.allowance < 0 ? DailyTheme.warm : DailyTheme.teal)
        }
    }
}

struct BudgetLine: View {
    let label: String
    let amount: Decimal
    var daily = false

    var body: some View {
        let value = BudgetMoney.yen(amount, daily: daily)
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline) {
                Text(verbatim: label).fixedSize()
                Spacer(minLength: 12)
                Text(value).fontWeight(.semibold).fixedSize()
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(verbatim: label)
                Text(value).fontWeight(.semibold)
            }
        }
        .monospacedDigit()
        .accessibilityElement(children: .combine)
    }
}
