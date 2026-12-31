import Foundation

struct BudgetMonth {
    let month: String
    let budget: Allowance
    let expenses: [J]
    let totalExpense: Decimal
    let todayExpense: Decimal
    let remaining: Decimal
    let dailyBudget: Decimal
    let dailyRemainingBudget: Decimal
    let unenteredDays: Int
    let isCurrentMonth: Bool
    let missing: [String]

    init(_ data: J, month: String, today: String) throws {
        guard let first = JST.date(month + "-01"), JST.date(today) != nil,
              let days = JST.calendar.range(of: .day, in: .month, for: first) else { throw BudgetError.date }
        try BudgetValidation.validateLedger(data["budgetData"])
        self.month = month
        budget = try Allowance(data)
        isCurrentMonth = month == String(today.prefix(7))
        let rows = data["budgetData"]["expenses"][month].items.map(Expenses.reconciled)
        expenses = Expenses.sorted(rows)
        var total = Decimal.zero
        var onDay = Decimal.zero
        var entered = Set<String>()
        for row in rows {
            guard let date = row["date"].string else { throw BudgetError.date }
            let amount = try BudgetMoney.read(row["amount"])
            total += amount
            if date == today {
                onDay += amount
            } else if date < today || amount != 0 {
                // 昨日以前は出費なしも確定分。未来は金額のある支出だけを日割りの分母から除く。
                entered.insert(date)
            }
        }
        totalExpense = total
        todayExpense = onDay
        remaining = budget.allowance - total
        dailyBudget = max(0, budget.allowance) / Decimal(days.count)
        unenteredDays = isCurrentMonth ? max(0, days.count - entered.count) : 0
        dailyRemainingBudget = unenteredDays == 0 ? 0 : remaining / Decimal(unenteredDays)
        missing = days.map { month + String(format: "-%02d", $0) }.filter { $0 < today && !entered.contains($0) }
    }

    static func shift(_ month: String, by offset: Int) -> String? {
        guard let first = JST.date(month + "-01"),
              let next = JST.calendar.date(byAdding: .month, value: offset, to: first),
              JST.calendar.component(.era, from: next) == 1, JST.calendar.component(.year, from: next) <= 9999
        else { return nil }
        return String(JST.day(next).prefix(7))
    }
}
