import SwiftUI

/// レシート確認と購入フォームの共通部分。日付や金額を変えたら呼び出し側で selection.change を行う。
struct ExpenseMatches: View {
    @Environment(DailyStore.self) private var store
    @Binding var selection: Checkout.Selection

    var body: some View {
        if selection.needsConfirmation {
            Section(header: BudgetFormHeading("家計簿への反映")) {
                Label("同じ日の支出が変わりました。保存する前に、最新の内容を確認してください。",
                      systemImage: "exclamationmark.triangle")
                    .foregroundStyle(DailyTheme.warm)
                    .fixedSize(horizontal: false, vertical: true)
                if selection.needsCategory { categoryPicker }
                refresh
            }
        } else if let purchase = selection.adjustment {
            Section(header: BudgetFormHeading("家計簿への反映")) {
                if let day = selection.day {
                    Text(adjustmentMessage(purchase, day: day))
                } else {
                    unreadable
                }
                refresh
            }
        } else if let amount = selection.amount, amount > 0, JST.date(selection.date) != nil {
            if let day = selection.day {
                if !selection.candidates.isEmpty {
                    Section(header: BudgetFormHeading("同じ日の支出")) {
                        Text(hint).font(.callout)
                        ForEach(Array(selection.candidates.enumerated()), id: \.element.expenseID) { index, row in
                            candidate(row, index: index, day: day)
                        }
                        Button {
                            selection.select(nil)
                        } label: {
                            Label("別の会計として登録", systemImage: selection.ids == [] ? "checkmark.circle.fill" : "circle")
                                .frame(minHeight: 44)
                        }
                        .foregroundStyle(DailyTheme.blue)
                        .accessibilityAddTraits(selection.ids == [] ? .isSelected : [])
                        .accessibilityIdentifier("checkout.separate")
                        if !selection.selected.isEmpty {
                            MatchTotal(mode: selection.mode, selected: selection.selected, amount: amount)
                        } else if selection.ids == nil {
                            Label("支出を選ぶか、別の会計として登録してください。", systemImage: "hand.tap")
                                .font(.callout).foregroundStyle(DailyTheme.warm)
                        }
                    }
                }
                Section(header: BudgetFormHeading("家計簿への反映")) {
                    if selection.needsCategory { categoryPicker }
                    if selection.ids == [] {
                        Text("購入日に \(BudgetMoney.yen(Decimal(amount))) の支出を 1 件追加します。").font(.callout)
                    }
                    refresh
                }
            } else {
                Section(header: BudgetFormHeading("家計簿")) {
                    unreadable
                    refresh
                }
            }
        } else if selection.mode == .receipt {
            Section(header: BudgetFormHeading("カテゴリ")) {
                categoryPicker
            }
        }
    }

    @ViewBuilder private var categoryPicker: some View {
        BudgetCategoryPicker(categories: selection.categories, categoryID: $selection.categoryID)
        if selection.categoryID == nil {
            Text("変更後のカテゴリを選び直してください。").foregroundStyle(DailyTheme.warm)
        }
    }

    private var hint: String {
        if selection.automatic { return "同じ日、同じ金額の 1 件を選びました。別の会計なら変更できます。" }
        return selection.mode == .purchase
            ? "この購入を含む会計があれば選んでください。"
            : "レシートに含まれる買い物を選んでください。登録済みの会計は 1 件まで選べます。"
    }

    private var unreadable: some View {
        Label("家計簿を読み込めません。内容を確認してください。", systemImage: "exclamationmark.triangle")
            .foregroundStyle(DailyTheme.warm)
    }

    private var refresh: some View {
        Button(selection.needsConfirmation ? "最新の支出を確認" : "最新の支出とカテゴリを確認", systemImage: "arrow.clockwise") {
            selection.confirmLatest(store.data)
        }
        .font(.callout)
        .frame(minHeight: 44)
        .foregroundStyle(DailyTheme.blue)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityIdentifier("checkout.confirmLatest")
        .accessibilityHint("現在の支出で候補を選び直します")
    }

    private func adjustmentMessage(_ purchase: J, day: Checkout.Day) -> String {
        guard let expense = day.linkedExpense(purchase) else { return "対応する支出がないため、購入履歴だけを変更します。" }
        guard expense["origin"] == "shopping" else { return "既存の会計に含まれています。家計簿の支払合計は変更しません。" }
        guard let amount = selection.amount, amount > 0 else { return "この購入で登録した家計簿の支出も削除します。" }
        if purchase["amount"].int == amount { return "家計簿に登録済みです。支払合計は変更しません。" }
        return "家計簿の支出も \(BudgetMoney.yen(Decimal(amount))) に訂正します。"
    }

    private func candidate(_ row: J, index: Int, day: Checkout.Day) -> some View {
        let id = row["id"].string ?? ""
        let checked = selection.ids?.contains(id) == true
        let multiple = selection.mode == .receipt
        let blocked = multiple && row["origin"] != "shopping" && !checked &&
            selection.selected.contains { $0["origin"] != "shopping" }
        let title = day.names[id] ?? BudgetLabels.origin(row)
        let category = day.category(row["categoryId"].string ?? "") ?? "未分類"
        let ordinal = selection.candidates.count > 1 ? "　#\(index + 1)" : ""
        return Button {
            selection.select(id)
        } label: {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: multiple ? (checked ? "checkmark.square.fill" : "square") :
                        (checked ? "checkmark.circle.fill" : "circle"))
                    .font(.title3).foregroundStyle(DailyTheme.teal).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    Text(verbatim: title + ordinal).font(.headline)
                    Text(verbatim: category + " · " + Expenses.usedTime(row))
                        .font(.subheadline).foregroundStyle(Color.primary.opacity(0.80))
                    Text(BudgetMoney.yen(Decimal(row["amount"].int ?? 0)))
                        .font(.body.monospacedDigit().weight(.semibold))
                    if !row["purchaseLinks"].items.isEmpty, row["origin"] != "shopping",
                       let left = Checkout.remainingYen(row) {
                        Text("未割当 \(BudgetMoney.yen(left))").font(.subheadline)
                    }
                }
                .foregroundStyle(Color.primary)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.vertical, 6)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(blocked)
        .accessibilityAddTraits(checked ? .isSelected : [])
        .accessibilityIdentifier("checkout.match.\(index)")
        .listRowBackground(checked ? DailyTheme.teal.opacity(0.12) : Color(uiColor: .secondarySystemGroupedBackground))
    }
}

private struct MatchTotal: View {
    let mode: Checkout.Mode
    let selected: [J]
    let amount: Int

    var body: some View {
        let receipt = mode == .receipt
        let total = receipt ? amount : selected.first?["amount"].int ?? 0
        let links = selected.flatMap { $0["purchaseLinks"].items }
        let left = Checkout.remainingYen(["amount": .int(total), "purchaseLinks": .array(links)]) ?? 0
        let balance = left - (receipt ? 0 : Decimal(amount))
        VStack(alignment: .leading, spacing: 6) {
            if balance < 0 {
                Label("品目の合計が \(BudgetMoney.yen(-balance)) 多くなります。", systemImage: "tag")
                    .font(.callout).foregroundStyle(DailyTheme.warm)
            } else if balance > 0 {
                Text("反映後の未割当 \(BudgetMoney.yen(balance))").font(.callout)
            }
            Text("家計簿には \(BudgetMoney.yen(Decimal(total))) の 1 件だけを計上します。")
                .font(.headline).foregroundStyle(DailyTheme.teal)
            if !receipt { Text("登録済みのカテゴリを使います。").font(.callout) }
        }
        .accessibilityElement(children: .combine)
    }
}
