import Foundation

/// 新規入力は整数円。旧 Web 版の小数を含む記録は丸めず、金額の合計には Decimal を使う。
enum BudgetMoney {
    static func read(_ value: J, positive: Bool = false) throws -> Decimal {
        if let yen = BudgetValidation.safeYen(value), !positive || yen > 0 { return Decimal(yen) }
        guard BudgetValidation.isAmount(value, positive: positive), let number = value.double,
              let exact = Decimal(string: String(number), locale: Locale(identifier: "en_US_POSIX")),
              !exact.isNaN, NSDecimalNumber(decimal: exact).doubleValue == number else { throw Payload.Invalid() }
        return exact
    }

    static func text(_ value: J) -> String {
        if let yen = BudgetValidation.safeYen(value) { return String(yen) }
        guard let number = try? read(value) else { return "" }
        return NSDecimalNumber(decimal: number).stringValue
    }

    static func yen(_ value: Decimal, daily: Bool = false) -> String {
        let digits = daily ? 0 : max(0, -value.exponent)
        return value.formatted(.number.locale(Locale(identifier: "ja_JP"))
            .precision(.fractionLength(0...digits)).rounded(rule: .toNearestOrAwayFromZero)) + " 円"
    }
}

/// 収支項目は全月共通。月額のコピーは作らず、直近の収支設定から計算する。
struct Allowance {
    let totalIncome: Decimal
    let totalFixed: Decimal
    let totalVariable: Decimal
    var allowance: Decimal { totalIncome - totalFixed - totalVariable }

    init(_ data: J) throws {
        guard case .array(let income) = data["budgetIncomeItems"],
              case .array(let expenses) = data["budgetExpenseItems"] else { throw Payload.Invalid() }
        totalIncome = try income.reduce(Decimal.zero) { try $0 + BudgetMoney.read($1["amount"], positive: true) }
        var fixed = Decimal.zero
        var variable = Decimal.zero
        for item in expenses {
            let amount = try BudgetMoney.read(item["amount"], positive: true)
            switch item["kind"] {
            case "fixed": fixed += amount
            case "variable": variable += amount
            default: throw Payload.Invalid()
            }
        }
        totalFixed = fixed
        totalVariable = variable
    }
}

enum BudgetEntry: String, CaseIterable, Identifiable {
    case category, income, fixed, variable

    var id: String { rawValue }
    var isExpense: Bool { self == .fixed || self == .variable }
    var label: String {
        switch self {
        case .category: "カテゴリ"
        case .income: "収入"
        case .fixed: "固定費"
        case .variable: "変動費"
        }
    }
    var key: String {
        switch self {
        case .category: "budgetCategories"
        case .income: "budgetIncomeItems"
        case .fixed, .variable: "budgetExpenseItems"
        }
    }
    var prefix: String {
        switch self {
        case .category: "budget-category"
        case .income: "budget-income-item"
        case .fixed, .variable: "budget-expense-item"
        }
    }

    func entries(_ data: J) -> [J] {
        data[key].items.filter { !isExpense || $0["kind"].string == rawValue }
    }

    static func trimmed(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines.union(CharacterSet(charactersIn: "\u{FEFF}")))
    }

    @discardableResult
    static func save(_ kind: Self, name: String, amount: Int? = nil, original: J? = nil,
                     in data: inout J, now: Date = Date()) throws -> J {
        let label = trimmed(name)
        guard !label.isEmpty else { throw BudgetError.name }
        guard case .array(var rows) = data[kind.key] else { throw Payload.Invalid() }
        var row = original ?? ["id": .string(kind.prefix + "-" + UUID().uuidString), "createdAt": .string(JST.iso(now))]
        if original?["name"].string != name { row["name"] = .string(label) }
        if kind != .category {
            if let amount {
                guard (1...BudgetValidation.maximum).contains(amount) else { throw BudgetError.amount }
                row["amount"] = .int(amount)
            } else if !BudgetValidation.isAmount(row["amount"], positive: true) { throw BudgetError.amount }
        }
        if kind.isExpense { row["kind"] = .string(kind.rawValue) }
        if let original {
            let index = try index(of: original, in: rows)
            rows[index] = row
        } else {
            rows.append(row)
        }
        data[kind.key] = .array(rows)
        return row
    }

    static func delete(_ kind: Self, original: J, in data: inout J) throws {
        guard !kind.isExpense || original["kind"].string == kind.rawValue else { throw ProfileError.conflict }
        let index = try index(of: original, in: data[kind.key].items)
        // 削除済みカテゴリへの参照は過去の支出に残す。
        data[kind.key].items.remove(at: index)
    }

    private static func index(of row: J, in rows: [J]) throws -> Int {
        let positions = rows.indices.filter { rows[$0]["id"] == row["id"] }
        guard row["id"].string != nil, positions.count == 1, let index = positions.first,
              rows[index] == row else { throw ProfileError.conflict }
        return index
    }
}
