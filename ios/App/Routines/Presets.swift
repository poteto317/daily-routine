import Foundation

enum Presets {
    private static let changed = RoutineIssue("プリセットが更新されました。内容を確認してやり直してください。")
    private static let fields: Set<String> = [
        "title", "category", "startTime", "duration", "description", "notificationMinutes"
    ]

    static func list(_ data: J) throws -> [J] {
        var ids = Set<String>()
        guard case .array(let values) = data["presets"], values.allSatisfy({ row in
            guard let id = row["id"].string, !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  row["name"].string != nil else { return false }
            return ids.insert(id).inserted
        }) else { throw RoutineIssue("識別できないプリセットがあります。バックアップを確認してください。") }
        return values
    }

    static func valid(_ row: J) -> Bool {
        guard let title = row["title"].string, !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              Schedule.minutes(Schedule.storedTime(row)) != nil,
              Schedule.durationRange.contains(row["duration"].int ?? 0),
              RoutineCategory(rawValue: row["category"].string ?? "") != nil else { return false }
        if let detail = row.fields["description"], detail.string == nil { return false }
        return Schedule.validNotification(row)
    }

    private struct TemplateKey: Hashable {
        let title: String
        let start: String
    }

    /// Web のプリセットと同じくタイトルと時刻で旧版の重複を除く。
    static func templates(_ preset: J) -> [J] {
        var seen = Set<TemplateKey>()
        return preset["routineTemplates"].items.compactMap { row -> J? in
            let time = Schedule.storedTime(row)
            guard valid(row), seen.insert(TemplateKey(title: row["title"].string ?? "", start: time)).inserted
            else { return nil }
            var normalized = row
            normalized["startTime"] = .string(time)
            return normalized
        }.sorted { ($0["startTime"].string ?? "") < ($1["startTime"].string ?? "") }
    }

    private static func template(_ row: J) -> J {
        .object(row.fields.filter { fields.contains($0.key) })
    }

    static func save(_ data: inout J, on day: String, name: String, detail: String,
                     source: [RoutineRow]?, preset: J? = nil) throws {
        var list = try list(data)
        let now = JST.iso(Date())
        let title = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let description = detail.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else { throw RoutineIssue("名前を入力してください。") }
        var edited = preset ?? ["id": .string("preset-" + UUID().uuidString), "createdAt": .string(now)]
        if let source {
            guard let first = source.first else { throw RoutineIssue("元にする曜日を選んでください。") }
            let current = try Schedule.rows(data, on: day).filter { $0.day == first.day }
            guard current == source, source.allSatisfy({ valid($0.json) }) else {
                throw RoutineIssue("元の予定を確認できません。画面を開き直してください。")
            }
            edited["routineTemplates"] = .array(source.sorted { $0.start < $1.start }.map { template($0.json) })
        }
        guard !templates(edited).isEmpty else { throw RoutineIssue("元にする曜日を選んでください。") }
        edited["name"] = .string(title)
        edited.fields["description"] = description.isEmpty ? nil : .string(description)
        if let preset {
            guard let index = list.firstIndex(of: preset) else { throw changed }
            if edited == preset { return }
            if edited["createdAt"].string == nil { edited["createdAt"] = edited.fields["updatedAt"] ?? .string(now) }
            edited["updatedAt"] = .string(now)
            list[index] = edited
        } else {
            edited["updatedAt"] = .string(now)
            list.append(edited)
        }
        data["presets"] = .array(list)
    }

    static func duplicate(_ data: inout J, preset: J) throws {
        guard try list(data).contains(preset) else { throw changed }
        let now = JST.iso(Date())
        var copy = preset
        copy["id"] = .string("preset-" + UUID().uuidString)
        copy["name"] = .string((preset["name"].string ?? "").trimmingCharacters(in: .whitespacesAndNewlines) + "のコピー")
        copy["createdAt"] = .string(now)
        copy["updatedAt"] = .string(now)
        data["presets"].items.append(copy)
    }

    static func delete(_ data: inout J, preset: J) throws {
        guard let index = try list(data).firstIndex(of: preset) else { throw changed }
        data["presets"].items.remove(at: index)
    }

    static func move(_ data: inout J, expected: [J], from: Int, to: Int) throws {
        var current = try list(data)
        guard current == expected, current.indices.contains(from), current.indices.contains(to) else { throw changed }
        current.insert(current.remove(at: from), at: to)
        data["presets"] = .array(current)
    }

    /// 確認時のプリセットと置換対象の両方を再照合。ほかの曜日には触れない。
    static func apply(_ data: inout J, on day: String, preset: J, days: Set<Int>,
                      expected: [RoutineRow]) throws {
        guard !days.isEmpty, days.isSubset(of: Schedule.dayNames.indices) else {
            throw RoutineIssue("適用先の曜日を選んでください。")
        }
        guard try list(data).contains(preset) else { throw changed }
        let source = templates(preset)
        guard !source.isEmpty, preset["routineTemplates"].items.allSatisfy(valid) else {
            throw RoutineIssue("適用できない予定があります。プリセットを編集してください。")
        }
        let rows = try Schedule.rows(data, on: day)
        guard rows.filter({ days.contains($0.day) }) == expected else { throw RoutineIssue.changed }
        var result = rows.filter { !days.contains($0.day) }
        var order = result.map(\.order).max() ?? -1
        let now = JST.iso(Date())
        for row in source {
            let group = UUID().uuidString
            for index in days.sorted() {
                order += 1
                result.append(.new(template(row), group: group, day: index, order: order, now: now))
            }
        }
        try RoutineProgress.save(&data, on: day, rows: result)
    }
}
