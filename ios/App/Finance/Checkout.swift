import Foundation

/// 買い物とレシートの両画面で、同じ候補と同じ検証規則を使う。
enum Checkout {
    enum Mode { case purchase, receipt }

    struct Day {
        let date: String
        let expenses: [J]
        let categories: [J]
        let names: [String: String]

        func category(_ id: String) -> String? {
            categories.first { $0["id"].string == id }?["name"].string
        }

        func linkedExpense(_ purchase: J) -> J? {
            guard purchase["budget"] == "posted", purchase["date"].string == date else { return nil }
            return expenses.first { row in
                (row["origin"] != "shopping" || row["amount"] == purchase["amount"]) &&
                    row["purchaseLinks"].items.contains {
                        $0["purchaseId"] == purchase["id"] && $0["amount"] == purchase["amount"]
                    }
            }
        }
    }

    struct Match {
        let candidates: [J]
        /// nil は判断待ち。空配列は別会計または候補なし。
        let suggested: [String]?
    }

    struct Review {
        enum Intent: Equatable {
            case post(Mode, Int)
            case adjust(J, Int?)
        }

        let day: Day
        let intent: Intent?
        let ids: [String]
        let categoryID: String

        init(day: Day, ids: [String], categoryID: String = "", intent: Intent? = nil) {
            self.day = day
            self.intent = intent
            self.ids = ids
            self.categoryID = categoryID
        }

        func confirmed(_ data: J, excluding purchaseID: String? = nil) throws -> Day {
            let linked = try BudgetValidation.validateLedger(data["budgetData"])
            if let purchaseID, linked.contains(purchaseID) { throw BudgetError.changed }
            let latest = try readDay(data, date: day.date)
            guard latest.expenses == day.expenses else { throw BudgetError.changed }
            return latest
        }

        func selected(_ mode: Mode, amount: Int, in data: J, excluding purchaseID: String? = nil) throws -> [J] {
            guard (1...BudgetValidation.maximum).contains(amount) else { throw BudgetError.amount }
            if let intent, intent != .post(mode, amount) { throw BudgetError.changed }
            let latest = try confirmed(data, excluding: purchaseID)
            let wanted = Set(ids)
            let rows = matchExpenses(mode, day: latest.expenses, amount: amount).candidates.filter {
                wanted.contains($0["id"].string ?? "")
            }
            guard rows.count == ids.count, rows.filter({ $0["origin"] != "shopping" }).count <= 1
            else { throw BudgetError.changed }
            if mode == .receipt || rows.isEmpty, !categoryID.isEmpty {
                guard let name = day.category(categoryID), latest.category(categoryID) == name
                else { throw BudgetError.category }
            }
            for row in rows {
                let id = row["categoryId"].string ?? ""
                guard day.category(id) == latest.category(id) else { throw BudgetError.category }
                let key = row["id"].string ?? ""
                guard day.names[key] == latest.names[key] else { throw BudgetError.changed }
            }
            return rows
        }
    }

    /// ID で一意に特定できるカテゴリだけを送信候補・表示名として使う。
    static func categories(_ data: J) -> [J] {
        let rows = data["budgetCategories"].items
        let byID = Dictionary(grouping: rows) { $0["id"].string ?? "" }
        return rows.filter { row in
            guard let id = row["id"].string, !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  byID[id]?.count == 1, let name = row["name"].string,
                  !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return false }
            return row["createdAt"].string != nil
        }
    }

    static func day(_ data: J, date: String) throws -> Day {
        try BudgetValidation.validateLedger(data["budgetData"])
        return try readDay(data, date: date)
    }

    private static func readDay(_ data: J, date: String) throws -> Day {
        guard JST.date(date) != nil else { throw BudgetError.date }
        let rows = data["budgetData"]["expenses"][String(date.prefix(7))].items
            .filter { $0["date"].string == date }.map(Expenses.reconciled)
        let shopping = rows.filter { $0["origin"] == "shopping" }
        var names = [String: String]()
        if !shopping.isEmpty, ShoppingValidation.isShoppingList(data["shoppingItems"]) {
            var wanted = [String: J]()
            for row in shopping {
                if let id = row["purchaseLinks"].items.first?["purchaseId"].string { wanted[id] = row }
            }
            for item in data["shoppingItems"].items {
                for purchase in item["purchases"].items where purchase["budget"] == "posted" {
                    guard let row = wanted[purchase["id"].string ?? ""], let id = row["id"].string,
                          row["date"] == purchase["date"], row["amount"] == purchase["amount"] else { continue }
                    names[id] = purchase["name"].string
                }
            }
        }
        return Day(date: date, expenses: rows, categories: categories(data), names: names)
    }

    /// 複数品の合計は Int の範囲を超えることがある。値引きによる負の残高も維持する。
    static func remainingYen(_ row: J) -> Decimal? {
        guard let amount = BudgetValidation.safeYen(row["amount"]) else { return nil }
        var total = Decimal(amount)
        for link in row["purchaseLinks"].items {
            guard let yen = BudgetValidation.safeYen(link["amount"]), yen > 0 else { return nil }
            total -= Decimal(yen)
        }
        return total
    }

    static func matchExpenses(_ mode: Mode, day: [J], amount: Int) -> Match {
        guard (1...BudgetValidation.maximum).contains(amount) else { return Match(candidates: [], suggested: nil) }
        let candidates = day.filter { row in
            guard let total = BudgetValidation.safeYen(row["amount"]), total > 0, row["origin"] != "manual"
            else { return false }
            if mode == .receipt {
                return row["origin"] == "shopping"
                    ? row["purchaseLinks"].items.first?["amount"].int == total : total == amount
            }
            guard row["origin"] != "shopping", let left = remainingYen(row), left > 0 else { return false }
            return row["origin"] == "receipt" || left >= Decimal(amount)
        }
        let exact = candidates.compactMap { row -> String? in
            guard row["amount"].int == amount, mode == .receipt || row["purchaseLinks"].items.isEmpty
            else { return nil }
            return row["id"].string
        }
        return Match(candidates: candidates, suggested: exact.count == 1 ? exact : candidates.isEmpty ? [] : nil)
    }

    @discardableResult
    static func applyReceipt(_ review: Review, amount: Int, to data: inout J, now: Date = Date()) throws -> J {
        let date = review.day.date
        guard ReceiptDraft.validDate(date) else { throw BudgetError.date }
        let selected = try review.selected(.receipt, amount: amount, in: data)
        let base = selected.first { $0["origin"] != "shopping" } ?? selected.first
        var receipt = base ?? Expenses.make(date: date, amount: amount, origin: "receipt", categoryID: "", now: now)
        receipt["amount"] = .int(amount)
        receipt["origin"] = "receipt"
        receipt["purchaseLinks"] = .array(selected.flatMap { $0["purchaseLinks"].items })
        receipt.fields["categoryId"] = review.categoryID.isEmpty ? nil : .string(review.categoryID)
        replace(selected, with: receipt, date: date, in: &data)
        return receipt
    }

    /// 既存の会計を再利用するときは、元の位置と未選択の支出を維持する。
    static func replace(_ selected: [J], with next: J?, date: String, in data: inout J) {
        let month = String(date.prefix(7))
        let ids = Set(selected.compactMap { $0["id"].string })
        var rows = data["budgetData"]["expenses"][month].items.compactMap { row -> J? in
            guard ids.contains(row["id"].string ?? "") else { return row }
            return next?["id"] == row["id"] ? next : nil
        }
        if let next, !ids.contains(next["id"].string ?? "") { rows.append(next) }
        data["budgetData"]["expenses"][month] = .array(rows)
    }
}
