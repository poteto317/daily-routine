import Foundation

enum RoutineRecords {
    static func delete(_ data: inout J, on day: String, target: RoutineTarget, whole: Bool = false) throws {
        let rows = try Schedule.rows(data, on: day)
        try target.check(in: rows)
        let ids = Set(target.targets(whole).map(\.id))
        try RoutineProgress.save(&data, on: day, rows: rows.filter { !ids.contains($0.id) })
    }

    static func save(_ draft: RoutineDraft, in data: inout J, on day: String,
                     editing target: RoutineTarget? = nil, whole: Bool = false) throws {
        let rows = try Schedule.rows(data, on: day)
        try target?.check(in: rows)
        let targets = target?.targets(whole) ?? []
        let ids = Set(targets.map(\.id))
        let others = rows.filter { !ids.contains($0.id) }
        if let problem = draft.problem(in: others, group: target?.row.group) { throw RoutineIssue(problem) }

        let now = JST.iso(Date())
        let group = target?.row.group ?? UUID().uuidString
        let oldGoal = target?.row.json["weeklyGoal"]
        let start = target?.row.goal == draft.goal ? oldGoal?["startedAt"].string ?? now : now
        func applyGoal(_ fields: J) -> J {
            var result = fields
            if let goal = draft.goal {
                result["weeklyGoal"]["targetPerWeek"] = .int(goal)
                result["weeklyGoal"]["startedAt"] = .string(start)
            } else {
                result.fields.removeValue(forKey: "weeklyGoal")
            }
            return result
        }
        func updated(_ source: RoutineRow, _ fields: J) -> RoutineRow {
            guard source.json != fields else { return source }
            var row = RoutineRow(json: fields)
            row.json["updatedAt"] = .string(now)
            return row
        }

        // 既存の ID と作成日時は同じ曜日を優先し、移動した分だけ余った ID を使う。
        var moved = targets.filter { !draft.days.contains($0.day) }.makeIterator()
        var order = rows.map(\.order).max() ?? -1
        var replacements: [String: RoutineRow] = [:]
        var additions: [RoutineRow] = []
        for chosen in draft.days.sorted() {
            let source = targets.first { $0.day == chosen } ?? moved.next()
            var fields = applyGoal(try draft.applying(to: source?.json ?? [:]))
            if let source {
                fields["daysOfWeek"] = [.int(chosen)]
                replacements[source.id] = updated(source, fields)
            } else {
                order += 1
                additions.append(.new(fields, group: group, day: chosen, order: order, now: now))
            }
        }
        let kept = rows.compactMap { row -> RoutineRow? in
            if ids.contains(row.id) { return replacements[row.id] }
            if row.group == group { return updated(row, applyGoal(row.json)) }
            return row
        }
        guard kept + additions != rows else { return }
        try RoutineProgress.save(&data, on: day, rows: kept + additions)
    }

    /// Web と同じく移動区間を先頭の時刻から詰め、非表示の曜日やカテゴリは元の位置に残す。
    static func move(_ data: inout J, on day: String, rows source: [RoutineRow], from: Int, to: Int) throws {
        let rows = try Schedule.rows(data, on: day)
        let current = Dictionary(uniqueKeysWithValues: rows.map { ($0.id, $0) })
        let ids = Set(source.map(\.id))
        guard source.indices.contains(from), source.indices.contains(to),
              ids.count == source.count, Set(source.map(\.day)).count == 1 else { throw RoutineIssue.changed }
        guard zip(source, source.dropFirst()).allSatisfy({ $0.start <= $1.start }) else {
            throw RoutineIssue("編集モードで開始時刻順の予定を並べ替えてください。")
        }
        var moving = try source.map { previous -> RoutineRow in
            guard let row = current[previous.id], row.day == previous.day, row.duration == previous.duration,
                  row.start == previous.start else { throw RoutineIssue.changed }
            return row
        }
        guard from != to else { return }
        let range = min(from, to)...max(from, to)
        guard var minute = Schedule.minutes(moving[range.lowerBound].start) else { throw RoutineIssue.malformed }
        let now = JST.iso(Date())
        moving.insert(moving.remove(at: from), at: to)
        for index in range {
            guard minute < Schedule.minutesPerDay else { throw RoutineIssue("開始時刻が翌日になるため移動できません。") }
            let start = Schedule.clock(minute)
            if start != moving[index].start {
                moving[index].json["startTime"] = .string(start)
                moving[index].json["updatedAt"] = .string(now)
            }
            minute += moving[index].duration
        }
        var replacements = moving.makeIterator()
        let result = rows.enumerated().map { offset, original in
            var row = ids.contains(original.id) ? replacements.next() ?? original : original
            row.json["sortOrder"] = .int(offset)
            return row
        }
        let values = result.map(\.json)
        for row in moving {
            if let conflict = Schedule.conflicts(values, days: [row.day], start: row.start,
                                                 duration: row.duration, excluding: [row.id]).first {
                let title = conflict.routine["title"].string ?? "別の予定"
                throw RoutineIssue("「\(title)」と重なるため移動できません。")
            }
        }
        try RoutineProgress.save(&data, on: day, rows: result)
    }
}
