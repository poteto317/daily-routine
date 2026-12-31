import SwiftUI

struct BudgetView: View {
    @Environment(DailyStore.self) private var store
    @State private var pickedMonth: String?
    @State private var draft: ExpenseDraft?
    @State private var scanning = false
    private var month: String { pickedMonth ?? String(store.today.prefix(7)) }

    var body: some View {
        DailyPage("家計簿", systemImage: "wallet.pass.fill", tint: DailyTheme.teal) {
            BudgetMonthControl(pickedMonth: $pickedMonth, today: store.today)
            if let report = try? BudgetMonth(store.data, month: month, today: store.today) {
                BudgetBalance(report: report)
                actions(report)
                if report.isCurrentMonth, !report.missing.isEmpty {
                    MissingExpenseDays(dates: report.missing) { day in draft = ExpenseDraft(date: day, data: store.data) }
                }
                expenseList(report)
                BudgetMonthlyExport(report: report)
            } else {
                BudgetUnavailable()
            }
        }
        .sheet(item: $draft) { item in ExpenseEditor(draft: item, saved: showDate) }
        .sheet(isPresented: $scanning) { ReceiptView(saved: showDate) }
    }

    private func showDate(_ date: String) {
        let selection = String(date.prefix(7))
        pickedMonth = selection == String(store.today.prefix(7)) ? nil : selection
    }

    private func actions(_ report: BudgetMonth) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            RecordActions {
                Button("支出を記録", systemImage: "plus") {
                    store.refreshClock()
                    let day = month == String(store.today.prefix(7)) ? store.today : month + "-01"
                    draft = ExpenseDraft(date: day, data: store.data)
                }
                .dailyProminent()
                .accessibilityIdentifier("budget.add")
                if PhotoRequest.denial(for: store) == nil {
                    Button("レシートから登録", systemImage: "doc.viewfinder") { scanning = true }
                        .buttonStyle(.bordered)
                        .accessibilityIdentifier("budget.receipt")
                }
            }
            if let reason = PhotoRequest.denial(for: store) {
                Label(store.isLocalOnly ? "端末版ではレシートの AI 読み取りを利用できません。" : reason.localizedDescription,
                      systemImage: "icloud.slash")
                    .font(.footnote).foregroundStyle(Color.primary.opacity(0.76))
            }
            RecordActions {
                NavigationLink { BudgetSummaryView(initialMonth: report.month) } label: {
                    Label("月次サマリー", systemImage: "chart.bar").labelStyle(BudgetShortcutStyle())
                }
                NavigationLink { BudgetSettings() } label: {
                    Label("お小遣い設定", systemImage: "slider.horizontal.3").labelStyle(BudgetShortcutStyle())
                }
                NavigationLink { BudgetSettings(showCategories: true) } label: {
                    Label("カテゴリ管理", systemImage: "tag").labelStyle(BudgetShortcutStyle())
                }
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(DailyTheme.blue)
        }
    }

    private func expenseList(_ report: BudgetMonth) -> some View {
        let names = Dictionary(uniqueKeysWithValues: Checkout.categories(store.data).compactMap { row -> (String, String)? in
            guard let id = row["id"].string, let name = row["name"].string else { return nil }
            return (id, name)
        })
        return DailySection("支出一覧（\(report.expenses.count)件）", systemImage: "list.bullet", tint: DailyTheme.teal) {
            if report.expenses.isEmpty {
                Text("この月の支出はまだありません。「支出を記録」から追加できます。")
                    .font(.callout).foregroundStyle(Color.primary.opacity(0.76))
            } else {
                LazyVStack(alignment: .leading, spacing: 12) {
                    ForEach(report.expenses, id: \.expenseID) { row in
                        ExpenseRow(row: row, category: names[row["categoryId"].string ?? ""] ?? "未分類") {
                            draft = ExpenseDraft(date: store.today, data: store.data, original: row)
                        }
                        if row.expenseID != report.expenses.last?.expenseID { Divider() }
                    }
                }
            }
        }
    }
}

private struct BudgetShortcutStyle: LabelStyle {
    @Environment(\.dynamicTypeSize) private var size

    func makeBody(configuration: Configuration) -> some View {
        let layout = size.isAccessibilitySize ? AnyLayout(HStackLayout(spacing: 10)) : AnyLayout(VStackLayout(spacing: 6))
        layout {
            configuration.icon.font(.headline)
            configuration.title.fixedSize(horizontal: false, vertical: true)
        }
        .frame(minHeight: 48)
        .padding(.horizontal, 4)
        .contentShape(Rectangle())
    }
}

private struct ExpenseRow: View {
    @Environment(DailyStore.self) private var store
    let row: J
    let category: String
    let edit: () -> Void

    var body: some View {
        let amount = (try? BudgetMoney.read(row["amount"])) ?? 0
        let date = BudgetDate.label(row["date"].string ?? "")
        let count = row["purchaseLinks"].items.count
        let target = "\(date)の\(category) \(BudgetMoney.yen(amount))"
        VStack(alignment: .leading, spacing: 5) {
            BudgetLine(label: amount == 0 ? "出費なし" : category, amount: amount).font(.headline)
            Text("\(date)　\(Expenses.usedTime(row)) 追加")
                .font(.subheadline).foregroundStyle(Color.primary.opacity(0.76))
            let origin = BudgetLabels.origin(row)
            Text(count == 0 ? origin : "\(origin) · 関連する購入 \(count) 件")
                .font(.caption).foregroundStyle(Color.primary.opacity(0.76))
            RecordActions {
                Button("編集", systemImage: "pencil", action: edit)
                    .accessibilityLabel("\(target)を編集")
                    .frame(minHeight: 44)
                DeleteRecordButton(target, message: count > 0 ?
                                    "支出を削除しても、購入履歴 \(count) 件は残ります。関連は解除されます。" :
                                    "この操作は取り消せません。") {
                    try await store.edit { try Expenses.delete(row, in: &$0) }
                }
            }
        }
    }
}

private struct MissingExpenseDays: View {
    let dates: [String]
    let select: (String) -> Void
    @ScaledMetric private var cellWidth: CGFloat = 112

    var body: some View {
        DailySection("未入力の日（\(dates.count)日）", systemImage: "calendar.badge.plus", tint: DailyTheme.warm) {
            Text("昨日までの記録がない日です。日付を選ぶと、支出や出費なしを記録できます。")
                .font(.callout).foregroundStyle(Color.primary.opacity(0.76))
            LazyVGrid(columns: [GridItem(.adaptive(minimum: min(cellWidth, 220)), spacing: 8)], spacing: 8) {
                ForEach(dates, id: \.self) { date in
                    Button { select(date) } label: {
                        Text(BudgetDate.label(date, includeMonth: false))
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .background(DailyTheme.warm.opacity(0.10), in: .rect(cornerRadius: 12))
                    }
                    .tint(DailyTheme.warm)
                    .accessibilityLabel("\(BudgetDate.label(date))の支出を記録")
                    .accessibilityIdentifier("budget.missing.\(date)")
                }
            }
        }
    }
}
