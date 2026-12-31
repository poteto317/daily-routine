import Foundation

/// Web の defaultWorkoutExercises と共通の永続 ID。初期表示や記録の追加では保存しない。
enum WorkoutExercises {
    static let labels = ["strength": "筋トレ", "running": "ランニング"]
    static let changed = LogIssue("種目が変更または削除されました。最新の一覧から選び直してください。")
    static let defaults: [J] = {
        func define(_ label: String, _ rows: [(String, String)]) -> [J] {
            let epoch: J = "1970-01-01T00:00:00.000Z"
            return rows.map { code, name in
                ["id": .string("workout-default-\(label)-\(code)"), "label": .string(label),
                 "name": .string(name), "createdAt": epoch, "updatedAt": epoch]
            }
        }
        return define("strength", [
            ("bench-press", "ベンチプレス"), ("squat", "スクワット"), ("deadlift", "デッドリフト"),
            ("shoulder-press", "ショルダープレス"), ("chest-press", "チェストプレスマシン"),
            ("pec-fly", "ペックフライマシン"), ("lat-pulldown", "ラットプルダウン"),
            ("seated-row", "シーテッドロー"), ("leg-press", "レッグプレス"),
            ("leg-extension", "レッグエクステンション"), ("leg-curl", "レッグカール"),
            ("abdominal-crunch", "アブドミナルクランチマシン"), ("dumbbell-curl", "ダンベルカール"),
            ("triceps-pushdown", "トライセプスプレスダウン"), ("side-raise", "サイドレイズ"), ("chin-up", "懸垂")
        ]) + define("running", [
            ("running", "ランニング"), ("jogging", "ジョギング"), ("walking", "ウォーキング"),
            ("treadmill", "トレッドミル"), ("exercise-bike", "エアロバイク"), ("elliptical", "クロストレーナー"),
            ("rowing", "ローイングマシン"), ("stair-climber", "ステアクライマー")
        ])
    }()

    private static let ids = Set(defaults.compactMap { $0["id"].string })

    static func isDefault(_ exercise: J) -> Bool {
        ids.contains(exercise["id"].string ?? "")
    }

    static func isValidDefinition(_ item: J) -> Bool {
        labels[item["label"].string ?? ""] != nil
            && item["name"].string?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false
    }

    private static func active(_ item: J) -> Bool {
        item["deleted"] != true && item["id"].string?.isEmpty == false && isValidDefinition(item)
    }

    private static func sameName(_ left: J, _ right: J) -> Bool {
        left["label"] == right["label"] && left["name"] == right["name"]
    }

    private static func activeDefaults(_ stored: [J]) -> [J] {
        var saved: [String: J] = [:]
        for value in stored {
            if let id = value["id"].string { saved[id] = value }
        }
        return defaults.map { saved[$0["id"].string ?? ""] ?? $0 }.filter(active)
    }

    static func merged(_ stored: [J]) -> [J] {
        let custom = stored.filter { !isDefault($0) && active($0) }
        return custom + activeDefaults(stored).filter { initial in
            !custom.contains { sameName(initial, $0) }
        }
    }

    private static func replacing(_ stored: [J], with value: J) -> [J] {
        var rows = stored
        if let index = rows.firstIndex(where: { $0["id"] == value["id"] }) {
            rows[index] = value
        } else {
            rows.append(value)
        }
        return rows
    }

    private static func tombstone(_ exercise: J, now: String) -> J {
        var result = exercise
        result["deleted"] = true
        result["updatedAt"] = .string(now)
        return result
    }

    /// 同名の追加種目に隠れていた初期種目を削除扱いにし、改名・削除で復活させない。
    private static func hideShadowed(_ stored: [J], target: J, now: String) -> [J] {
        var next = stored
        for row in activeDefaults(stored) where row["id"] != target["id"] && sameName(row, target) {
            next = replacing(next, with: tombstone(row, now: now))
        }
        return next
    }

    static func renamed(_ stored: [J], previous: J, renamed: J, now: String) -> [J] {
        replacing(hideShadowed(stored, target: previous, now: now), with: renamed)
    }

    static func removed(_ stored: [J], target: J, now: String) -> [J] {
        let next = hideShadowed(stored, target: target, now: now)
        if isDefault(target) { return replacing(next, with: tombstone(target, now: now)) }
        return next.filter { $0["id"] != target["id"] }
    }

    private static func stored(in data: J) throws -> [J] {
        guard case .array(let rows) = data["workoutExercises"],
              Set(rows.compactMap { $0["id"].string }).count == rows.count else { throw LogIssue.invalid }
        return rows
    }

    static func save(in data: inout J, label: String, name: String, previous: J? = nil, now: Date) throws {
        let rows = try stored(in: data)
        let options = merged(rows)
        let text = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard labels[label] != nil, previous == nil || previous?["label"].string == label else { throw changed }
        guard (1...100).contains(text.utf16.count) else { throw LogIssue("種目名は1〜100文字で入力してください。") }
        guard !options.contains(where: {
            $0["id"] != previous?["id"] && $0["label"].string == label && $0["name"].string == text
        }) else { throw LogIssue("同じ種類に同名の種目があります。") }
        let timestamp = JST.iso(now)
        var updated = previous ?? ["id": .string("workout-exercise-" + UUID().uuidString),
                                   "label": .string(label), "createdAt": .string(timestamp)]
        updated["name"] = .string(text)
        updated["updatedAt"] = .string(timestamp)
        if let previous {
            guard options.contains(previous) else { throw changed }
            guard previous["name"] != updated["name"] else { return }
            data["workoutExercises"] = .array(renamed(rows, previous: previous, renamed: updated, now: timestamp))
        } else {
            data["workoutExercises"] = .array(rows + [updated])
        }
    }

    static func remove(in data: inout J, target: J, now: Date) throws {
        let rows = try stored(in: data)
        guard merged(rows).contains(target) else { throw changed }
        data["workoutExercises"] = .array(removed(rows, target: target, now: JST.iso(now)))
    }
}
