import Foundation
import Observation

/// 1 回の保存を 1 つの履歴にする。切り取りは貼り付けを確定したときだけ履歴に入る。
@MainActor @Observable
final class TodoHistory {
    typealias Change = (inout TodoLists, String) throws -> Void

    private struct Step {
        let before: TodoLists
        let after: TodoLists
    }

    private var past: [Step] = []
    private var future: [Step] = []
    private var session: UUID?
    private(set) var saving = false
    var canUndo: Bool { !saving && !past.isEmpty }
    var canRedo: Bool { !saving && !future.isEmpty }

    private func begin(_ store: DailyStore) throws {
        guard !saving else { throw TodoError.busy }
        guard store.isCurrent, session == nil || session == store.sessionID else { throw ProfileError.inactive }
        session = store.sessionID
        saving = true
    }

    func save(_ store: DailyStore, expected: TodoLists, _ change: Change) async throws {
        try begin(store)
        defer { saving = false }
        var step: Step?
        try await store.edit { data in
            var current = try TodoLists(data)
            guard current == expected else { throw TodoError.changed }
            try change(&current, JST.iso(Date()))
            guard current != expected else { return }
            try current.write(to: &data)
            step = Step(before: expected, after: current)
        }
        if let step {
            if past.count >= 50 { past.removeFirst() }
            past.append(step)
            future.removeAll()
        }
    }

    func undo(_ store: DailyStore) async throws { try await restore(store, undo: true) }
    func redo(_ store: DailyStore) async throws { try await restore(store, undo: false) }

    private func restore(_ store: DailyStore, undo: Bool) async throws {
        try begin(store)
        defer { saving = false }
        guard let step = undo ? past.last : future.last else { return }
        let expected = undo ? step.after : step.before
        let replacement = undo ? step.before : step.after
        try await store.edit { data in
            let current = try TodoLists(data)
            try current.restore(from: expected, to: replacement, in: &data)
        }
        if undo { future.append(past.removeLast()) }
        else { past.append(future.removeLast()) }
    }
}

private extension TodoLists {
    /// 他端末が変更した対象には適用しない。履歴に関係しないリストや別の設定は最新のまま残す。
    func restore(from expected: TodoLists, to replacement: TodoLists, in data: inout J) throws {
        let from = expected.lists.map(\.todoID)
        let to = replacement.lists.map(\.todoID)
        let membershipChanged = from != to
        if membershipChanged || expected.menuOrder != replacement.menuOrder {
            guard lists.map(\.todoID) == from, menuOrder == expected.menuOrder else { throw TodoError.changed }
        }
        if expected.menuOrder != replacement.menuOrder {
            data["settings"].fields["menuOrder"] = replacement.menuOrder.map { .array($0.map(J.string)) }
        }
        if expected.categories != replacement.categories {
            guard categories == expected.categories else { throw TodoError.changed }
            data["todoCategories"] = .array(replacement.categories)
        }

        let old = Dictionary(uniqueKeysWithValues: expected.lists.map { ($0.todoID, $0) })
        let next = Dictionary(uniqueKeysWithValues: replacement.lists.map { ($0.todoID, $0) })
        let latest = Dictionary(uniqueKeysWithValues: lists.map { ($0.todoID, $0) })
        let changed = Set(from + to).filter { old[$0] != next[$0] }
        guard changed.allSatisfy({ latest[$0] == old[$0] }) else { throw TodoError.changed }
        let order = membershipChanged ? to : lists.map(\.todoID)
        data["todoLists"] = .array(try order.map { id in
            guard let row = changed.contains(id) ? next[id] : latest[id] else { throw TodoError.changed }
            return row
        })
    }
}
