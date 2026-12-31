import Foundation
import Observation

/// フォームの行が再利用されても、運動の編集画面を閉じるまで写真と判定結果を保持する。
@MainActor @Observable
final class WorkoutEditing {
    var draft: WorkoutDraft
    @ObservationIgnored private(set) lazy var photo = PhotoFlow { [weak self] in
        self?.draft.beginPhoto()
    }

    init(_ draft: WorkoutDraft) {
        self.draft = draft
    }

    func cancelPhoto() {
        photo.cancel()
        draft.cancelPhoto()
    }

    func select(_ item: J?) {
        photo.cancel()
        draft.select(item)
    }

    func changeLabel(_ label: String) {
        photo.cancel()
        draft.changeLabel(label)
    }

    func save(in store: DailyStore) async throws {
        cancelPhoto()
        let content = draft
        try await store.edit { try content.save(in: &$0, now: Date()) }
    }
}
