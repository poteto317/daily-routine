import Foundation

enum BudgetFiles {
    static let allowanceLimit = 1024 * 1024
    static let allowanceType = "daily-routine-budget-allowance"

    /// 表示順に並べ替える前の保存済み支出と、参照されているカテゴリだけを書き出す。
    static func exportMonth(_ data: J, month: String) throws -> J {
        guard JST.date(month + "-01") != nil else { throw BudgetError.date }
        try BudgetValidation.validateLedger(data["budgetData"])
        let rows = data["budgetData"]["expenses"][month].items.map(Expenses.reconciled)
        guard !rows.isEmpty else { throw BudgetError.empty }
        let referenced = Set(rows.compactMap { $0["categoryId"].string })
        let categories = data["budgetCategories"].items.filter { referenced.contains($0["id"].string ?? "") }
        return ["budgetData": ["expenses": [month: .array(rows)]], "budgetCategories": .array(categories)]
    }

    static func exportAllowance(_ data: J, now: Date = Date()) throws -> J {
        _ = try Allowance(data)
        return ["type": .string(allowanceType), "version": 1, "exportDate": .string(JST.iso(now)),
                "incomeItems": data["budgetIncomeItems"], "expenseItems": data["budgetExpenseItems"]]
    }

    struct Items {
        let incomeItems: [J]
        let expenseItems: [J]

        var summary: String {
            let fixed = expenseItems.filter { $0["kind"] == "fixed" }.count
            return "収入 \(incomeItems.count) 件、固定費 \(fixed) 件、変動費 \(expenseItems.count - fixed) 件を読み込み、現在の収支項目をすべて置き換えます。支出履歴とカテゴリは残ります。"
        }

        func apply(to data: inout J, expected: J) throws {
            for key in ["budgetIncomeItems", "budgetExpenseItems"] {
                guard data[key] == expected[key] else { throw ProfileError.conflict }
            }
            data["budgetIncomeItems"] = .array(incomeItems)
            data["budgetExpenseItems"] = .array(expenseItems)
        }
    }

    static func parseAllowance(_ file: J, now: Date = Date()) throws -> Items {
        guard file["type"].string == allowanceType, file["version"] == 1 else { throw BudgetError.file }
        let income = try parse(file["incomeItems"], kind: .income, now: now)
        let expenses = try parse(file["expenseItems"], kind: .fixed, now: now)
        guard !income.isEmpty || !expenses.isEmpty else { throw BudgetError.empty }
        return Items(incomeItems: income, expenseItems: expenses)
    }

    /// 専用ファイルだけは許可された属性に限定し、同じ配列内の重複 ID を 2 件目から補う。
    private static func parse(_ value: J, kind: BudgetEntry, now: Date) throws -> [J] {
        guard case .array(let rows) = value else { throw BudgetError.file }
        var seen = Set<String>()
        let createdAt = JST.iso(now)
        return try rows.map { row in
            guard let name = row["name"].string.map(BudgetEntry.trimmed), !name.isEmpty,
                  (try? BudgetMoney.read(row["amount"], positive: true)) != nil else { throw BudgetError.file }
            var id = row["id"].string ?? ""
            if id.isEmpty || seen.contains(id) { id = kind.prefix + "-" + UUID().uuidString }
            seen.insert(id)
            let created = row["createdAt"].string ?? ""
            var parsed: J = [
                "id": .string(id), "createdAt": .string(created.isEmpty ? createdAt : created),
                "name": .string(name), "amount": row["amount"],
            ]
            if kind.isExpense {
                guard row["kind"] == "fixed" || row["kind"] == "variable" else { throw BudgetError.file }
                parsed["kind"] = row["kind"]
            }
            return parsed
        }
    }
}
