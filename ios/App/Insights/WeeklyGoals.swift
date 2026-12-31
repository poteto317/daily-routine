import Foundation

private struct GoalDefinition {
    let title: String
    let target: Int
    let first: Date

    init?(_ row: RoutineRow) {
        guard let target = row.goal, (1...7).contains(target),
              let text = row.json["weeklyGoal"]["startedAt"].string,
              let date = JST.date(text) ?? (try? Date(text, strategy: .iso8601))
                ?? (try? Date(text, strategy: .iso8601.time(includingFractionalSeconds: true)))
        else { return nil }
        self.target = target
        self.title = row.title
        first = InsightPeriod.monday(JST.calendar.startOfDay(for: date))
    }

    func progress(id: String, counts: [Date: Int], selected: Date, present: Date) -> GoalProgress {
        let end = min(selected, present)
        // 記録のある週の間に未達週があれば連続達成を区切る。
        let achieved = counts.keys.filter { $0 >= first && $0 <= end && counts[$0, default: 0] >= target }.sorted()
        var running = 0
        var longest = 0
        var expected: Date?
        for week in achieved {
            running = week == expected ? running + 1 : 1
            longest = max(longest, running)
            expected = JST.calendar.date(byAdding: .day, value: 7, to: week)
        }
        let continues = achieved.last == end || (end == present && expected == end)
        return GoalProgress(id: id, title: title, target: target, completed: counts[selected] ?? 0,
                            current: continues ? running : 0, longest: longest)
    }
}

extension InsightHistory {
    func goals(for selected: Date, days: [InsightDay]) throws -> [GoalProgress] {
        let present = InsightPeriod.monday(now)
        var definitions = [String: GoalDefinition]()
        var currentGroups = [String: String]()
        for row in routines {
            currentGroups[row.id] = row.group
            if let definition = GoalDefinition(row), definition.first <= selected {
                definitions[row.group] = definition
            }
        }
        // 当週は削除・解除を優先し、過去週はその週に最後に記録された目標を使う。
        if selected < present {
            for day in days {
                for row in day.entries {
                    if let definition = GoalDefinition(row) { definitions[row.group] = definition }
                }
            }
        }
        guard !definitions.isEmpty else { return [] }
        var totals = [String: [Date: Int]]()
        func count(week: Date, entries: [RoutineRow], checked: Set<String>) {
            var counted = Set<String>()
            for row in entries where checked.contains(row.id) {
                let group = row.json["groupId"].string ?? currentGroups[row.id] ?? row.id
                if definitions[group] != nil, counted.insert(group).inserted {
                    totals[group, default: [:]][week, default: 0] += 1
                }
            }
        }
        for day in days where !day.isFuture {
            count(week: selected, entries: day.entries, checked: day.checked)
        }
        // 週を遡るループは使わず、必要な履歴だけを一度走査する。
        let start = JST.day(selected)
        for key in data["dailyHistory"].fields.keys where key < start && key <= today {
            guard let date = JST.date(key) else { continue }
            let checked = completed(on: key)
            if !checked.isEmpty {
                count(week: InsightPeriod.monday(date), entries: try plans(on: key), checked: checked)
            }
        }
        if selected > present, data["dailyHistory"].fields[today] == nil {
            count(week: present, entries: try plans(on: today), checked: completed(on: today))
        }

        return definitions.map { id, definition in
            definition.progress(id: id, counts: totals[id] ?? [:], selected: selected, present: present)
        }.sorted {
            let order = $0.title.compare($1.title, locale: Locale(identifier: "ja_JP"))
            return order == .orderedSame ? $0.id < $1.id : order == .orderedAscending
        }
    }
}
