import Foundation

/// Web 旧版の UTC キーを修復する。未受信のローカル項目や同期元の版は対象外。
enum LogDateMigration {
    static func corrected(_ incoming: J) -> J {
        var result = incoming
        if case .object(var weights) = incoming["weightHistory"] {
            // 移動先は翌日だけ。新しい日から処理すれば、連鎖の先が埋まっていても上書きしない。
            for day in weights.keys.sorted(by: >) {
                guard var record = weights[day], let next = destination(day, record),
                      weights[next] == nil || weights[next] == .null else { continue }
                record["date"] = .string(next)
                weights[next] = record
                weights[day] = nil
            }
            result["weightHistory"] = .object(weights)
        }
        if case .object(var meals) = incoming["mealHistory"] {
            for day in meals.keys.sorted(by: >) {
                guard case .array(let records) = meals[day], !records.isEmpty else { continue }
                var remaining: [J] = []
                var moved: [String: [J]] = [:]
                for var record in records {
                    guard let next = destination(day, record) else {
                        remaining.append(record)
                        continue
                    }
                    switch meals[next] {
                    case nil, .null, .array:
                        record["date"] = .string(next)
                        moved[next, default: []].append(record)
                    default:
                        remaining.append(record)
                    }
                }
                guard !moved.isEmpty else { continue }
                meals[day] = remaining.isEmpty ? nil : .array(remaining)
                for (next, rows) in moved {
                    meals[next] = .array((meals[next]?.items ?? []) + rows)
                }
            }
            result["mealHistory"] = .object(meals)
        }
        return result
    }

    private static func destination(_ key: String, _ record: J) -> String? {
        guard let text = record["createdAt"].string, let created = instant(text),
              String(JST.iso(created).prefix(10)) == key else { return nil }
        let corrected = JST.day(created)
        return corrected != key && JST.date(corrected) != nil ? corrected : nil
    }

    static func instant(_ text: String) -> Date? {
        // ISO8601FormatStyle 単体では末尾の余分な文字や 15:99 の繰り上がりを許容する。
        guard text.wholeMatch(of: #/[0-9]{4}-[0-9]{2}-[0-9]{2}T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]{1,9})?(?:Z|[+-](?:[01][0-9]|2[0-3]):?[0-5][0-9])/#) != nil,
              JST.date(String(text.prefix(10))) != nil else { return nil }
        let style = Date.ISO8601FormatStyle(includingFractionalSeconds: text.contains("."))
        return try? style.parse(text)
    }
}
