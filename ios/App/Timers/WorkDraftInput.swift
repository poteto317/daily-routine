import Foundation
import Observation

/// 別画面が保存した内容と編集中の内容を混ぜない。書き込みに失敗しても比較元を進めない。
@MainActor @Observable
final class WorkDraftInput {
    let id = UUID()
    var form: WorkForm {
        didSet {
            if form == saved {
                failed = nil
                issue = nil
            }
        }
    }
    private(set) var saved: WorkForm
    private(set) var issue: String?
    private var failed: WorkForm?
    @ObservationIgnored private var attempt = UUID()

    init(_ initial: WorkForm) {
        form = initial
        saved = initial
    }

    var needsAutosave: Bool { form != saved && form != failed }

    func receive(_ latest: WorkForm) {
        guard latest != saved else { return }
        if form == saved || form == latest {
            reload(latest)
        } else {
            issue = ProfileError.conflict.localizedDescription
            failed = form
        }
    }

    func reload(_ latest: WorkForm) {
        attempt = UUID()
        saved = latest
        form = latest
        failed = nil
        issue = nil
    }

    /// 画面破棄前に入力を退避してから書き込みを開始する。失敗後の処理からは退避しない。
    @discardableResult
    func flush(for timer: WorkTimer, store: DailyStore) -> Task<Void, Never>? {
        guard store.isCurrent, !timer.running, form != saved,
              let current = try? WorkTimer.read(store.local), current.id == timer.id,
              (try? WorkForm.draft(in: store.local, for: timer.id)) != form else {
            store.workDraft.release(self)
            return nil
        }
        store.workDraft.retain(self, for: timer)
        // ほかの画面が再開済みなら、古い版から書き込まず次に停止したときに復元する。
        guard current == timer else { return nil }
        return Task { await persist(for: timer, store: store) }
    }

    func persist(for timer: WorkTimer, store: DailyStore) async {
        guard store.isCurrent, !timer.running, form != saved else { return }
        let attemptID = UUID()
        attempt = attemptID
        let input = form
        do {
            try await store.editLocal { local in
                guard attemptID == attempt, try WorkTimer.read(local) == timer else { throw ProfileError.conflict }
                try store.workDraft.requireAvailable(for: timer, editor: self)
                try input.saveDraft(in: &local, for: timer.id, replacing: saved)
            }
            guard store.isCurrent, attemptID == attempt else { return }
            saved = input
            issue = nil
            failed = nil
            store.workDraft.saved(input, for: timer, by: self)
        } catch is CancellationError {
            // 編集の続きか画面を離れる際の保存に引き継ぐ。
        } catch {
            guard store.isCurrent, attemptID == attempt, !Task.isCancelled, input == form, form != saved,
                  (try? WorkTimer.read(store.local)) == timer else { return }
            failed = input
            issue = "下書きを保存できません。\(error.localizedDescription)"
        }
    }
}
