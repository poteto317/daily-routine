import Foundation

struct WorkoutDraft {
    let original: LogEntry?
    var input: WorkoutInput
    private(set) var selected: J?
    private var manualSelection: J?
    private(set) var generation = UUID()
    private(set) var candidates: [J]?

    init(original: LogEntry?, today: String) {
        self.original = original
        input = WorkoutInput(
            date: original?.day ?? today, label: original?.text("label") ?? "strength", exerciseId: "",
            weightKg: LogNumbers.text(original?.value["weightKg"] ?? .null),
            reps: LogNumbers.text(original?.value["reps"] ?? .null),
            sets: original == nil ? "1" : LogNumbers.text(original?.value["sets"] ?? .null),
            caloriesBurned: LogNumbers.text(original?.value["caloriesBurned"] ?? .null)
        )
    }

    /// 判定中の入力欄は同じままにし、前の写真が自動選択した種目だけを手動選択に戻す。
    mutating func beginPhoto() {
        if candidates?.count == 1 {
            selected = manualSelection
            input.exerciseId = manualSelection?["id"].string ?? ""
        }
        candidates = nil
    }

    mutating func cancelPhoto() {
        generation = UUID()
        candidates = nil
    }

    mutating func select(_ exercise: J?) {
        cancelPhoto()
        manualSelection = exercise
        selected = exercise
        input.exerciseId = exercise?["id"].string ?? ""
    }

    mutating func changeLabel(_ label: String) {
        guard original == nil else { return }
        select(nil)
        input.label = label
    }

    mutating func identify(_ response: J, sent: [J], current: [J], generation: UUID) throws {
        guard generation == self.generation else { return }
        let matches = try WorkoutPhoto.candidates(response, sent: sent, current: current.filter {
            $0["label"].string == input.label
        })
        candidates = matches
        if matches.count == 1, let item = matches.first {
            selected = item
            input.exerciseId = item["id"].string ?? ""
        }
    }

    func save(in data: inout J, now: Date) throws {
        let exercises = WorkoutExercises.merged(data["workoutExercises"].items)
        if let selected {
            let matching = exercises.filter { $0["id"] == selected["id"] }
            guard matching == [selected], selected["id"].string == input.exerciseId else {
                throw WorkoutExercises.changed
            }
        } else if !input.exerciseId.isEmpty {
            throw WorkoutExercises.changed
        }
        guard original == nil || original?.text("label") == input.label else { throw LogIssue.changed }
        let updated = try input.validated(exercises: exercises, original: original)
        try DailyRecords.write(.workout, in: &data, day: input.date, original: original, now: now) { record in
            if input.label == "strength" { record.fields["sets"] = updated.fields["sets"] }
            record.fields.merge(updated.fields) { _, new in new }
        }
    }
}
