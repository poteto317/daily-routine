import Foundation

/// 候補と保存の両方から使う。不正な最終使用時刻を新しい時刻で上書きしない。
struct WorkTemplateIndex {
    private let occurrences: [String: Int]

    init(_ rows: [J]) {
        occurrences = rows.reduce(into: [:]) { counts, row in
            if let id = row["id"].string { counts[id, default: 0] += 1 }
        }
    }

    func validID(of row: J) -> String? {
        guard let id = row["id"].string, !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              occurrences[id] == 1,
              let name = row["name"].string, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              row.fields["lastUsedAt"] == nil || row["lastUsedAt"].string.flatMap(LogDateMigration.instant) != nil
        else { return nil }
        return id
    }
}

/// 作業履歴をテンプレートとまとめて変更する。すべての検査の後で呼び出し元のコピーに反映する。
enum WorkHistory {
    static let durationRange = 0...9_007_199_254_740_991

    static func save(timer: WorkTimer, form: WorkForm, data: inout J, local: inout J, now: Date) throws {
        guard let end = timer.end, try WorkTimer.read(local) == timer else { throw ProfileError.conflict }
        _ = try WorkForm.draft(in: local, for: timer.id)
        guard let at = WorkTimer.milliseconds(now), at >= end else { throw TimerIssue.clock }
        guard !form.title.isEmpty else { throw TimerIssue.name }
        let day = JST.day(now)
        let created = timestamp(at)
        guard case .object(let history) = data["workSessionHistory"],
              case .array(var rows) = history[day] ?? [] else { throw TimerIssue.session }
        guard !history.values.contains(where: { $0.items.contains { $0["id"].string == timer.id } })
        else { throw ProfileError.conflict }
        let templateID = try useTemplate(named: form.title, in: &data, created: created)
        var row: J = [
            "id": .string(timer.id), "createdAt": .string(created), "workTemplateId": .string(templateID),
            "startTime": .string(timestamp(timer.start)),
            "endTime": .string(timestamp(end)),
            "duration": .int(timer.elapsed / 1_000)
        ]
        apply(form, to: &row)
        rows.append(row)
        data["workSessionHistory"][day] = .array(rows)
        WorkTimer.clear(&local)
    }

    static func update(day: String, original: J, form: WorkForm, duration: Int?, data: inout J, now: Date) throws {
        let index = try locate(day: day, original: original, data: data)
        guard !form.title.isEmpty else { throw TimerIssue.name }
        var row = original
        if let duration {
            guard durationRange.contains(duration) else { throw TimerIssue.duration }
            row["duration"] = .int(duration)
        }
        if original["workName"].string != form.title {
            guard let at = WorkTimer.milliseconds(now) else { throw TimerIssue.clock }
            let id = try useTemplate(named: form.title, in: &data, created: timestamp(at))
            row["workTemplateId"] = .string(id)
        }
        apply(form, to: &row)
        data["workSessionHistory"][day].items[index] = row
    }

    static func delete(day: String, original: J, data: inout J) throws {
        let index = try locate(day: day, original: original, data: data)
        data["workSessionHistory"][day].items.remove(at: index)
    }

    private static func locate(day: String, original: J, data: J) throws -> Int {
        guard JST.date(day) != nil, let id = original["id"].string, !id.isEmpty,
              case .array(let rows) = data["workSessionHistory"][day] else { throw ProfileError.conflict }
        let indices = rows.indices.filter { rows[$0]["id"].string == id }
        guard indices.count == 1, let index = indices.first, rows[index] == original,
              !data["workSessionHistory"].fields.contains(where: { key, value in
                  key != day && value.items.contains { $0["id"].string == id }
              })
        else { throw ProfileError.conflict }
        return index
    }

    // ISO8601FormatStyle に小数秒を渡すと 123 ms が 122 ms になることがある。
    private static func timestamp(_ milliseconds: Int) -> String {
        let whole = Date(timeIntervalSince1970: Double(milliseconds / 1_000)).ISO8601Format()
        return String(whole.dropLast()) + String(format: ".%03dZ", milliseconds % 1_000)
    }

    private static func apply(_ form: WorkForm, to row: inout J) {
        row["workName"] = .string(form.title)
        row["mood"] = .string(form.mood.rawValue)
        if form.memo.isEmpty { row.fields.removeValue(forKey: "notes") }
        else { row["notes"] = .string(form.memo) }
    }

    /// getOrCreateWorkTemplate の完全一致と同じ。候補の部分一致や英字の大小無視は適用しない。
    private static func useTemplate(named name: String, in data: inout J, created: String) throws -> String {
        guard case .array(var rows) = data["workTemplates"] else { throw TimerIssue.template }
        if let index = rows.firstIndex(where: { $0["name"].string == name }) {
            guard let id = WorkTemplateIndex(rows).validID(of: rows[index]) else { throw TimerIssue.template }
            rows[index]["lastUsedAt"] = .string(created)
            data["workTemplates"] = .array(rows)
            return id
        }
        let id = "work-template-" + UUID().uuidString
        rows.append(["id": .string(id), "name": .string(name), "createdAt": .string(created),
                     "updatedAt": .string(created), "lastUsedAt": .string(created)])
        data["workTemplates"] = .array(rows)
        return id
    }
}
