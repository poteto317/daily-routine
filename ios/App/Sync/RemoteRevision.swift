import CryptoKit
import Foundation

enum SyncError: LocalizedError, Equatable {
    case changed, incomplete, malformed, tooLarge, confirmationNeeded

    var errorDescription: String? {
        switch self {
        case .changed: "記録が変更されました。最新の内容を確認し、もう一度操作してください。"
        case .incomplete: "記録の本文か月別の履歴が欠けています。同期を中止しました。"
        case .malformed: "同期データの形式が正しくありません。記録は変更していません。"
        case .tooLarge: "記録の容量が上限を超えています。記録を整理してから再度お試しください。"
        case .confirmationNeeded: "大きなデータの送信には確認が必要です。"
        }
    }
}

/// 同じ API 履歴の再昇格でも、月別の内容は前回同期時と一致するとは限らない。
struct RemoteRevision: Equatable, Sendable {
    let lastModified: Int
    let deviceID: String
    let contentTag: String

    init(lastModified: Int, deviceID: String, data: J) throws {
        guard (0...8_640_000_000_000_000).contains(lastModified),
              !deviceID.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw SyncError.malformed }
        self.lastModified = lastModified
        self.deviceID = deviceID
        self.contentTag = try Self.tag(data)
    }

    static func timestamp(_ value: J) throws -> Int {
        if let number = value.int, (0...8_640_000_000_000_000).contains(number) { return number }
        if let string = value.string {
            let iso = ISO8601DateFormatter()
            iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = iso.date(from: string) ?? ISO8601DateFormatter().date(from: string) {
                let time = (date.timeIntervalSince1970 * 1000).rounded()
                if let milliseconds = Int(exactly: time), (0...8_640_000_000_000_000).contains(milliseconds) {
                    return milliseconds
                }
            }
        }
        throw SyncError.malformed
    }

    static func tag(_ data: J) throws -> String {
        // Firestore の 1.0 と 1（および -0 と 0）は同一。配列順と真偽値・数値の違いは保つ。
        func normalized(_ value: J) -> J {
            switch value {
            case .object(let fields): .object(fields.mapValues(normalized))
            case .array(let list): .array(list.map(normalized))
            case .double(let number): Int(exactly: number).map(J.int) ?? value
            default: value
            }
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return try Data(SHA256.hash(data: encoder.encode(normalized(data)))).base64EncodedString()
    }
}

struct SyncRecord: Equatable, Sendable {
    let revision: RemoteRevision
    let data: J

    init(data: J, lastModified: Int, deviceID: String) throws {
        self.data = try SyncPayload.checked(data)
        revision = try RemoteRevision(lastModified: lastModified, deviceID: deviceID, data: self.data)
    }
}

struct SyncEntry: Identifiable, Equatable, Sendable {
    let id: String
    /// 再昇格や送信結果の照合には、日次記録を補う前の履歴を使う。
    let source: SyncRecord
    let record: SyncRecord
    let months: Set<String>
    /// 同期基準と削除判定は、復元に使う部分的な本文と分けて管理する。
    let effectiveRevision: RemoteRevision

    init(id: String, source: SyncRecord, months: Set<String>, matchingLatest: SyncRecord?) throws {
        self.id = id
        self.source = source
        self.months = months
        effectiveRevision = matchingLatest?.revision ?? source.revision
        // 月を複製しない API 履歴には日次記録だけを補う。端末の進捗・未収録の設定は残す。
        if source.revision.deviceID == "api", source.data.fields["dailyHistory"] == nil,
           let days = matchingLatest?.data.fields["dailyHistory"] {
            var restored = source.data
            restored["dailyHistory"] = days
            record = try SyncRecord(data: restored, lastModified: source.revision.lastModified,
                                    deviceID: source.revision.deviceID)
        } else {
            record = source
        }
    }
}

/// 昇格時に補った版を、履歴の本文を書き換えずに照合する。Web と Android はこの親属性を読まない。
enum SyncPromotion {
    static func metadata(id: String, source: RemoteRevision, result: RemoteRevision) throws -> J {
        guard source.lastModified == result.lastModified, source.deviceID == result.deviceID else {
            throw SyncError.changed
        }
        let contents = try RemoteRevision.tag([.string(source.contentTag), .string(result.contentTag)])
        return try marker(id: id, time: source.lastModified, device: source.deviceID, contents: contents)
    }

    /// API が同じ親に新しい版を書いた場合だけ、以前の昇格情報を無視して通常の比較に戻す。
    /// 記録された時刻だけを改変しても、新しい版と判定しない。
    static func precedesAPIUpdate(_ value: J, id: String, update: Int) throws -> Bool {
        guard let time = value["uploadedAt"].int, time >= 0, time < update,
              let contents = value["contents"].string else { return false }
        return try value == marker(id: id, time: time, device: "api", contents: contents)
    }

    private static func marker(id: String, time: Int, device: String, contents: String) throws -> J {
        let tag = try RemoteRevision.tag([.string(id), .int(time), .string(device), .string(contents)])
        return ["uploadedAt": .int(time), "contents": .string(contents), "tag": .string(tag)]
    }
}

struct SyncHistory: Equatable, Sendable {
    let entries: [SyncEntry]
    let latest: RemoteRevision?

    enum Impact: Equatable { case historyOnly, promote(SyncEntry), clearCloud }

    func impact(of target: SyncEntry) -> Impact {
        guard entries.first == target, latest == target.effectiveRevision else { return .historyOnly }
        if let next = entries.dropFirst().first { return .promote(next) }
        return .clearCloud
    }
}

extension SyncEntry {
    struct Summary {
        let routines: Int
        let expenses: Int
        let todoItems: Int
        let workouts: Int
        let journals: Int
    }

    var summary: Summary {
        let data = record.data
        func count(_ history: J) -> Int { history.fields.values.reduce(0) { $0 + $1.items.count } }
        return Summary(
            routines: data["routines"].items.count,
            expenses: count(data["budgetData"]["expenses"]),
            todoItems: data["todoLists"].items.reduce(0) { $0 + $1["items"].items.count },
            workouts: count(data["workoutRecordHistory"]),
            journals: count(data["journalHistory"])
        )
    }
}
