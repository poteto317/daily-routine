import Foundation

extension Backup {
    /// SyncPayload.checked で各型、買い物の購入日・重複、全月の支出・購入リンクを確認した後に呼ぶ。
    static func validate(_ incoming: J, today: String) throws {
        let data = try Payload.merge(local: Payload.empty, remote: incoming)
        if incoming["routines"] != .null {
            guard data["routines"].items.allSatisfy({ row in
                guard Schedule.validNotification(row) else { return false }
                if case .array = row["daysOfWeek"] { return true }
                guard row.fields["daysOfWeek"] == nil, case .array(let sets) = row["sets"] else { return false }
                return sets.allSatisfy { ["weekday", "weekend", "holiday"].contains($0.string ?? "") }
            })
            else { throw Problem.invalid }
            _ = try Schedule.rows(data, on: today)
        }
        for day in data["dailyHistory"].fields.values {
            if let snapshots = day.fields["routineSnapshots"] {
                _ = try InsightHistory.snapshotRows(snapshots)
            }
        }
        if incoming["settings"] != .null {
            let settings = data["settings"]
            guard let theme = settings["theme"].string, ["light", "dark", "auto"].contains(theme),
                  let action = settings["swipeAction"].string, ["edit", "delete"].contains(action),
                  settings["visibleFeatures"].fields.values.allSatisfy({ $0.bool != nil }),
                  TimeSetting.allCases.allSatisfy({ $0.range.contains(settings[$0.rawValue].int ?? -1) })
            else { throw Problem.invalid }
            _ = try TrainSettings(data)
        }
        _ = try TodoLists(data)
        for preset in try Presets.list(data) {
            guard case .array(let templates) = preset["routineTemplates"], templates.allSatisfy(Presets.valid)
            else { throw Problem.invalid }
        }
        for kind: LogKind in [.journal, .meal, .weekly, .weight, .workout] {
            let history = DailyRecords.history(kind, in: data)
            // 日付補正後に、編集・削除の対象が同じ日付と ID で一意に決まることを確認する。
            // ID のない初期版の日記も、同日に 1 件だけなら従来どおり扱える。
            if kind == .meal {
                for entry in history.entries { try MealDraft.validateStored(entry) }
            }
            if kind == .workout {
                for entry in history.entries { try WorkoutInput.validateStored(entry.value) }
            }
            var seen = Set<String>()
            guard history.invalidDays.isEmpty, history.entries.allSatisfy({ seen.insert($0.rowKey).inserted })
            else { throw Problem.invalid }
        }
        let work = WorkBook(data)
        guard work.invalidDays.isEmpty, !work.hasInvalidTemplates else { throw Problem.invalid }
        for day in data["pomodoroHistory"].fields.keys {
            guard JST.date(day) != nil else { throw Problem.invalid }
            _ = try Pomodoro.count(on: day, in: data)
        }
        for key in ["budgetCategories", "budgetIncomeItems", "budgetExpenseItems", "workoutExercises"] {
            var seen = Set<String>()
            for row in data[key].items {
                guard let id = row["id"].string, !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                      seen.insert(id).inserted, row["name"].string != nil else { throw Problem.invalid }
                if key == "workoutExercises", !WorkoutExercises.isValidDefinition(row) {
                    throw Problem.invalid
                }
                if key == "budgetExpenseItems", !["fixed", "variable"].contains(row["kind"].string ?? "") {
                    throw Problem.invalid
                }
            }
        }
    }
}
