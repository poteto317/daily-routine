import Foundation

enum LogNumbers {
    static func positive(_ input: String, field: String, allowZero: Bool = false) throws -> Double {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines).precomposedStringWithCompatibilityMapping
        guard text.wholeMatch(of: #/[+]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/#) != nil,
              let value = Double(text), value.isFinite, value > 0 || (allowZero && value == 0) else {
            let range = allowZero ? "0以上の" : "0より大きい"
            throw LogIssue("\(field)は\(range)数値で入力してください。")
        }
        return value
    }

    static func text(_ value: J) -> String {
        if let integer = value.int { return String(integer) }
        guard let number = value.double else { return "" }
        return String(number)
    }

    static func setNotes(_ notes: String, in record: inout J) {
        let trimmed = notes.trimmingCharacters(in: .whitespacesAndNewlines)
        record.fields["notes"] = trimmed.isEmpty ? nil : .string(trimmed)
    }
}
