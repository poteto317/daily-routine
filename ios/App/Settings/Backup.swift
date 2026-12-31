import Foundation

/// Web の dataTransferGroups と同じ選択単位。端末専用の記録や同期の管理情報は含めない。
enum BackupGroup: String, CaseIterable, Identifiable {
    case routines, progress, history, settings, records, todoLists, shoppingList, budget, presets

    var id: String { rawValue }
    var label: String {
        switch self {
        case .routines: "ルーティン"
        case .progress: "今日の進捗"
        case .history: "達成カレンダー・統計の全履歴"
        case .settings: "アプリ設定"
        case .records: "日々の記録・作業・運動種目"
        case .todoLists: "Todoリスト・カテゴリ"
        case .shoppingList: "買い物リスト・購入履歴"
        case .budget: "家計簿・収支項目"
        case .presets: "プリセット"
        }
    }

    var keys: [String] {
        switch self {
        case .progress: ["dailyProgress"]
        case .history: ["dailyHistory"]
        case .records:
            ["journalHistory", "weeklyLogHistory", "weightHistory", "workoutRecordHistory", "workoutExercises",
             "mealHistory", "pomodoroHistory", "workSessionHistory", "workTemplates"]
        case .todoLists: ["todoLists", "todoCategories"]
        case .shoppingList: ["shoppingItems"]
        case .budget: ["budgetData", "budgetCategories", "budgetIncomeItems", "budgetExpenseItems"]
        default: [rawValue]
        }
    }
}

struct Backup {
    enum Problem: LocalizedError {
        case missing, invalid, ambiguous, monthlyBudget
        var errorDescription: String? {
            switch self {
            case .missing: "選択した項目のデータがありません。項目とファイルを確認してください。"
            case .invalid: "データに不正な項目があります。記録は変更していません。"
            case .monthlyBudget: "月別の家計簿ファイルは保存用です。全月の支出と全カテゴリが消えるのを防ぐため、設定の「バックアップ」で書き出したファイルを選んでください。"
            case .ambiguous: "新旧のキーに異なる値があるため、取り込みを中止しました。"
            }
        }
    }

    private static func name(_ key: String) -> String {
        switch key {
        case "dailyProgress": "progress"
        case "dailyHistory": "history"
        default: key
        }
    }

    static func export(_ data: J, groups: Set<BackupGroup>) throws -> J {
        guard !groups.isEmpty else { throw Problem.missing }
        var file: J = ["version": "3.0", "exportDate": .string(JST.iso(Date()))]
        for key in groups.flatMap(\.keys) {
            guard let value = data.fields[key] else { throw Problem.invalid }
            if key == "dailyProgress" && value == .null { continue }
            file[name(key)] = value
        }
        return file
    }

    private let incoming: J
    let summary: String

    static func prepare(_ file: J, groups: Set<BackupGroup>, now: Date = Date()) throws -> Backup {
        guard case .object(let fields) = file else { throw Problem.invalid }
        var selected: J = [:]
        var labels = [String]()
        for group in BackupGroup.allCases where groups.contains(group) {
            var count = 0
            for key in group.keys {
                if let current = fields[name(key)], let legacy = fields[key], current != legacy {
                    throw Problem.ambiguous
                }
                guard let value = fields[name(key)] ?? fields[key], value != .null || key == "shoppingItems"
                else { continue }
                selected[key] = value
                count += 1
            }
            if count > 0 { labels.append(group.label + (count < group.keys.count ? "（一部）" : "")) }
        }
        guard !labels.isEmpty else { throw Problem.missing }
        let incoming: J
        do {
            // 受信した項目だけ正規化する。選択外の端末データや原本の UTC 日付には触れない。
            let today = JST.day(now)
            incoming = LogDateMigration.corrected(try SyncPayload.checked(selected, today: today))
            try validate(incoming, today: today)
        } catch { throw Problem.invalid }
        // Web と iOS の月別書き出しには版情報がなく、選択月と参照カテゴリだけが入る。
        // 同じ形の旧ファイルも、他の月を消さずに全件バックアップと判別する手段がない。
        if Set(fields.keys) == ["budgetData", "budgetCategories"],
           incoming["budgetData"].fields.count == 1,
           incoming["budgetData"]["expenses"].fields.count == 1,
           incoming["budgetCategories"] != .null {
            throw Problem.monthlyBudget
        }
        var summary = labels.joined(separator: "、") + "のうち、ファイルにある\(incoming.fields.count)項目を反映します。"
        if incoming["dailyProgress"] != .null && incoming["dailyHistory"] == .null {
            summary += "進捗と同じ日の達成履歴にも反映します。"
        }
        if incoming["budgetData"] != .null {
            summary += "\n全月の支出を置き換えます。ファイルにない月も含め、収録されていない支出は削除されます。"
            if incoming["shoppingItems"] == .null {
                summary += "購入履歴は残りますが、支出との連携が切れることがあります。"
            }
        }
        if incoming["budgetCategories"] != .null {
            summary += "\n全カテゴリを置き換えます。ファイルにないカテゴリは削除されます。"
        }
        return Backup(incoming: incoming, summary: summary)
    }

    func apply(to data: inout J) throws {
        var next = try Payload.merge(local: data, remote: incoming)
        if incoming["todoLists"] != .null || incoming["todoCategories"] != .null { _ = try TodoLists(next) }
        if let day = incoming["dailyProgress"]["date"].string, incoming["dailyHistory"] == .null {
            try Self.recordProgress(&next, day: day)
        }
        try Payload.validate(next)
        // Payload.merge は旧形式の日記も正規化する。選択外のデータは必ず元のままにする。
        var keys = Set(incoming.fields.keys)
        if keys.contains("dailyProgress") { keys.insert("dailyHistory") }
        for key in keys { data[key] = next[key] }
    }

    /// 進捗だけを復元するとき、過去のスナップショットを現在のタイトルや時刻で上書きしない。
    private static func recordProgress(_ data: inout J, day: String) throws {
        var entry = data["dailyHistory"].fields[day] ?? ["date": .string(day)]
        guard entry["date"].string == day else { throw Problem.invalid }
        let rows = try Schedule.rows(data, on: day)
        let weekday = Schedule.dayIndex(day)
        var snapshots = entry["routineSnapshots"].items
        var seen = Set(snapshots.compactMap { $0["id"].string })
        guard seen.count == snapshots.count else { throw Problem.invalid }
        for row in rows where row.day == weekday && seen.insert(row.id).inserted {
            let fields = ["id", "title", "category", "startTime", "groupId", "weeklyGoal"]
            snapshots.append(.object(row.json.fields.filter { fields.contains($0.key) }))
        }
        entry["completedRoutineIds"] = data["dailyProgress"]["completedRoutineIds"]
        entry["routineSnapshots"] = .array(snapshots)
        data["dailyHistory"][day] = entry
    }
}
