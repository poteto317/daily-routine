import Foundation
import Observation

/// 比較中にほかの画面で書き込みや新たな退避があれば、古い確認結果は使わない。
struct WorkDraftConflict: Equatable {
    struct Version: Equatable {
        let id: UUID
        let form: WorkForm
        let issue: String?
        let attached: Bool
    }

    let timer: WorkTimer
    let disk: WorkForm
    let editorID: UUID
    let current: WorkForm
    let currentIssue: String?
    let others: [Version]

    var locked: Bool { others.contains(where: \.attached) }

    var forms: [WorkForm] {
        ([current] + others.map(\.form)).reduce(into: [disk]) { result, form in
            if !result.contains(form) { result.append(form) }
        }
    }
}

/// 退避は DailyStore のセッションに限定し、同じ計測でも編集画面ごとに独立させる。
@MainActor @Observable
final class WorkDraftState {
    // 未保存の入力は再開を挟んでも同じ計測に属する。書き込み時は別途、版まで一致させる。
    private enum Stage { case editing, waiting, recovering }
    private struct Entry {
        let timerID: String
        let input: WorkDraftInput
        var stage: Stage
    }
    private var entries: [Entry] = []

    // 保存開始後、ディスク更新が画面に届くまで別のウィンドウで追加入力させない。
    private var finalizing: [String: UUID] = [:]

    func isFinalizing(_ timer: WorkTimer) -> Bool { finalizing[timer.id] != nil }

    func withFinalization(of timer: WorkTimer, editor: WorkDraftInput,
                          operation: @MainActor () async throws -> Void) async throws {
        guard !isFinalizing(timer) else { throw ProfileError.conflict }
        finalizing[timer.id] = editor.id
        defer { finalizing[timer.id] = nil }
        try await operation()
    }

    func changed(_ input: WorkDraftInput, for timer: WorkTimer) {
        if input.form == input.saved {
            release(input)
        } else if !entries.contains(where: { $0.input === input }) {
            entries.append(Entry(timerID: timer.id, input: input, stage: .editing))
        }
    }

    func editingElsewhere(for timer: WorkTimer, editor: WorkDraftInput) -> Bool {
        !timer.running && entries.contains {
            $0.timerID == timer.id && $0.stage == .editing && $0.input !== editor && $0.input.form != $0.input.saved
        }
    }

    func recovery(for timer: WorkTimer) -> WorkDraftInput? {
        entries.first { $0.timerID == timer.id && $0.stage != .editing }?.input
    }

    /// 単一の入力だけを自動復元する。復元中の内容は別の画面から書き換えさせない。
    func take(for timer: WorkTimer) -> WorkDraftInput? {
        guard !timer.running, let first = recovery(for: timer),
              entries.allSatisfy({ $0.timerID != timer.id || ($0.stage == .waiting && $0.input.form == first.form) }),
              let index = entries.firstIndex(where: { $0.input === first }) else { return nil }
        entries[index].stage = .recovering
        entries.removeAll { $0.timerID == timer.id && $0.input !== first }
        return first
    }

    func retain(_ input: WorkDraftInput, for timer: WorkTimer) {
        if let index = entries.firstIndex(where: { $0.input === input }) {
            entries[index].stage = .waiting
        } else {
            entries.append(Entry(timerID: timer.id, input: input, stage: .waiting))
        }
    }

    func release(_ input: WorkDraftInput) {
        entries.removeAll { $0.input === input }
    }

    func saved(_ form: WorkForm, for timer: WorkTimer, by editor: WorkDraftInput) {
        entries.removeAll {
            $0.timerID == timer.id && $0.input.form == form && ($0.stage == .waiting || $0.input === editor)
        }
    }

    func finish(_ timer: WorkTimer) {
        entries.removeAll { $0.timerID == timer.id }
    }

    func clear() {
        entries.removeAll()
        finalizing.removeAll()
    }

    func conflict(for timer: WorkTimer, editor: WorkDraftInput, disk: WorkForm) -> WorkDraftConflict? {
        guard !timer.running else { return nil }
        let others = entries.compactMap { entry -> WorkDraftConflict.Version? in
            guard entry.timerID == timer.id, entry.stage != .editing, entry.input !== editor else { return nil }
            return .init(id: entry.input.id, form: entry.input.form, issue: entry.input.issue,
                         attached: entry.stage == .recovering)
        }
        guard (disk != editor.saved && disk != editor.form) || others.contains(where: { $0.attached || $0.form != editor.form })
        else { return nil }
        return WorkDraftConflict(timer: timer, disk: disk, editorID: editor.id, current: editor.form,
                                 currentIssue: editor.issue, others: others)
    }

    func requireResolved(for timer: WorkTimer, editor: WorkDraftInput, local: J) throws {
        guard !editingElsewhere(for: timer, editor: editor) else { throw ProfileError.conflict }
        try requireAvailable(for: timer, editor: editor)
        let disk = try WorkForm.draft(in: local, for: timer.id)
        guard conflict(for: timer, editor: editor, disk: disk) == nil else { throw ProfileError.conflict }
    }

    func requireAvailable(for timer: WorkTimer, editor: WorkDraftInput) throws {
        if let owner = finalizing[timer.id], owner != editor.id { throw ProfileError.conflict }
        guard !entries.contains(where: { $0.timerID == timer.id && $0.stage == .recovering && $0.input !== editor })
        else { throw ProfileError.conflict }
    }

    func resolve(_ choice: WorkDraftConflict, choosing form: WorkForm,
                 editor: WorkDraftInput, store: DailyStore) async throws {
        guard store.isCurrent, store.workDraft === self else { throw ProfileError.inactive }
        guard !isFinalizing(choice.timer), !choice.locked, choice.forms.contains(form) else { throw ProfileError.conflict }
        let timer = choice.timer
        try await store.editLocal { local in
            guard try WorkTimer.read(local) == timer,
                  try conflict(for: timer, editor: editor, disk: WorkForm.draft(in: local, for: timer.id)) == choice
            else { throw ProfileError.conflict }
            if choice.disk != form { try form.saveDraft(in: &local, for: timer.id, replacing: choice.disk) }
        }
        // 書き込み中に増えた入力や、別の画面が引き継いだ入力を消さない。
        guard store.isCurrent, try WorkTimer.read(store.local) == timer else { return }
        for entry in entries where entry.timerID == timer.id && entry.stage == .waiting {
            if choice.others.contains(where: { $0.id == entry.input.id && $0.form == entry.input.form }) {
                entry.input.reload(form)
                release(entry.input)
            }
        }
        if editor.form == choice.current {
            editor.reload(form)
            release(editor)
        }
    }
}
