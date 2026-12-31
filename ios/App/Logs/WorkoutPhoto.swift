import Foundation

enum WorkoutPhoto {
    /// Web の matchWorkoutExercises と同じく最初に見つかった ID に対応させ、応答順を保つ。
    static func matches(_ exercises: [J], ids: [String]) -> [J] {
        var byID: [String: J] = [:]
        for exercise in exercises {
            if let id = exercise["id"].string, byID[id] == nil { byID[id] = exercise }
        }
        return ids.compactMap { byID[$0] }
    }

    /// identifyWorkoutExercise の応答に含まれる候補だけを送信時の ID と名前で再確認する。
    static func candidates(_ response: J, sent: [J], current: [J]) throws -> [J] {
        guard case .array(let values) = response["exerciseIds"], values.allSatisfy({ $0.string != nil }) else {
            throw LogIssue("写真の判定結果を読み取れませんでした。")
        }
        var seen: Set<String> = []
        let ids = values.compactMap(\.string).filter { seen.insert($0).inserted }
        let answer = matches(sent, ids: ids)
        var result: [J] = []
        for row in answer {
            let candidates = current.filter { $0["id"] == row["id"] && $0["deleted"] != true }
            guard candidates.count == 1, let exercise = candidates.first,
                  exercise["name"] == row["name"] else { throw WorkoutExercises.changed }
            result.append(exercise)
            if result.count == 5 { break }
        }
        return result
    }
}
