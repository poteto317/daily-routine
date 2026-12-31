import Foundation

enum BudgetError: LocalizedError {
    case amount, zero, date, changed, category, receipt, file, empty, name

    var errorDescription: String? {
        switch self {
        case .amount: "金額は 1 円以上の整数で入力してください。"
        case .zero: "出費なし（0 円）は、今日より前の日付だけ記録できます。"
        case .date: "日付を確認してください。"
        case .changed: "同じ日の支出が変わりました。最新の内容を確認してください。"
        case .category: "カテゴリが変わりました。最新の内容を確認して選び直してください。"
        case .receipt: "判定結果を読み取れません。もう一度撮影するか、手入力してください。"
        case .file: "この画面で書き出した収入・固定費・変動費の JSON を選択してください。"
        case .empty: "項目がありません。"
        case .name: "名前を入力してください。"
        }
    }
}

enum Expenses {
    static func parseYen(_ text: String, positive: Bool = false) -> Int? {
        guard !text.isEmpty, text.utf8.allSatisfy({ (48...57).contains($0) }),
              let value = Int(text), !positive || value > 0 else { return nil }
        return BudgetValidation.safeYen(.int(value))
    }

    /// 一度無効になった割当は、手動で日付や金額を元に戻しても復活させない。
    static func reconciled(_ expense: J) -> J {
        guard case let .array(links) = expense["purchaseLinks"] else { return expense }
        let sameDay = links.filter { $0["date"] == expense["date"] }
        let detached = expense["origin"] == "shopping" &&
            (sameDay.count != 1 || sameDay.first?["amount"] != expense["amount"])
        guard detached || sameDay.count != links.count else { return expense }
        var result = expense
        if detached { result["origin"] = "manual" }
        result.fields["purchaseLinks"] = detached || sameDay.isEmpty ? nil : .array(sameDay)
        return result
    }

    static func make(date: String, amount: Int, origin: String, categoryID: String, now: Date) -> J {
        var result: J = [
            "id": .string("expense-" + UUID().uuidString), "date": .string(date), "amount": .int(amount),
            "origin": .string(origin), "createdAt": .string(JST.iso(now)), "usedTime": .string(clock(now)),
        ]
        if !categoryID.isEmpty { result["categoryId"] = .string(categoryID) }
        return result
    }

    @discardableResult
    static func add(date: String, amount: Int, categoryID: String = "", to data: inout J,
                    today: String, now: Date = Date()) throws -> J {
        try BudgetValidation.validateLedger(data["budgetData"])
        try check(amount: amount, date: date, today: today)
        try checkCategory(categoryID, in: data)
        let result = make(date: date, amount: amount, origin: "manual", categoryID: categoryID, now: now)
        data["budgetData"]["expenses"][String(date.prefix(7))].items.append(result)
        return result
    }

    /// 未指定のフィールド、既定の時刻、削除されたカテゴリへの参照は変更しない。
    @discardableResult
    static func update(_ original: J, changes: J, in data: inout J, today: String) throws -> J {
        let (source, index) = try locate(original, in: data)
        guard case .object(let patch) = changes, Set(patch.keys).isSubset(of: ["date", "amount", "categoryId", "usedTime"])
        else { throw Payload.Invalid() }
        var row = reconciled(original)
        if let field = patch["date"] { row["date"] = field }
        if let field = patch["amount"] {
            guard BudgetValidation.safeYen(field) != nil else { throw BudgetError.amount }
            row["amount"] = field
        }
        guard let date = row["date"].string, JST.date(date) != nil, JST.date(today) != nil else { throw BudgetError.date }
        if let amount = BudgetValidation.safeYen(row["amount"]) {
            try check(amount: amount, date: date, today: today)
        }
        if let category = patch["categoryId"] {
            guard category == .null || category.string != nil else { throw BudgetError.category }
            let id = category.string ?? ""
            if id != original["categoryId"].string { try checkCategory(id, in: data) }
            row.fields["categoryId"] = id.isEmpty ? nil : .string(id)
        }
        if let time = patch["usedTime"] {
            guard let value = time.string,
                  value.isEmpty || value.wholeMatch(of: /([01][0-9]|2[0-3]):[0-5][0-9]/) != nil
            else { throw Payload.Invalid() }
            row["usedTime"] = time
        }
        row = reconciled(row)
        let destination = String(date.prefix(7))
        if source == destination {
            data["budgetData"]["expenses"][source].items[index] = row
        } else {
            data["budgetData"]["expenses"][source].items.remove(at: index)
            data["budgetData"]["expenses"][destination].items.append(row)
        }
        return row
    }

    static func delete(_ original: J, in data: inout J) throws {
        let (month, index) = try locate(original, in: data)
        data["budgetData"]["expenses"][month].items.remove(at: index)
    }

    private static func check(amount: Int, date: String, today: String) throws {
        guard JST.date(date) != nil, JST.date(today) != nil else { throw BudgetError.date }
        guard BudgetValidation.safeYen(.int(amount)) != nil else { throw BudgetError.amount }
        if amount == 0 && date >= today { throw BudgetError.zero }
    }

    private static func checkCategory(_ id: String, in data: J) throws {
        guard id.isEmpty || Checkout.categories(data).contains(where: { $0["id"].string == id })
        else { throw BudgetError.category }
    }

    private static func locate(_ row: J, in data: J) throws -> (String, Int) {
        try BudgetValidation.validateLedger(data["budgetData"])
        guard let date = row["date"].string else { throw BudgetError.date }
        let month = String(date.prefix(7))
        let entries = data["budgetData"]["expenses"][month].items
        guard let index = entries.firstIndex(where: { $0["id"] == row["id"] }),
              entries[index] == row || reconciled(entries[index]) == row else { throw BudgetError.changed }
        return (month, index)
    }

    private static func clock(_ time: Date) -> String {
        let parts = JST.calendar.dateComponents([.hour, .minute], from: time)
        return String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
    }

    private static func created(_ row: J) -> Date? {
        let raw = row["createdAt"].string ?? ""
        return (try? Date(raw, strategy: .iso8601.time(includingFractionalSeconds: true))) ??
            (try? Date(raw, strategy: .iso8601))
    }

    static func usedTime(_ row: J) -> String {
        if let stored = row["usedTime"].string, !stored.isEmpty { return stored }
        return created(row).map(clock) ?? "00:00"
    }

    /// 読み取り時にだけ並べ替える。同じ分なら記録日時、同時刻なら後の登録を優先する。
    static func sorted(_ rows: [J]) -> [J] {
        let keys = rows.enumerated().map { index, row in
            let stamp = created(row)
            let stored = row["usedTime"].string ?? ""
            let time = stored.isEmpty ? stamp.map(clock) ?? "00:00" : stored
            return (row["date"].string ?? "", time, stamp?.timeIntervalSince1970 ?? -.infinity,
                    row["createdAt"].string ?? "", index)
        }
        return keys.sorted(by: >).map { rows[$0.4] }
    }
}

extension JSONValue {
    var expenseID: String { self["id"].string ?? "" }
}
