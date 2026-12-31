import Foundation

/// 同期の入口だけで変換する。既知の 21 項目に含まれる未知の属性・欠損した機能を区別する。
enum SyncPayload {
    static func checked(_ source: J, complete: Bool = false, today: String = JST.day(Date())) throws -> J {
        guard case .object(let fields) = source else { throw SyncError.malformed }
        let known = fields.filter { key, value in
            guard Payload.empty.fields[key] != nil else { return false }
            // 旧版の null は欠損と同じ。買い物の null だけは明示的に検査して拒否する。
            // dailyProgress の null は現行の本文にも含まれるため版の比較に残す。
            return complete || value != .null || key == "shoppingItems" || key == "dailyProgress"
        }
        guard !known.isEmpty, !complete || known.count == Payload.empty.fields.count else { throw SyncError.incomplete }
        // 部分データの検査に使う既定値は、受信データにも比較用の本文にも加えない。
        let data = try Payload.normalized(.object(Payload.empty.fields.merging(known) { _, incoming in incoming }))
        try validateNested(data, today: today)
        let result: J = .object(data.fields.filter { known[$0.key] != nil })
        try validateFirestore(result)
        return result
    }

    /// SDK に直接渡せない配列の配列・予約名などは、書き込み開始前に拒否する。
    static func validateFirestore(_ value: J, depth: Int = 0) throws {
        switch value {
        case .object(let fields):
            guard depth <= 20 else { throw SyncError.malformed }
            for (name, child) in fields {
                guard name.utf8.count <= 1_500, !(name.hasPrefix("__") && name.hasSuffix("__")) else {
                    throw SyncError.malformed
                }
                try validateFirestore(child, depth: depth + 1)
            }
        case .array(let items):
            guard depth <= 20 else { throw SyncError.malformed }
            for item in items {
                if case .array = item { throw SyncError.malformed }
                try validateFirestore(item, depth: depth + 1)
            }
        case .double(let value) where !value.isFinite: throw SyncError.malformed
        default: break
        }
    }

    private static func validateNested(_ data: J, today: String) throws {
        // 未来日の進捗は rollDay が編集できないため、同期・履歴・ファイルの確定前に拒否する。
        if data["dailyProgress"] != .null {
            guard let date = data["dailyProgress"]["date"].string, JST.date(date) != nil, date <= today
            else { throw SyncError.malformed }
        }
        for (date, entry) in data["dailyHistory"].fields {
            guard !date.isEmpty, entry["date"].string == date else { throw SyncError.malformed }
            // 旧キーは other に保持する。年月のあるキーで読み戻せない文書を作らない。
            if SyncMonths.key(date) != "other", JST.date(String(date.prefix(10))) == nil { throw SyncError.malformed }
        }
        func objects(_ item: J, _ field: String) throws -> [J] {
            guard let value = item.fields[field] else { return [] }
            guard case .array(let items) = value, items.allSatisfy({ if case .object = $0 { true } else { false } })
            else { throw SyncError.malformed }
            return items
        }
        for item in data["todoLists"].items { _ = try objects(item, "items") }
        for preset in data["presets"].items { _ = try objects(preset, "routineTemplates") }
        for routine in data["routines"].items {
            if let days = routine.fields["daysOfWeek"] {
                guard case .array(let items) = days, items.allSatisfy({ (0...7).contains($0.int ?? -1) })
                else { throw SyncError.malformed }
            }
        }
        try BudgetValidation.validateLedger(data["budgetData"])
        for key in ["budgetIncomeItems", "budgetExpenseItems"] {
            guard data[key].items.allSatisfy({ BudgetValidation.isAmount($0["amount"], positive: true) })
            else { throw SyncError.malformed }
        }
        guard ShoppingValidation.isShoppingList(data["shoppingItems"], today: today)
        else { throw SyncError.malformed }
    }
}
