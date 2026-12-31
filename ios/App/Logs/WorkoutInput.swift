import Foundation

/// Web の validateWorkoutRecordForm と同じ入力欄。セット数は未指定も許可する。
struct WorkoutInput: Equatable {
    var date: String
    var label: String
    var exerciseId: String
    var weightKg: String
    var reps: String
    var sets: String
    var caloriesBurned: String

    func validated(exercises: [J], original: LogEntry? = nil) throws -> J {
        var record: J = ["label": .string(label), "date": .string(date)]
        if let original, exerciseId.isEmpty, original.text("label") == label, !original.text("exerciseName").isEmpty {
            // 旧記録には exerciseId がない。マスターから消えた種目も当時の名前のまま編集できる。
            record["exerciseName"] = original.value["exerciseName"]
            record.fields["exerciseId"] = original.value.fields["exerciseId"]
        } else {
            guard !exerciseId.isEmpty, let exercise = exercises.first(where: {
                $0["id"].string == exerciseId && $0["label"].string == label && $0["deleted"] != true
            }), let name = exercise["name"].string, !name.isEmpty else {
                throw LogIssue("マシン（種目名）を選択してください。")
            }
            record["exerciseId"] = .string(exerciseId)
            // 同じ種目を選び直しても、記録当時の表示名が現在の改名後の値に置き換わらないようにする。
            if let original, original.text("exerciseId") == exerciseId, !original.text("exerciseName").isEmpty {
                record["exerciseName"] = original.value["exerciseName"]
            } else {
                record["exerciseName"] = .string(name)
            }
        }
        guard JST.date(date) != nil else { throw LogIssue("実在する日付を選んでください。") }
        switch label {
        case "strength":
            record["weightKg"] = .double(try LogNumbers.positive(weightKg, field: "重量"))
            record["reps"] = .double(try LogNumbers.positive(reps, field: "回数"))
            if !sets.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                record["sets"] = .double(try LogNumbers.positive(sets, field: "セット数"))
            }
        case "running":
            record["caloriesBurned"] = .double(try LogNumbers.positive(caloriesBurned, field: "消費カロリー"))
        default: throw LogIssue("運動の種類を選択してください。")
        }
        return record
    }

    /// 旧記録にない項目は補わず、指定された種別と数値を検査する。
    static func validateStored(_ record: J) throws {
        if let label = record.fields["label"], label != "strength" && label != "running" {
            throw LogIssue.invalid
        }
        for key in ["weightKg", "reps", "sets", "caloriesBurned"] {
            if let value = record.fields[key], (value.double ?? 0) <= 0 { throw LogIssue.invalid }
        }
    }

    static func summary(_ record: J) -> String {
        switch record["label"].string {
        case "strength":
            let base = "\(LogNumbers.text(record["weightKg"])) kg × \(LogNumbers.text(record["reps"])) 回"
            let sets = LogNumbers.text(record["sets"])
            return sets.isEmpty ? base : "\(base) × \(sets) セット"
        case "running": return "\(LogNumbers.text(record["caloriesBurned"])) kcal"
        default: return "種別不明"
        }
    }
}
