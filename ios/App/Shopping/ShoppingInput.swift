import Foundation

enum ShoppingError: LocalizedError {
    case invalid, changed, date, dayChanged, amount, name, days, product, link

    var errorDescription: String? {
        switch self {
        case .invalid: "買い物の記録を読み込めません。内容を確認してください。"
        case .changed: "品目や購入履歴が変わりました。詳細を開き直して確認してください。"
        case .date: "日付を確認してください。購入日は前回の購入日から今日までです。"
        case .dayChanged: "日付が変わりました。購入日と会計を確認してから、もう一度保存してください。"
        case .amount: "金額は 0 円以上の整数で入力するか、空欄にしてください。"
        case .name: "品名を入力してください。"
        case .days: "購入間隔は 1〜3650 日の整数で入力してください。"
        case .product: "製品名を入力してください。"
        case .link: "商品 URL はログイン情報を含まない http または https のアドレスを入力してください。"
        }
    }
}

enum ShoppingInput {
    /// 空欄は JSON の null、不正な入力は nil。Web の trim → NFKC と同じ順番で全角数字を扱う。
    static func parseYen(_ raw: String) -> J? {
        let digits = trim(raw).precomposedStringWithCompatibilityMapping
        if digits.isEmpty { return .null }
        return Expenses.parseYen(digits).map(J.int)
    }

    // Foundation は Web の trim が残す NEL とゼロ幅スペースも取り除く。金額に紛れた場合は拒否する。
    private static let webWhitespace = CharacterSet.whitespacesAndNewlines
        .subtracting(CharacterSet(charactersIn: "\u{85}\u{200B}"))
        .union(CharacterSet(charactersIn: "\u{FEFF}"))

    static func trim(_ raw: String) -> String {
        raw.trimmingCharacters(in: webWhitespace)
    }
}
