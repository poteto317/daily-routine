import Foundation

/// 全ての読み取りと変更計画を同じ Firestore 取引の中で作る。途中の失敗では何も書かない。
struct SyncDocuments {
    private let root: String
    private let read: (String) throws -> J?

    init(uid: String, read: @escaping (String) throws -> J?) throws {
        root = "users/" + (try Self.documentID(uid))
        self.read = read
    }

    static func documentID(_ id: String) throws -> String {
        guard !id.isEmpty, id != ".", id != "..", !id.contains("/"), id.utf8.count <= 1_500,
              !(id.hasPrefix("__") && id.hasSuffix("__")) else { throw SyncError.malformed }
        return id
    }

    private func historyPath(_ id: String) throws -> String {
        root + "/syncSnapshots/" + (try Self.documentID(id))
    }

    private func monthKeys(_ document: J) throws -> [String]? {
        guard let value = document.fields["dailyHistoryMonths"] else { return nil }
        guard case .array(let keys) = value else { throw SyncError.malformed }
        var result = [String]()
        for key in keys {
            guard let id = key.string, id == "other" || JST.date(id + "-01") != nil else { throw SyncError.malformed }
            result.append(try Self.documentID(id))
        }
        guard Set(result).count == result.count else { throw SyncError.malformed }
        return result
    }

    private func hydrate(_ body: J, path: String, months: [String]?, api: Bool = false) throws -> J {
        guard case .object = body else { throw SyncError.incomplete }
        guard let months else { return body }
        if months.isEmpty { _ = try SyncPayload.checked(body) }
        var history = [String: J]()
        var found = 0
        for month in months {
            guard let document = try read(path + "/dailyHistory/" + month) else { continue }
            guard case .object(let entries) = document["entries"], !entries.isEmpty else { throw SyncError.incomplete }
            for (date, day) in entries {
                guard SyncMonths.key(date) == month, history[date] == nil else { throw SyncError.malformed }
                history[date] = day
            }
            found += 1
        }
        var result = body
        // 初期 API は索引だけを保存した。1 か月でも複製済みなら、全月が必要。
        if api && found == 0 && !months.isEmpty {
            result.fields.removeValue(forKey: "dailyHistory")
        } else {
            guard found == months.count else { throw SyncError.incomplete }
            result["dailyHistory"] = .object(history)
        }
        return result
    }

    func latest() throws -> SyncRecord? {
        guard let document = try read(root) else { return nil }
        let data = try hydrate(document, path: root, months: monthKeys(document))
        return try SyncRecord(data: data, lastModified: RemoteRevision.timestamp(document["lastModified"]),
                              deviceID: document["deviceId"].string ?? "")
    }

    func snapshot(_ id: String) throws -> SyncEntry {
        let path = try historyPath(id)
        guard let parent = try read(path) else { throw SyncError.incomplete }
        if let storedID = parent.fields["id"], storedID.string != id { throw SyncError.malformed }
        let deviceID = parent["deviceId"].string ?? ""
        let time = try RemoteRevision.timestamp(parent["uploadedAt"])
        let main = try read(path + "/payload/main")
        let parentMonths = try monthKeys(parent)
        let mainMonths = try main.flatMap(monthKeys)
        // API 版の data.dailyHistoryMonths は最新文書の索引。履歴の索引には使えない。
        let body = main?.fields["data"] ?? parent["data"]
        let data = try hydrate(body, path: path, months: mainMonths ?? parentMonths, api: deviceID == "api")
        let source = try SyncRecord(data: data, lastModified: time, deviceID: deviceID)
        let supplement = try matchingLatest(id: id, source: source, marker: parent.fields["iosPromotion"])
        return try SyncEntry(id: id, source: source, months: Set((parentMonths ?? []) + (mainMonths ?? [])),
                             matchingLatest: supplement)
    }

    private func matchingLatest(id: String, source: SyncRecord, marker: J?) throws -> SyncRecord? {
        let revision = source.revision
        let partialAPI = revision.deviceID == "api" && source.data.fields["dailyHistory"] == nil
        guard marker != nil || partialAPI, let current = try read(root),
              current["deviceId"].string == revision.deviceID,
              try RemoteRevision.timestamp(current["lastModified"]) == revision.lastModified,
              let active = try latest() else { return nil }
        if let marker {
            let expected = try SyncPromotion.metadata(id: id, source: revision, result: active.revision)
            if marker == expected { return active }
            guard partialAPI, try SyncPromotion.precedesAPIUpdate(marker, id: id, update: revision.lastModified)
            else { return nil }
        }
        guard partialAPI, source.data.fields.allSatisfy({ active.data.fields[$0.key] == $0.value })
        else { return nil }
        return active
    }

    func history(ids: [String]) throws -> SyncHistory {
        guard Set(ids).count == ids.count else { throw SyncError.malformed }
        let entries = try ids.map(snapshot).sorted {
            let left = $0.record.revision.lastModified
            let right = $1.record.revision.lastModified
            return left == right ? $0.id > $1.id : left > right
        }
        return try SyncHistory(entries: entries, latest: latest()?.revision)
    }

    func upload(_ upload: SyncUpload, ids: [String], now: Int, allowLarge: Bool = false) throws -> SyncBatch {
        let current = try history(ids: ids)
        guard current.latest == upload.expected, try read(historyPath(upload.id)) == nil else { throw SyncError.changed }
        let newest = max(current.latest?.lastModified ?? 0, current.entries.first?.record.revision.lastModified ?? 0)
        let time = max(newest + 1, now)
        let path = try historyPath(upload.id)
        var batch = SyncBatch()
        try replaceLatest(upload.split, time: time, deviceID: upload.deviceID, batch: &batch)
        batch.changes[path] = .set(upload.snapshot(at: time))
        batch.changes[path + "/payload/main"] = .set(upload.main)
        for (month, document) in upload.split.documents { batch.changes[path + "/dailyHistory/" + month] = .set(document) }
        for old in current.entries.dropFirst(4) { try remove(old, batch: &batch) }
        try batch.validate(allowLarge: allowLarge)
        return batch
    }

    func delete(_ target: SyncEntry, confirmed: SyncHistory, ids: [String]) throws -> SyncBatch {
        let fresh = try history(ids: ids)
        guard fresh == confirmed, fresh.entries.contains(target) else { throw SyncError.changed }
        var batch = SyncBatch(latest: fresh.latest)
        try remove(target, batch: &batch)
        switch fresh.impact(of: target) {
        case .historyOnly: break
        case .clearCloud:
            guard let current = try read(root) else { throw SyncError.changed }
            for month in try monthKeys(current) ?? [] { batch.changes[root + "/dailyHistory/" + month] = .delete }
            batch.changes[root] = .delete
            batch.latest = nil
        case .promote(let next):
            let promoted = next.source
            var patch = promoted.data
            if patch["dailyProgress"] == .null { patch.fields.removeValue(forKey: "dailyProgress") }
            if let incoming = patch.fields["settings"], let settings = try read(root)?.fields["settings"],
               case .object = settings {
                // 旧版の設定に含まれない表示項目や路線の設定を、端末での復元と同様に残す。
                var base = Payload.empty
                base["settings"] = settings
                patch["settings"] = try Payload.merge(local: base, remote: ["settings": incoming])["settings"]
            }
            try replaceLatest(SyncMonths(patch), time: promoted.revision.lastModified,
                              deviceID: promoted.revision.deviceID, batch: &batch,
                              preserveDays: promoted.data.fields["dailyHistory"] == nil)
            if let result = batch.latest, result != promoted.revision {
                let metadata = try SyncPromotion.metadata(id: next.id, source: promoted.revision, result: result)
                batch.changes[try historyPath(next.id)] = .promotion(metadata)
            }
        }
        try batch.validate(allowLarge: true)
        return batch
    }

    private func remove(_ entry: SyncEntry, batch: inout SyncBatch) throws {
        let path = try historyPath(entry.id)
        for month in entry.months { batch.changes[path + "/dailyHistory/" + month] = .delete }
        batch.changes[path + "/payload/main"] = .delete
        batch.changes[path] = .delete
    }

    private func replaceLatest(_ split: SyncMonths, time: Int, deviceID: String, batch: inout SyncBatch,
                               preserveDays: Bool = false) throws {
        // 端末が知らない将来の項目や、昇格元にない機能はサーバーに残す。
        var document = try read(root) ?? [:]
        document.fields.merge(split.base.fields) { _, incoming in incoming }
        document["lastModified"] = .int(time)
        document["deviceId"] = .string(deviceID)
        var complete = document
        if preserveDays {
            complete = try hydrate(document, path: root, months: monthKeys(document))
        } else {
            let old = try monthKeys(document) ?? []
            document.fields.removeValue(forKey: "dailyHistory")
            document["dailyHistoryMonths"] = split.manifest
            var days = [String: J]()
            for (month, value) in split.documents {
                batch.changes[root + "/dailyHistory/" + month] = .set(value)
                days.merge(value["entries"].fields) { _, new in new }
            }
            for month in old where split.documents[month] == nil {
                batch.changes[root + "/dailyHistory/" + month] = .delete
            }
            complete["dailyHistory"] = .object(days)
        }
        batch.latest = try SyncRecord(data: complete, lastModified: time, deviceID: deviceID).revision
        batch.changes[root] = .set(document)
    }
}
