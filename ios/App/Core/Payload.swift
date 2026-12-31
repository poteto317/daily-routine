import Foundation

/// src/features/sync/sync/types.ts の SyncPayload と同じ 21 項目。
enum Payload {
    private static let arrays = [
        "routines", "workTemplates", "workoutExercises", "budgetCategories", "budgetIncomeItems",
        "budgetExpenseItems", "presets", "todoLists", "todoCategories", "shoppingItems",
    ]
    private static let records = ["pomodoroHistory", "weightHistory", "weeklyLogHistory"]
    private static let lists = ["workSessionHistory", "workoutRecordHistory", "journalHistory", "mealHistory"]
    private static let metadata: Set<String> = ["deviceId", "lastModified", "dailyHistoryMonths", "uploadedAt", "updatedAt"]

    static let empty: J = {
        var payload: J = [
            "dailyProgress": .null,
            "budgetData": ["expenses": [:]],
            "settings": [
                "defaultNotificationMinutes": 0, "defaultDurationMinutes": 30,
                "theme": "light", "swipeAction": "delete",
                "pomodoroFocusMinutes": 25, "pomodoroBreakMinutes": 5,
                "trainDelay": ["enabled": false, "monitoredLines": []],
                "visibleFeatures": [
                    "journal": true, "weeklyLog": true, "calendar": true, "statistics": true,
                    "pomodoro": true, "worktracker": true, "weightTracker": true, "workoutTracker": true,
                    "meal": true, "budget": true, "shoppingList": true, "weather": true, "preset": true,
                    "todoLists": true, "syncManagement": true, "testMatrix": true, "accountAdmin": true,
                ],
                "backgroundRefreshIntervalMinutes": 30,
            ],
        ]
        for key in arrays { payload[key] = [] }
        for key in ["dailyHistory"] + records + lists { payload[key] = [:] }
        return payload
    }()

    struct Invalid: LocalizedError {
        var errorDescription: String? { "記録の形式が正しくないため、変更を中止しました。" }
    }

    /// 端末に確定する本文は全項目が必要。旧版の部分データは merge で取り込む。
    static func validate(_ data: J) throws {
        guard case .object(let fields) = data, let progress = fields["dailyProgress"],
              progress == .null || isDay(progress),
              case .object(let days) = data["dailyHistory"], days.values.allSatisfy(isDay),
              case .object(let settings) = data["settings"],
              case .object(let months) = data["budgetData"]["expenses"],
              months.values.allSatisfy(isObjectList) else { throw Invalid() }

        for key in arrays where !isObjectList(data[key]) { throw Invalid() }
        for key in records {
            guard case .object(let entries) = data[key],
                  entries.values.allSatisfy(isObject) else { throw Invalid() }
        }
        for key in lists {
            guard case .object(let entries) = data[key] else { throw Invalid() }
            // ジャーナルの初期版では 1 日に 1 件のオブジェクトを保存していた。
            for value in entries.values where !isObjectList(value) {
                guard key == "journalHistory", isObject(value) else { throw Invalid() }
            }
        }
        for key in ["visibleFeatures", "trainDelay"] {
            if let value = settings[key], !isObject(value) { throw Invalid() }
        }
        if let lines = data["settings"]["trainDelay"].fields["monitoredLines"], !isObjectList(lines) {
            throw Invalid()
        }
    }

    private static func isDay(_ value: J) -> Bool {
        guard value["date"].string != nil, case .array(let ids) = value["completedRoutineIds"],
              ids.allSatisfy({ $0.string != nil }) else { return false }
        guard let snapshots = value.fields["routineSnapshots"] else { return true }
        return isObjectList(snapshots)
    }

    private static func isObject(_ value: J) -> Bool {
        if case .object = value { return true }
        return false
    }

    private static func isObjectList(_ value: J) -> Bool {
        guard case .array(let items) = value else { return false }
        return items.allSatisfy(isObject)
    }

    /// 初期版の日記を追記できる配列にする。記録自身の未知の属性と既存の配列順は保つ。
    static func normalized(_ data: J) throws -> J {
        try validate(data)
        let history = data["journalHistory"].fields
        guard history.values.contains(where: isObject) else { return data }
        var result = data
        result["journalHistory"] = .object(history.mapValues { isObject($0) ? [$0] : $0 })
        return result
    }

    /// 欠損した機能は維持し、明示された空配列・空の履歴はそのまま反映する。
    static func merge(local: J, remote: J) throws -> J {
        try validate(local)
        guard case .object(let incoming) = remote else { throw Invalid() }
        var merged = local
        for (key, value) in incoming where !metadata.contains(key) {
            // Web の syncFieldEntry と同様、旧版の null は端末の値を残す。
            // 買い物だけは明示的な null が不正。将来の未知のキーには null も保持する。
            if value == .null, key != "shoppingItems", empty.fields[key] != nil { continue }
            if key == "settings" {
                guard case .object(let settings) = value else { throw Invalid() }
                for (name, patch) in settings {
                    if name == "trainDelay" || name == "visibleFeatures" {
                        guard case .object(let updates) = patch else { throw Invalid() }
                        merged[key][name].fields.merge(updates) { _, new in new }
                    } else {
                        merged[key][name] = patch
                    }
                }
            } else {
                merged[key] = value
            }
        }
        return try normalized(merged)
    }
}
