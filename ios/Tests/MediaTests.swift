import AVFoundation
import ImageIO
import SwiftUI
import UniformTypeIdentifiers
import XCTest
@testable import DailyRoutine

final class MediaTests: XCTestCase {
    func testCameraCanRequestAccessWithoutPhotoLibraryAccess() throws {
        let usage = try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: "NSCameraUsageDescription") as? String)
        XCTAssertFalse(usage.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        XCTAssertNil(Bundle.main.object(forInfoDictionaryKey: "NSPhotoLibraryUsageDescription"))
        XCTAssertNil(Bundle.main.object(forInfoDictionaryKey: "NSPhotoLibraryAddUsageDescription"))
    }
}

extension MediaTests {
    @MainActor
    func testCameraDenialOrRestrictionDoesNotPromptAgain() async throws {
        var requests = 0
        for status in [AVAuthorizationStatus.restricted, .denied] {
            do {
                try await CameraPermission.require(available: true, status: { status }) {
                    requests += 1
                    return true
                }
                XCTFail("利用できないカメラを許可した")
            } catch PhotoError.permission {}
        }
        do {
            try await CameraPermission.require(available: false, status: { .notDetermined }) {
                requests += 1
                return true
            }
            XCTFail("カメラがない")
        } catch PhotoError.noCamera {}
        XCTAssertEqual(requests, 0)
        try await CameraPermission.require(available: true, status: { .authorized }) {
            XCTFail("すでに許可済み")
            return false
        }
    }

    @MainActor
    func testCameraRechecksStatusAfterPromptAndHonorsCancellation() async throws {
        var status = AVAuthorizationStatus.notDetermined
        do {
            try await CameraPermission.require(available: true, status: { status }) {
                status = .restricted
                return true
            }
            XCTFail("許可処理中に利用できなくなった")
        } catch PhotoError.permission {}
        status = .notDetermined
        try await CameraPermission.require(available: true, status: { status }) {
            status = .authorized
            return true
        }
        status = .notDetermined
        let asking = Task {
            try await CameraPermission.require(available: true, status: { status }) {
                withUnsafeCurrentTask { $0?.cancel() }
                status = .authorized
                return true
            }
        }
        do { try await asking.value; XCTFail("中止後に許可された") } catch is CancellationError {}
    }

    @MainActor
    func testAllExifOrientationsAreBakedIntoCleanJPEG() throws {
        let expected = ["RGBW", "GRWB", "WBGR", "BWRG", "RBGW", "BRWG", "WGBR", "GWRB"]
        for (index, pixels) in expected.enumerated() {
            let input = try fixture(orientation: index + 1)
            let original = try properties(input)
            XCTAssertNotNil(original[kCGImagePropertyGPSDictionary])
            XCTAssertEqual(original[kCGImagePropertyOrientation] as? Int, index + 1)
            let jpeg = try PhotoProcessor.jpeg(from: input)
            XCTAssertTrue(jpeg.starts(with: [255, 216, 255]))
            let output = try properties(jpeg)
            for key in [kCGImagePropertyGPSDictionary, kCGImagePropertyExifDictionary,
                        kCGImagePropertyTIFFDictionary, kCGImagePropertyIPTCDictionary] {
                XCTAssertNil(output[key])
            }
            let image = try XCTUnwrap(UIImage(data: jpeg)?.cgImage)
            XCTAssertEqual(image.width, index < 4 ? 96 : 64)
            XCTAssertEqual(image.height, index < 4 ? 64 : 96)
            XCTAssertEqual(try sample(image), pixels, "向き \(index + 1)")
        }
    }

    @MainActor
    func testLargePhotoShrinksBeforeRenderingAndFitsServerLimit() throws {
        let input = try fixture(width: 3136, height: 2000, orientation: 6)
        let jpeg = try PhotoProcessor.jpeg(from: input)
        XCTAssertLessThanOrEqual(jpeg.count, 2 * 1024 * 1024)
        let image = try XCTUnwrap(UIImage(data: jpeg)?.cgImage)
        XCTAssertEqual(image.width, 1000)
        XCTAssertEqual(image.height, 1568)
        let attachment = XCTAttachment(data: jpeg, uniformTypeIdentifier: UTType.jpeg.identifier)
        attachment.name = "synthetic-photo.jpg"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    @MainActor
    func testTransparentPhotoHasWhiteBackground() throws {
        let png = UIGraphicsImageRenderer(size: .init(width: 24, height: 24)).pngData { _ in }
        let jpeg = try PhotoProcessor.jpeg(from: png)
        XCTAssertEqual(try sample(XCTUnwrap(UIImage(data: jpeg)?.cgImage)), "WWWW")
    }

    @MainActor
    func testRejectsCompressedPixelBombAndOversizedOrTruncatedInput() throws {
        XCTAssertNoThrow(try PhotoProcessor.checkSize(width: 10_000, height: 5_000))
        XCTAssertNoThrow(try PhotoProcessor.checkSize(width: 1, height: 16_384))
        for (w, h) in [(1, 16_385), (16_385, 1), (5_001, 10_000), (0, 10), (Int.max, Int.max)] {
            XCTAssertThrowsError(try PhotoProcessor.checkSize(width: w, height: h))
        }
        var input = try fixture()
        XCTAssertThrowsError(try PhotoProcessor.jpeg(from: input.prefix(100)))
        XCTAssertThrowsError(try PhotoProcessor.jpeg(from: Data()))
        let marker = try XCTUnwrap(input.range(of: Data([0xff, 0xc0])))
        let height = marker.lowerBound + 5
        input.replaceSubrange(height..<(height + 4), with: [0x13, 0x89, 0x27, 0x10]) // 5001 × 10000
        XCTAssertThrowsError(try PhotoProcessor.jpeg(from: input)) {
            XCTAssertEqual($0 as? PhotoError, .tooLarge)
        }
        var padded = try fixture()
        padded.count = 20 * 1024 * 1024
        XCTAssertNoThrow(try PhotoProcessor.jpeg(from: padded))
        padded.append(1)
        XCTAssertThrowsError(try PhotoProcessor.jpeg(from: padded)) {
            XCTAssertEqual($0 as? PhotoError, .tooLarge)
        }
    }

    @MainActor
    private func fixture(width: Int = 96, height: Int = 64, orientation: Int = 1) throws -> Data {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format)
        let image = renderer.image { context in
            for (i, color) in [UIColor.red, .green, .blue, .white].enumerated() {
                color.setFill()
                context.fill(CGRect(x: (i % 2) * width / 2, y: (i / 2) * height / 2,
                                    width: width / 2, height: height / 2))
            }
        }
        let data = NSMutableData()
        let writer = try XCTUnwrap(CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil))
        let info: [CFString: Any] = [
            kCGImagePropertyOrientation: orientation,
            kCGImagePropertyTIFFDictionary: [kCGImagePropertyTIFFModel: "synthetic-device"],
            kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 1, kCGImagePropertyGPSLatitudeRef: "N"],
        ]
        CGImageDestinationAddImage(writer, try XCTUnwrap(image.cgImage), info as CFDictionary)
        guard CGImageDestinationFinalize(writer) else { throw CocoaError(.fileWriteUnknown) }
        return data as Data
    }

    private func properties(_ data: Data) throws -> [CFString: Any] {
        let source = try XCTUnwrap(CGImageSourceCreateWithData(data as CFData, nil))
        return try XCTUnwrap(CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any])
    }

    private func sample(_ image: CGImage) throws -> String {
        let context = try XCTUnwrap(CGContext(data: nil, width: 2, height: 2, bitsPerComponent: 8, bytesPerRow: 8,
                                              space: CGColorSpaceCreateDeviceRGB(),
                                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        context.interpolationQuality = .none
        context.draw(image, in: CGRect(x: 0, y: 0, width: 2, height: 2))
        let bytes = try XCTUnwrap(context.data).assumingMemoryBound(to: UInt8.self)
        return (0..<4).map { i in
            switch (bytes[4*i] > 180, bytes[4*i+1] > 180, bytes[4*i+2] > 180) {
            case (true, false, false): "R"
            case (false, true, false): "G"
            case (false, false, true): "B"
            case (true, true, true): "W"
            default: "?"
            }
        }.joined()
    }
}

extension MediaTests {
    func testImportAcceptsBOMChecksActualBytesAndRejectsCorruption() throws {
        let contents = Data("\u{feff}{\"id\":1,\"朝\":true}".utf8)
        XCTAssertEqual(try JSONDocument.decode(contents, limit: contents.count), ["id": 1, "朝": true])
        XCTAssertThrowsError(try JSONDocument.decode(contents, limit: contents.count - 1))
        let malformed = [Data(), Data([0xc3]), Data("null".utf8), Data("{\"x\":".utf8),
                         Data("{\"foo\":9,}".utf8), Data("{\"\\u0061\":1,\"a\":2}".utf8),
                         Data((String(repeating: "[", count: 300) + String(repeating: "]", count: 300)).utf8)]
        for data in malformed { XCTAssertThrowsError(try JSONDocument.decode(data)) }
        let quoted = Data(#"{"escaped":"!\"}][,","list":[{"a":0},{"a":1}]}"#.utf8)
        XCTAssertEqual(try JSONDocument.decode(quoted)["list"], [["a": 0], ["a": 1]])
    }

    func testFileReaderRejectsDirectoriesEmptyFilesAndOverLimit() throws {
        let url = temporaryURL()
        try Data([1, 2, 3, 4]).write(to: url)
        XCTAssertEqual(try LimitedFile.read(url, limit: 4), Data([1, 2, 3, 4]))
        XCTAssertThrowsError(try LimitedFile.read(url, limit: 3))
        XCTAssertThrowsError(try LimitedFile.read(url.deletingLastPathComponent(), limit: 10))
        try Data().write(to: url)
        XCTAssertThrowsError(try LimitedFile.read(url, limit: 32))
        XCTAssertThrowsError(try LimitedFile.read(XCTUnwrap(URL(string: "https://example.invalid")), limit: 32))
    }

    @MainActor
    func testExportImportsExactNumbersOnlyWhileOwnerAndRevisionAreCurrent() async throws {
        let owner = try await store(.localOnly)
        let data: J = ["n": 9_007_199_254_740_993, "label": "夜", "extra": [true, .null, 2.5]]
        let document = try await JSONDocument.export(data, store: owner)
        let url = temporaryURL()
        let bytes = try document.contents()
        XCTAssertTrue(String(decoding: bytes, as: UTF8.self).contains("\n  \""))
        try bytes.write(to: url)
        let imported = try await JSONDocument.load(url, store: owner)
        XCTAssertEqual(imported, data)
        do {
            _ = try await JSONDocument.load(url, store: owner, limit: bytes.count - 1)
            XCTFail("上限を超えた")
        } catch {}
        try await owner.edit { $0["shoppingItems"] = [["id": "new"]] }
        XCTAssertThrowsError(try document.contents())
        let next = try await JSONDocument.export(data, store: owner)
        owner.invalidate()
        XCTAssertThrowsError(try next.contents())
        do {
            _ = try await JSONDocument.load(url, store: owner)
            XCTFail("失効後のファイルを取り込んだ")
        } catch {}
    }

    @MainActor
    func testConfirmedImportRequiresExactRevisionAndIsAtomic() async throws {
        let owner = try await store(.localOnly)
        let restore = JSONRestore("買い物を置き換えます") { $0["shoppingItems"] = [["id": "tea"]] }
        let old = owner.revision
        try await owner.edit { $0["shoppingItems"] = [["id": "coffee"]] }
        do {
            try await restore.apply(to: owner, revision: old)
            XCTFail("確認後の編集を消した")
        } catch {}
        let failed = JSONRestore("読み込む") {
            $0["shoppingItems"] = []
            throw ProfileError.corrupt
        }
        do {
            try await failed.apply(to: owner, revision: owner.revision)
            XCTFail("不正なデータが反映された")
        } catch ProfileError.corrupt {}
        XCTAssertEqual(owner.data["shoppingItems"], [["id": "coffee"]])
        try await restore.apply(to: owner, revision: owner.revision)
        XCTAssertEqual(owner.data["shoppingItems"], [["id": "tea"]])
    }

    private func temporaryURL() -> URL {
        let url = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        addTeardownBlock { try? FileManager.default.removeItem(at: url) }
        return url
    }

    @MainActor
    private func store(_ access: DailyStore.Access = .firebase, anonymous: Bool = false) async throws -> DailyStore {
        try await DailyStore.open(uid: "synthetic-owner", isAnonymous: anonymous,
                                  profiles: ProfileStore(directory: temporaryURL()), access: access)
    }
}

extension MediaTests {
    func testPhotoFieldsKeepSentOrderAndRespectUTF16AndPrivacy() {
        let long: J = .string(String(repeating: "あ", count: 99) + "😀")
        let rows: [J] = [["id": "skip", "name": " "],
                         ["id": "book", "name": " 本 ", "note": "送らない"],
                         ["id": "snack", "name": long]]
        let receipt = PhotoPurpose.receipt(rows)
        XCTAssertEqual(receipt.fields, ["categories": ["本", .string(String(repeating: "あ", count: 99))]])
        XCTAssertEqual(receipt.options.map { $0["id"] }, ["book", "snack"])
        let large = (0...211).map { i -> J in ["id": .string("id-\(i)"), "name": "名前"] }
        XCTAssertEqual(PhotoPurpose.receipt(large).fields["categories"].items.count, 100)
        let name = String(repeating: "😀", count: 101)
        let exercise = PhotoPurpose.workout([
            ["id": .string(name), "name": "長すぎるID"],
            ["id": "old", "name": "旧", "deleted": true],
            ["id": "run", "name": .string(name), "other": "none"],
        ] + large)
        let sent = exercise.fields["exercises"].items
        XCTAssertEqual(sent.count, 200)
        XCTAssertEqual(sent.first, ["id": "run", "name": .string(String(repeating: "😀", count: 100))])
        XCTAssertEqual(sent.last?["id"], "id-198")
    }

    @MainActor
    func testLocalAnonymousAndUITestAreDeniedBeforeCredentials() async throws {
        let api = PhotoRequest(verify: { _ in XCTFail("認証にアクセスした") }, send: { _, _, _ in
            XCTFail("送信した")
            return .null
        })
        let jpeg = try PhotoProcessor.jpeg(from: fixture())
        let accounts = try await [store(.localOnly), store(.uiTest), store(.offline), store(.firebase, anonymous: true)]
        for owner in accounts {
            do {
                _ = try await api.call("scanBudgetReceipt", jpeg: jpeg, fields: ["categories": []], store: owner)
                XCTFail("ログイン状態を確認しなかった")
            } catch {}
        }
    }

    @MainActor
    func testRequestRejectsRawGPSPhotoExtraFieldsWrongNameAndInvalidLengths() async throws {
        let owner = try await store()
        let raw = try fixture()
        let jpeg = try PhotoProcessor.jpeg(from: raw)
        let api = PhotoRequest(verify: { _ in }, send: { _, _, _ in XCTFail("不正な送信"); return .null })
        let long = J.string(String(repeating: "😀", count: 101))
        let bad: [(String, Data, J)] = [
            ("scanBudgetReceipt", raw, ["categories": []]),
            ("scanBudgetReceipt", Data([255, 216, 255]), ["categories": []]),
            ("scanBudgetReceipt", jpeg, ["categories": [], "image": "secret"]),
            ("scanBudgetReceipt", jpeg, ["categories": [long]]),
            ("scanBudgetReceipt", jpeg, ["categories": [" "]]),
            ("scanBudgetReceipt", jpeg, ["categories": .array(Array(repeating: "a", count: 101))]),
            ("identifyWorkoutExercise", jpeg, ["exercises": []]),
            ("identifyWorkoutExercise", jpeg, ["exercises": [["id": long, "name": "種目"]]]),
            ("identifyWorkoutExercise", jpeg, ["exercises": [["id": "a", "name": "種目", "memo": true]]]),
            ("unknown", jpeg, ["categories": []]),
        ]
        for (name, photo, fields) in bad {
            do {
                _ = try await api.call(name, jpeg: photo, fields: fields, store: owner)
                XCTFail("不正な入力を受け付けた")
            } catch {}
        }
    }

    @MainActor
    func testVerificationFailureOrCancelledAppCheckNeverStartsUpload() async throws {
        let owner = try await store()
        let jpeg = try PhotoProcessor.jpeg(from: fixture())
        var sent = 0
        for cancel in [true, false] {
            let api = PhotoRequest(verify: { _ in
                if cancel { withUnsafeCurrentTask { $0?.cancel() } }
                else { throw CloudError.unconfirmed }
            }, send: { _, _, _ in sent += 1; return .null })
            let task = Task { try await api.call("scanBudgetReceipt", jpeg: jpeg, fields: ["categories": []], store: owner) }
            do {
                _ = try await task.value
                XCTFail("確認失敗後に続行")
            } catch is CancellationError { XCTAssertTrue(cancel) }
            catch CloudError.unconfirmed { XCTAssertFalse(cancel) }
        }
        XCTAssertEqual(sent, 0)
    }

    @MainActor
    func testReauthenticationWithSameUIDCannotReusePendingVerificationOrResult() async throws {
        let jpeg = try PhotoProcessor.jpeg(from: fixture())
        for logoutBeforeUpload in [true, false] {
            let old = try await store()
            let current = try await store()
            XCTAssertEqual(old.uid, current.uid)
            XCTAssertNotEqual(old.sessionID, current.sessionID)
            var sent = 0
            let api = PhotoRequest(verify: { owner in
                if logoutBeforeUpload { owner.invalidate() }
            }, send: { _, _, owner in
                sent += 1
                owner.invalidate()
                return ["exerciseIds": ["a"]]
            })
            do {
                _ = try await api.call("identifyWorkoutExercise", jpeg: jpeg,
                                       fields: ["exercises": [["id": "a", "name": "走る"]]], store: old)
                XCTFail("失効した利用者の結果が返った")
            } catch {}
            XCTAssertEqual(sent, logoutBeforeUpload ? 0 : 1)
        }
    }

    @MainActor
    func testClosingOrReplacingPhotoWhileLoadingDoesNotReviveOldPreview() async throws {
        let flow = PhotoFlow()
        let owner = try await store()
        let old = try fixture()
        let next = try fixture(orientation: 6)
        let first = flow.select(store: owner) { old }
        flow.cancel()
        await first.value
        XCTAssertNil(flow.jpeg)
        XCTAssertFalse(flow.busy)
        await flow.select(store: owner) { Data() }.value
        XCTAssertNotNil(flow.issue)
        let second = flow.select(store: owner) { old }
        await flow.select(store: owner) { next }.value
        await second.value
        XCTAssertNil(flow.issue)
        XCTAssertEqual(try sample(XCTUnwrap(UIImage(data: XCTUnwrap(flow.jpeg))?.cgImage)), "BRWG")
    }

    @MainActor
    func testConsentIsRequiredAndReceiptRequestContainsOnlyPreviewAndNames() async throws {
        let flow = PhotoFlow()
        let owner = try await store()
        let source = try fixture()
        let receipt = PhotoPurpose.receipt([["id": "private", "name": "書籍"]])
        let response: J = ["date": "2024-02-29", "amount": 2400, "categoryIndex": 1]
        var posted: J?
        var verified = 0
        let api = PhotoRequest(verify: { _ in verified += 1 }, send: { name, payload, _ in
            XCTAssertEqual(name, "scanBudgetReceipt")
            posted = payload
            return response
        })
        await flow.select(store: owner) { source }.value
        XCTAssertNil(posted)
        XCTAssertEqual(verified, 0)
        let preview = try XCTUnwrap(flow.jpeg)
        var result: J?
        let upload = try XCTUnwrap(flow.confirm(receipt, request: api, store: owner) { data, sent, _ in
            result = data
            XCTAssertEqual(sent, [["id": "private", "name": "書籍"]])
        })
        XCTAssertNil(flow.confirm(receipt, request: api, store: owner) { _, _, _ in XCTFail("二重送信") })
        await upload.value
        XCTAssertEqual(verified, 1)
        XCTAssertEqual(posted, ["image": .string(preview.base64EncodedString()), "categories": ["書籍"]])
        XCTAssertEqual(result, response)
        XCTAssertNil(flow.jpeg)
        XCTAssertNil(flow.issue)
    }

    @MainActor
    func testCancelledUploadDropsLateResponseAndAllowsReselection() async throws {
        let flow = PhotoFlow()
        let owner = try await store()
        let source = try fixture()
        let exercise = PhotoPurpose.workout([["id": "run", "name": "走る"]])
        await flow.select(store: owner) { source }.value
        var sent = 0
        let api = PhotoRequest(verify: { _ in }, send: { name, payload, _ in
            sent += 1
            XCTAssertEqual(name, "identifyWorkoutExercise")
            XCTAssertEqual(payload["exercises"], [["id": "run", "name": "走る"]])
            flow.cancel()
            return ["exerciseIds": ["run"]]
        })
        let upload = try XCTUnwrap(flow.confirm(exercise, request: api, store: owner) { _, _, _ in
            XCTFail("中止後に反映した")
        })
        await upload.value
        XCTAssertEqual(sent, 1)
        XCTAssertFalse(flow.busy)
        XCTAssertNil(flow.jpeg)
        XCTAssertNotNil(flow.issue)
        await flow.select(store: owner) { source }.value
        XCTAssertNotNil(flow.jpeg)
        XCTAssertNil(flow.issue)
    }
}

extension MediaTests {
    @MainActor
    func testCleanPhotoCannotBeReplacedWithJPEGContainingHiddenComments() async throws {
        let jpeg = try PhotoProcessor.jpeg(from: fixture())
        let comment: [UInt8] = [255, 254, 0, 6, 0x74, 0x65, 0x73, 0x74]
        for position in [2, jpeg.count - 2] {
            var modified = jpeg
            modified.insert(contentsOf: comment, at: position)
            do {
                _ = try await PhotoProcessor.encoded(modified)
                XCTFail("JPEG コメントを許可した")
            } catch PhotoError.unreadable {}
        }
    }

    @MainActor
    func testLogoutWhileLoadingClearsBusyAndDoesNotShowPreview() async throws {
        let owner = try await store()
        let flow = PhotoFlow()
        let jpeg = try fixture()
        await flow.select(store: owner) {
            owner.invalidate()
            return jpeg
        }.value
        XCTAssertFalse(flow.busy)
        XCTAssertNil(flow.jpeg)
    }

    @MainActor
    func testImportRejectsAnotherTargetAndSameUIDAfterReopening() async throws {
        let owner = try await store(.localOnly)
        let other = try await store(.localOnly)
        let target = ["2026-12", "予算"]
        let attempt = JSONSelection(store: owner, target: target)
        let pending = JSONRestore("収支項目を読み込む") { $0["budgetIncomeItems"] = [["id": "salary"]] }
        for (store, selected) in [(other, target), (owner, ["2027-01", "予算"]), (owner, ["2026-12", "支出"])] {
            do {
                try await attempt.apply(pending, to: store, target: selected)
                XCTFail("取り込み対象が異なる")
            } catch JSONFileError.changed {}
            XCTAssertEqual(store.revision, 0)
        }
        attempt.cancel()
        do {
            try await attempt.apply(pending, to: owner, target: target)
            XCTFail("別の年月から同じ年月に戻った後の古い取り込み")
        } catch JSONFileError.changed {}
        XCTAssertEqual(owner.revision, 0)
    }
}

extension MediaTests {
    @MainActor
    func testLoadTimeoutAllowsRetryAndCancelledExportCannotProduceBytes() async throws {
        let owner = try await store()
        let flow = PhotoFlow()
        await flow.select(store: owner) { throw CloudError.timeout }.value
        XCTAssertNotNil(flow.issue)
        XCTAssertFalse(flow.busy)
        let source = try fixture()
        await flow.select(store: owner) { source }.value
        XCTAssertNotNil(flow.jpeg)
        let attempt = JSONSelection(store: owner, target: ["2026-12"])
        let export = try await JSONDocument.export(["items": []], store: owner, selection: attempt)
        attempt.cancel()
        XCTAssertThrowsError(try export.contents())
    }

    @MainActor
    func testCannotExportScalarFileThatCannotBeImportedAgain() async throws {
        let owner = try await store(.localOnly)
        do {
            _ = try await JSONDocument.export(.null, store: owner)
            XCTFail("復元できないファイルを作った")
        } catch JSONFileError.invalid {}
    }

    @MainActor
    func testButtonsStackForPhoneAndLargeType() throws {
        func render(_ width: CGFloat, _ size: DynamicTypeSize, _ scheme: ColorScheme) throws -> UIImage {
            let view = DailySection("写真で記録", systemImage: "camera", tint: DailyTheme.teal) {
                RecordActions {
                    Button("送信して判定", systemImage: "paperplane.fill") {}.buttonStyle(.borderedProminent)
                    Button("送らずに閉じる") {}.buttonStyle(.bordered)
                }
            }
            .padding()
            .background(DailyTheme.background)
            .environment(\.colorScheme, scheme)
            .environment(\.dynamicTypeSize, size)
            .environment(\.locale, Locale(identifier: "ja_JP"))
            let renderer = ImageRenderer(content: view)
            renderer.proposedSize = .init(width: width, height: nil)
            return try XCTUnwrap(renderer.uiImage)
        }
        let tablet = try render(720, .large, .light)
        let phone = try render(320, .large, .light)
        let large = try render(320, .accessibility3, .dark)
        XCTAssertEqual(large.size.width, 320)
        XCTAssertGreaterThan(phone.size.height, tablet.size.height)
        XCTAssertGreaterThan(large.size.height, phone.size.height)
        for (name, image) in [("regular", tablet), ("compact", phone), ("large-type", large)] {
            let attachment = XCTAttachment(image: image)
            attachment.name = "daily-section-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }
}

extension MediaTests {
    @MainActor
    func testReceiptReturnsCleanPreviewToReviewWhileClearingPicker() async throws {
        let owner = try await store()
        let source = try fixture(orientation: 6)
        let flow = PhotoFlow()
        await flow.select(store: owner) { source }.value
        let preview = try XCTUnwrap(flow.jpeg)
        let service = PhotoRequest(verify: { _ in }, send: { _, _, _ in
            ["amount": 550, "date": "2026-12-29", "categoryIndex": 1]
        })
        var review: Data?
        let receipt = PhotoPurpose.receipt([["id": "book", "name": "本"]])
        let upload = try XCTUnwrap(flow.confirm(receipt, request: service, store: owner) { response, sent, photo in
            XCTAssertEqual(response["amount"], 550)
            XCTAssertEqual(sent.first?["id"], "book")
            review = photo
        })
        await upload.value
        XCTAssertEqual(review, preview)
        XCTAssertNotEqual(review, source)
        XCTAssertNil(flow.jpeg)
        XCTAssertEqual(owner.revision, 0)
    }

    @MainActor
    func testCallableRefusesMissingExpiredAndCancelledCredentialsBeforeNetwork() async throws {
        let owner = try await store()
        let jpeg = try PhotoProcessor.jpeg(from: fixture())
        let transfer = mockTransfer()
        let never = expectation(description: "送信開始前に遮断")
        never.isInverted = true
        PhotoProtocol.install(start: { _ in never.fulfill() })
        let invalid = [
            CloudCredentials(idToken: "", appCheck: "fake", expires: .distantFuture),
            CloudCredentials(idToken: "fake", appCheck: "  ", expires: .distantFuture),
            CloudCredentials(idToken: "fake", appCheck: "fake", expires: .distantPast),
            CloudCredentials(idToken: "fake\nother", appCheck: "fake", expires: .distantFuture),
        ]
        for credentials in invalid {
            do {
                _ = try await transfer.call(.receipt, payload: ["categories": []], credentials: credentials,
                                            current: {})
                XCTFail("不正なトークンを受理した")
            } catch CloudError.unconfirmed {}
        }
        let api = PhotoRequest(verify: { _ in
            withUnsafeCurrentTask { $0?.cancel() }
            return .synthetic
        }, send: { operation, payload, _, credentials in
            try await transfer.call(operation, payload: payload, credentials: credentials, current: {})
        })
        let pending = Task { try await api.call("scanBudgetReceipt", jpeg: jpeg, fields: ["categories": []], store: owner) }
        do { _ = try await pending.value; XCTFail("中止後に送信した") } catch is CancellationError {}
        await fulfillment(of: [never], timeout: 0.1)
    }

    @MainActor
    func testCallableSendsExactlyConfirmedPayloadWithBothTokensAndNoCookies() async throws {
        let owner = try await store()
        let jpeg = try PhotoProcessor.jpeg(from: fixture())
        let transfer = mockTransfer()
        let received = expectation(description: "URLProtocol がリクエストを捕捉")
        PhotoProtocol.install(start: { interceptor in
            let request = interceptor.request
            XCTAssertEqual(request.url?.absoluteString,
                           "https://asia-northeast1-daily-routine-app-8a832.cloudfunctions.net/scanBudgetReceipt")
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.timeoutInterval, 70)
            XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer test-user-token")
            XCTAssertEqual(request.value(forHTTPHeaderField: "X-Firebase-AppCheck"), "test-app-token")
            XCTAssertNil(request.value(forHTTPHeaderField: "Cookie"))
            XCTAssertFalse(request.httpShouldHandleCookies)
            let body = try? JSONDecoder().decode(J.self, from: interceptor.body())
            let expected: J = ["data": ["image": .string(jpeg.base64EncodedString()), "categories": ["本"]]]
            XCTAssertEqual(body, expected)
            received.fulfill()
            interceptor.reply(200, #"{"result":{"amount":550,"date":"2026-12-29","categoryIndex":1}}"#)
        })
        let api = request(using: transfer)
        let response = try await api.call("scanBudgetReceipt", jpeg: jpeg, fields: ["categories": ["本"]], store: owner)
        XCTAssertEqual(response, ["amount": 550, "date": "2026-12-29", "categoryIndex": 1])
        await fulfillment(of: [received], timeout: 1)
    }

    @MainActor
    func testCancellingFromFlowStopsActualURLRequest() async throws {
        let flow = PhotoFlow()
        let owner = try await store()
        let source = try fixture()
        await flow.select(store: owner) { source }.value
        let started = expectation(description: "転送を開始")
        let stopped = expectation(description: "URLProtocol の stopLoading を呼んだ")
        let transfer = mockTransfer()
        PhotoProtocol.install(start: { protocolInstance in
            XCTAssertEqual(protocolInstance.request.url?.lastPathComponent, "identifyWorkoutExercise")
            started.fulfill()
        }, stop: { stopped.fulfill() })
        let purpose = PhotoPurpose.workout([["id": "a", "name": "スクワット"]])
        let task = try XCTUnwrap(flow.confirm(purpose, request: request(using: transfer), store: owner) { _, _, _ in
            XCTFail("中止後に結果を反映した")
        })
        await fulfillment(of: [started], timeout: 2)
        flow.cancel()
        await fulfillment(of: [stopped], timeout: 2)
        transfer.invalidate()
        await task.value
        XCTAssertFalse(flow.busy)
        XCTAssertNil(flow.jpeg)
        XCTAssertNotNil(flow.issue)
    }

    @MainActor
    func testCallablePreservesNullAndReportsSafeErrorsEvenWithHTTP200() async throws {
        let transfer = mockTransfer()
        for (status, body, expected) in [
            (200, #"{"result":null}"#, J.null),
            (200, #"{"data":{"exerciseIds":["x"]}}"#, ["exerciseIds": ["x"]]),
        ] {
            PhotoProtocol.install(start: { $0.reply(status, body) })
            let result = try await transfer.call(.receipt, payload: [:], credentials: .synthetic, current: {})
            XCTAssertEqual(result, expected)
        }
        let errors: [(Int, String, PhotoServiceError)] = [
            (200, #"{"result":true,"error":{"status":"RESOURCE_EXHAUSTED","message":"secret"}}"#, .limit),
            (403, #"{"error":{"status":"PERMISSION_DENIED"}}"#, .permission),
            (401, #"{"error":{"status":"UNAUTHENTICATED"}}"#, .permission),
            (400, #"{"error":{"status":"FAILED_PRECONDITION"}}"#, .unavailable),
            (200, #"{"error":null}"#, .failed),
            (200, "{}", .failed), (500, #"{"result":true}"#, .failed), (200, "not json", .failed),
            (307, #"{"result":true}"#, .failed),
        ]
        for (status, body, expected) in errors {
            PhotoProtocol.install(start: { $0.reply(status, body) })
            do {
                _ = try await transfer.call(.receipt, payload: [:], credentials: .synthetic, current: {})
                XCTFail("不正な応答を受け付けた")
            } catch let failure as PhotoServiceError {
                XCTAssertEqual(failure, expected)
                XCTAssertFalse(failure.localizedDescription.contains("secret"))
            }
        }
    }

    @MainActor
    private func mockTransfer(timeout: TimeInterval = 70) -> PhotoTransfer {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [PhotoProtocol.self]
        let transfer = PhotoTransfer(configuration: configuration, timeout: timeout)
        addTeardownBlock { @MainActor in
            transfer.invalidate()
            PhotoProtocol.install(start: { _ in XCTFail("終了後に送信した") })
        }
        return transfer
    }

    @MainActor
    private func request(using transfer: PhotoTransfer) -> PhotoRequest {
        PhotoRequest(verify: { _ in .synthetic }, send: { operation, payload, store, proof in
            try await transfer.call(operation, payload: payload, credentials: proof, current: {
                guard store.isCurrent else { throw CloudError.inactive }
            })
        })
    }
}

private extension CloudCredentials {
    static let synthetic = Self(idToken: "test-user-token", appCheck: "test-app-token", expires: .distantFuture)
}

/// このセッションのすべての URL に応答する。HTTP の実装には委譲しない。
private final class PhotoProtocol: URLProtocol, @unchecked Sendable {
    private static let lock = NSLock()
    private static var callbacks: ((PhotoProtocol) -> Void, () -> Void) = ({ _ in XCTFail("未設定の送信") }, {})
    private var stop: (() -> Void)?

    static func install(start: @escaping (PhotoProtocol) -> Void, stop: @escaping () -> Void = {}) {
        lock.withLock { callbacks = (start, stop) }
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        let handlers = Self.lock.withLock { Self.callbacks }
        stop = handlers.1
        handlers.0(self)
    }

    override func stopLoading() { stop?() }

    func body() throws -> Data {
        if let bytes = request.httpBody { return bytes }
        let stream = try XCTUnwrap(request.httpBodyStream)
        stream.open()
        defer { stream.close() }
        var data = Data()
        var buffer = [UInt8](repeating: 0, count: 4_096)
        while stream.hasBytesAvailable {
            let count = stream.read(&buffer, maxLength: buffer.count)
            if count <= 0 { break }
            data.append(contentsOf: buffer.prefix(count))
        }
        return data
    }

    func redirect() {
        guard let url = request.url, let destination = URL(string: "https://other.invalid/receive"),
              let response = HTTPURLResponse(url: url, statusCode: 307, httpVersion: "HTTP/1.1",
                                             headerFields: ["Location": destination.absoluteString]) else {
            XCTFail("不正なテスト用転送先")
            return
        }
        var forwarded = request
        forwarded.url = destination
        client?.urlProtocol(self, wasRedirectedTo: forwarded, redirectResponse: response)
    }

    func reply(_ code: Int, _ body: String, mime: String = "application/json") {
        guard let url = request.url, let response = HTTPURLResponse(url: url, statusCode: code, httpVersion: "HTTP/1.1",
                                                                  headerFields: ["Content-Type": mime])
        else { XCTFail("無効な URL"); return }
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}


private extension PhotoRequest {
    init(verify: @escaping @MainActor (DailyStore) async throws -> Void,
         send: @escaping @MainActor (String, J, DailyStore) async throws -> J) {
        self.init(verify: { owner in
            try await verify(owner)
            return .synthetic
        }, send: { operation, body, owner, _ in
            try await send(operation.rawValue, body, owner)
        })
    }
}

extension MediaTests {
    @MainActor
    func testPhotoTransferBlocksRedirectAndRejectsNonJSONResponse() async throws {
        let transfer = mockTransfer(timeout: 2)
        PhotoProtocol.install(start: { interceptor in
            if interceptor.request.url?.host == "asia-northeast1-daily-routine-app-8a832.cloudfunctions.net" {
                interceptor.redirect()
            } else {
                XCTFail("別の宛先に写真を送信した")
                interceptor.reply(200, #"{"result":null}"#)
            }
        })
        do {
            _ = try await transfer.call(.receipt, payload: [:], credentials: .synthetic, current: {})
            XCTFail("転送を許可した")
        } catch PhotoServiceError.failed {}
        PhotoProtocol.install(start: { $0.reply(200, #"{"result":null}"#, mime: "text/html") })
        do {
            _ = try await transfer.call(.receipt, payload: [:], credentials: .synthetic, current: {})
            XCTFail("JSON 以外の応答を許可した")
        } catch PhotoServiceError.failed {}
    }

    @MainActor
    func testInvalidationStopsInFlightTransferAndCannotRestartSession() async throws {
        let transfer = mockTransfer()
        let started = expectation(description: "通信を開始")
        let stopped = expectation(description: "セッション失効で転送を中止")
        PhotoProtocol.install(start: { _ in started.fulfill() }, stop: { stopped.fulfill() })
        let sending = Task {
            try await transfer.call(.workout, payload: [:], credentials: .synthetic, current: {})
        }
        await fulfillment(of: [started], timeout: 2)
        transfer.invalidate()
        await fulfillment(of: [stopped], timeout: 2)
        do { _ = try await sending.value; XCTFail("失効済み") } catch is CancellationError {}
        do {
            _ = try await transfer.call(.workout, payload: [:], credentials: .synthetic, current: {})
            XCTFail("失効済みセッションで再送した")
        } catch CloudError.inactive {}
    }

    @MainActor
    func testNetworkAndServerTimeoutAreReportedAsTimeout() async throws {
        let transfer = mockTransfer()
        for network in [true, false] {
            PhotoProtocol.install(start: { interceptor in
                if network {
                    interceptor.client?.urlProtocol(interceptor, didFailWithError: URLError(.timedOut))
                } else {
                    interceptor.reply(504, #"{"error":{"status":"DEADLINE_EXCEEDED"}}"#)
                }
            })
            do {
                _ = try await transfer.call(.workout, payload: [:], credentials: .synthetic, current: {})
                XCTFail("時間切れを検出しなかった")
            } catch CloudError.timeout {}
        }
    }
}

extension MediaTests {
    @MainActor
    func testDeadlineCancelsUnresponsiveURLRequest() async throws {
        let transfer = mockTransfer(timeout: 0.3)
        let started = expectation(description: "送信を開始")
        let stopped = expectation(description: "期限到達で URLSessionDataTask を中止")
        PhotoProtocol.install(start: { _ in started.fulfill() }, stop: { stopped.fulfill() })
        let task = Task {
            try await transfer.call(.workout, payload: [:], credentials: .synthetic, current: {})
        }
        await fulfillment(of: [started, stopped], timeout: 2, enforceOrder: true)
        transfer.invalidate()
        do { _ = try await task.value; XCTFail("応答がない") } catch CloudError.timeout {}
    }
}

extension MediaTests {
    @MainActor
    func testCancelWhileAwaitingAppCheckDoesNotSendAfterLateVerification() async throws {
        let owner = try await store()
        let source = try fixture()
        let flow = PhotoFlow()
        await flow.select(store: owner) { source }.value
        let verifying = expectation(description: "認証の確認を開始")
        let transfer = mockTransfer()
        PhotoProtocol.install(start: { interceptor in
            XCTFail("確認中に中止された写真を送信した")
            interceptor.reply(200, #"{"result":null}"#)
        })
        var delayed: CheckedContinuation<CloudCredentials, Never>?
        let api = PhotoRequest(verify: { _ in
            await withCheckedContinuation { continuation in
                delayed = continuation
                verifying.fulfill()
            }
        }, send: { operation, payload, _, proof in
            try await transfer.call(operation, payload: payload, credentials: proof, current: {})
        })
        let pending = try XCTUnwrap(flow.confirm(.receipt([]), request: api, store: owner) { _, _, _ in
            XCTFail("中止後にレシートの確認画面を開いた")
        })
        await fulfillment(of: [verifying], timeout: 2)
        flow.cancel()
        delayed?.resume(returning: .synthetic)
        await pending.value
        XCTAssertNil(flow.jpeg)
        XCTAssertFalse(flow.busy)
    }

    @MainActor
    func testOnlyAnIdentifiedReceiptHandsOffPhoto() async throws {
        let owner = try await store()
        let source = try fixture()
        let flow = PhotoFlow()
        let workout = PhotoPurpose.workout([["id": "run", "name": "走る"]])
        let cases: [(PhotoPurpose, J)] = [(.receipt([]), .null), (workout, ["exerciseIds": ["run"]])]
        for (purpose, result) in cases {
            await flow.select(store: owner) { source }.value
            let api = PhotoRequest(verify: { _ in }, send: { _, _, _ in result })
            var received: J?
            let task = try XCTUnwrap(flow.confirm(purpose, request: api, store: owner) { data, _, jpeg in
                received = data
                XCTAssertNil(jpeg)
            })
            await task.value
            XCTAssertEqual(received, result)
            XCTAssertNil(flow.jpeg)
        }
    }
}

extension MediaTests {
    @MainActor
    func testSelectingSecondPhotoAndClosingPreviewDoesNotRetainFirstWorkoutCandidatesOrSendAgain() async throws {
        let owner = try await store()
        let first = try fixture()
        let second = try fixture(orientation: 6)
        let purpose = PhotoPurpose.workout([["id": "a", "name": "胸"], ["id": "b", "name": "腕"]])
        var sent = 0
        var result: [J]?
        let flow = PhotoFlow(onSelectionStart: { result = nil })
        let request = PhotoRequest(verify: { _ in }, send: { _, _, _ in
            sent += 1
            return ["exerciseIds": ["a", "b"]]
        })
        await flow.select(store: owner) { first }.value
        let upload = try XCTUnwrap(flow.confirm(purpose, request: request, store: owner) { answer, _, _ in
            result = answer["exerciseIds"].items
        })
        await upload.value
        XCTAssertEqual(result, ["a", "b"])
        flow.beginSelection()
        XCTAssertNil(result)
        let load = flow.select(store: owner) { second }
        XCTAssertNil(result)
        await load.value
        XCTAssertEqual(flow.stage, .preview)
        XCTAssertNotNil(flow.jpeg)
        flow.cancel()
        XCTAssertNil(flow.jpeg)
        XCTAssertNil(result)
        XCTAssertEqual(sent, 1)
        XCTAssertEqual(flow.stage, .idle)
    }
}

extension MediaTests {
    @MainActor
    func testWorkoutPreviewSurvivesScrollingOutOfFormAndBackWithoutConsent() async throws {
        try await scrollWorkoutPhoto(sending: false)
    }

    @MainActor
    func testWorkoutUploadFinishesWhileFormRowIsOffScreen() async throws {
        try await scrollWorkoutPhoto(sending: true)
    }

    @MainActor
    private func scrollWorkoutPhoto(sending: Bool) async throws {
        let owner = try await store()
        let session = SessionController(localDirectory: .temporaryDirectory.appending(path: UUID().uuidString))
        let purpose = PhotoPurpose.workout([["id": "a", "name": "胸"], ["id": "b", "name": "腕"]])
        let flow = PhotoFlow()
        let input = PhotoInput(purpose, flow: flow) { _, _ in }
        let source = try fixture()
        await flow.select(store: owner) { source }.value
        let preview = try XCTUnwrap(flow.jpeg)
        var rowVisible = false
        var scrollTo: ((Int) -> Void)?
        let screen = ScrollViewReader { proxy in
            Form {
                input.id(0)
                    .onAppear { rowVisible = true }
                    .onDisappear { rowVisible = false }
                ForEach(1...60, id: \.self) { index in
                    Text("行\(index)").id(index)
                }
            }
            .onAppear { scrollTo = { proxy.scrollTo($0, anchor: .top) } }
        }
        .environment(owner).environment(session)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        window.rootViewController = UIHostingController(rootView: screen)
        window.isHidden = false
        window.layoutIfNeeded()
        func waitForRow(_ visible: Bool) async throws {
            for _ in 0..<100 {
                if rowVisible == visible, scrollTo != nil { return }
                try await Task.sleep(for: .milliseconds(20))
            }
            XCTFail("運動写真の行のスクロールを確認できませんでした")
        }
        try await waitForRow(true)
        let scroll = try XCTUnwrap(scrollTo)
        XCTAssertEqual(flow.stage, .preview)
        var sent = 0
        var received: J?
        if sending {
            let request = PhotoRequest(verify: { _ in }, send: { _, _, _ in
                sent += 1
                scroll(60)
                try await waitForRow(false)
                return ["exerciseIds": ["a", "b"]]
            })
            let upload = try XCTUnwrap(flow.confirm(purpose, request: request, store: owner) { answer, _, _ in
                received = answer
            })
            await upload.value
        } else {
            scroll(60)
            try await waitForRow(false)
        }
        XCTAssertFalse(rowVisible)
        scroll(0)
        try await waitForRow(true)
        XCTAssertNil(flow.issue)
        XCTAssertEqual(flow.stage, sending ? .idle : .preview)
        XCTAssertEqual(flow.jpeg, sending ? nil : preview)
        XCTAssertEqual(sent, sending ? 1 : 0)
        XCTAssertEqual(received, sending ? ["exerciseIds": ["a", "b"]] : nil)
    }
}

extension MediaTests {
    @MainActor
    func testCameraAuthorizationResultsBelongToTheActiveSelectionOnly() async throws {
        for action in ["allow", "deny", "cancel", "replace", "logout"] {
            let owner = try await store()
            let flow = PhotoFlow()
            let first = flow.openCamera(store: owner) {
                XCTAssertEqual(flow.stage, .requesting)
                await Task.yield()
                switch action {
                case "deny": throw PhotoError.permission
                case "cancel": flow.cancel()
                case "replace":
                    flow.cancel()
                    await flow.openCamera(store: owner) { throw PhotoError.permission }?.value
                case "logout": owner.invalidate()
                default: break
                }
            }
            XCTAssertNotNil(first)
            await first?.value
            XCTAssertEqual(flow.stage, action == "allow" ? .camera : .idle)
            XCTAssertEqual(flow.issue, ["deny", "replace"].contains(action) ? PhotoError.permission.localizedDescription : nil)
        }
        let flow = PhotoFlow()
        let closed = try await store()
        let job = flow.openCamera(store: closed) { XCTFail("利用者の切替後にカメラ権限を要求した") }
        closed.invalidate()
        await job?.value
        XCTAssertEqual(flow.stage, .idle)

        for owner in [try await store(.localOnly), try await store(anonymous: true)] {
            XCTAssertNil(flow.openCamera(store: owner) { XCTFail("利用対象外でカメラ権限を要求した") })
        }
    }
}

extension MediaTests {
    func testCommonDecoderPreservesSizeAndStructureFailuresAtFileBoundary() throws {
        let value = Data(#"{"ok":true}"#.utf8)
        let limit = value.count - 1
        XCTAssertEqual(try JSONStructure.decode(value, limit: value.count), ["ok": true])
        do { _ = try JSONStructure.decode(value, limit: limit); XCTFail() }
        catch JSONStructure.Failure.overLimit {}
        do { _ = try JSONDocument.decode(value, limit: limit); XCTFail() }
        catch JSONFileError.overLimit(let size) { XCTAssertEqual(size, limit) }
        for bytes in [Data([0xff]), Data(#"{"a":1,"a":2}"#.utf8), Data("[1,]".utf8)] {
            do { _ = try JSONStructure.decode(bytes, limit: 128); XCTFail() }
            catch JSONStructure.Failure.invalid {}
            do { _ = try JSONDocument.decode(bytes); XCTFail() }
            catch JSONFileError.invalid {}
        }
    }
}
