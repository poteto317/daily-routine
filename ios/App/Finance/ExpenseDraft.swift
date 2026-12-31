import Foundation

struct ExpenseDraft: Identifiable {
    let id = UUID()
    let original: J?
    private(set) var categories: [J]
    private let initialDate: String
    private let initialAmount: String
    private let initialCategory: String
    var date: String
    var amount: String
    /// nil は選び直し待ち、空文字列は未分類。
    var categoryID: String?

    init(date: String, data: J, original: J? = nil) {
        self.original = original
        categories = Checkout.categories(data)
        initialDate = original?["date"].string ?? date
        initialAmount = original.map { BudgetMoney.text($0["amount"]) } ?? ""
        initialCategory = original?["categoryId"].string ?? ""
        self.date = initialDate
        amount = initialAmount
        categoryID = initialCategory
    }

    var isDirty: Bool { date != initialDate || amount != initialAmount || categoryID != initialCategory }

    var detaches: Bool {
        guard let original, !original["purchaseLinks"].items.isEmpty else { return false }
        return date != initialDate || (original["origin"] == "shopping" &&
                                       Expenses.parseYen(amount) != original["amount"].int)
    }

    mutating func refreshCategories(from data: J) {
        let latest = Checkout.categories(data)
        if let id = categoryID, !id.isEmpty {
            let shown = categories.first { $0["id"].string == id }
            let current = latest.first { $0["id"].string == id }
            if shown?["name"] != current?["name"] || (shown == nil && id != initialCategory) {
                categoryID = nil
            }
        }
        categories = latest
    }

    func issue(today: String) -> String? {
        guard JST.date(date) != nil else { return BudgetError.date.errorDescription }
        guard categoryID != nil else { return BudgetError.category.errorDescription }
        if let original, amount == initialAmount, original["amount"].int == nil { return nil }
        guard let yen = Expenses.parseYen(amount) else { return "金額は 0 円以上の整数で入力してください。" }
        if yen == 0 && date >= today { return BudgetError.zero.errorDescription }
        return nil
    }

    @discardableResult
    mutating func save(in data: inout J, today: String) throws -> J {
        refreshCategories(from: data)
        guard let categoryID else { throw BudgetError.category }
        if let original {
            var patch: J = [:]
            if date != initialDate { patch["date"] = .string(date) }
            if amount != initialAmount {
                guard let yen = Expenses.parseYen(amount) else { throw BudgetError.amount }
                patch["amount"] = .int(yen)
            }
            if categoryID != initialCategory { patch["categoryId"] = categoryID.isEmpty ? .null : .string(categoryID) }
            return try Expenses.update(original, changes: patch, in: &data, today: today)
        }
        guard let yen = Expenses.parseYen(amount) else { throw BudgetError.amount }
        return try Expenses.add(date: date, amount: yen, categoryID: categoryID, to: &data, today: today)
    }
}
