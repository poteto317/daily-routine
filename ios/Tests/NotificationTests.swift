import SwiftUI
import XCTest
import UserNotifications
@testable import DailyRoutine

@MainActor
final class NotificationTests: XCTestCase {
    private let newYear = Date(timeIntervalSince1970: 1_798_729_200) // 2027年の元日（金曜）午前0時、日本時間
    private let directory = URL.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)

    private func open(_ uid: String = "alice", access: DailyStore.Access = .offline) async throws -> DailyStore {
        if !FileManager.default.fileExists(atPath: directory.path) {
            let folder = directory
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            addTeardownBlock { try FileManager.default.removeItem(at: folder) }
        }
        return try await DailyStore.open(uid: uid, profiles: ProfileStore(directory: directory), access: access)
    }

    private func row(_ id: String, _ days: J = [7], _ time: String = "08:00", _ minutes: J? = 5) -> J {
        var value: J = ["id": .string(id), "title": "個人の予定", "description": "送信しないメモ",
                        "startTime": .string(time), "daysOfWeek": days]
        value.fields["notificationMinutes"] = minutes
        return value
    }

    func testUnconfiguredAndZeroDelayAreNeverScheduled() throws {
        let data: J = ["routines": [row("zero", [7], "07:30", 0), row("absent", [5], "09:00", nil)]]
        let zeroDelay = try NotificationSchedule.rules(data, on: "2027-01-01")
        XCTAssertTrue(zeroDelay.isEmpty)
    }

    func testUsesStartDayAcrossNewYearAndDoesNotRepeatAtTheBoundary() throws {
        let data: J = ["routines": [row("night", [4], "23:50", 20), row("friday", [5]),
                                    row("holiday", [7], "8:00", 10)]]
        let rules = try NotificationSchedule.rules(data, on: "2027-01-01")
        let events = NotificationSchedule.upcoming(rules, after: newYear + 60, limit: 4)
        XCTAssertEqual(events.map(\.id), ["night", "holiday", "night", "friday"])
        XCTAssertEqual(events.map(\.date), [newYear + 600, newYear + 29_400,
                                           newYear + 605_400, newYear + 633_900])
        let after = NotificationSchedule.upcoming(rules, after: newYear + 600, limit: 1)
        XCTAssertEqual(after.first?.id, "holiday")
    }

    func testOldHolidayModesAndDuplicateWeekdaysProduceOnlyOneAlertPerDate() throws {
        var included = row("both", [5, 5])
        included["holidayMode"] = "include"
        var only = row("only", [5])
        only["holidayMode"] = "only"
        let rules = try NotificationSchedule.rules(["routines": [included, only]], on: "2027-01-01")
        XCTAssertEqual(rules.map(\.day).sorted(), [5, 7, 7])
        let events = NotificationSchedule.upcoming(rules, after: newYear, limit: 3)
        XCTAssertEqual(events.map(\.date), [newYear + 29_100, newYear + 29_100, newYear + 633_900])
    }

    func testInvalidFutureWeekdayCannotBeMistakenForEmptyOrPartialSubscription() {
        for invalid in [row("x", [8]), row("x", [3], "25:99"), row("a", [3]), row("x", [1], "03:00", -1),
                        row("x", [1], "03:00", 1.2), row("x", [1], "03:00", .int(Int.max)),
                        row("x", [1], "03:00", "5"), row("x", [1], "03:00", .null),
                        row("x", [1], "03:00", true), row("x", [1], "03:00", 2_147_483_648)] {
            XCTAssertThrowsError(try NotificationSchedule.rules(["routines": [row("a"), invalid]], on: "2027-01-01"))
        }
        XCTAssertThrowsError(try NotificationSchedule.rules([:], on: "2027-01-01"))
    }

    func testLargestAcceptedDelayStillFindsARealFutureDate() throws {
        let data: J = ["routines": [row("x", [7], "8:55", 2_147_483_647)]]
        let rules = try NotificationSchedule.rules(data, on: "2027-01-01")
        let next = try XCTUnwrap(rules.first?.next(after: newYear))
        XCTAssertGreaterThan(next, newYear)
        XCTAssertLessThan(next, newYear + 367 * 86_400)
    }

    func testFirstSixtyFourPrioritizeNearestAndFillSparseWeeks() throws {
        let rows = (1...100).reversed().map { row("rule-\($0)", [7], "00:00", .int($0)) }
        let rules = try NotificationSchedule.rules(["routines": .array(rows)], on: "2027-01-01")
        let events = NotificationSchedule.upcoming(rules, after: newYear, limit: 500)
        XCTAssertEqual(events.count, 64)
        XCTAssertEqual(events.first?.date, newYear + 60)
        XCTAssertEqual(events.last?.date, newYear + 3_840)
        XCTAssertTrue(NotificationSchedule.upcoming(rules, after: newYear, limit: 0).isEmpty)
        let weekly = try NotificationSchedule.rules(["routines": [row("sat", [6])]], on: "2027-01-01")
        XCTAssertEqual(NotificationSchedule.upcoming(weekly, after: newYear, limit: 2).map(\.date),
                       [newYear + 115_500, newYear + 720_300])
    }
}

extension NotificationTests {
    func testServerRequestOnlyContainsAnonymousRoutineFieldsAndStopUsesEmptyArray() throws {
        let data: J = ["routines": [row("r1", [7, 7], "8:05", 15), row("off", [1], "12:00", 0)]]
        let rules = try NotificationSchedule.rules(data, on: "2027-01-01")
        let expected: J = ["token": "fake:fcm", "routines": [
            ["id": "r1", "title": "登録した予定", "daysOfWeek": [7], "startTime": "08:05", "notificationMinutes": 15]
        ]]
        XCTAssertEqual(try Subscription.body(token: "fake:fcm", rules: rules), expected)
        XCTAssertEqual(try Subscription.body(token: "fake:fcm", rules: []), ["token": "fake:fcm", "routines": []])
        let proof = CloudCredentials(idToken: "identity", appCheck: "attested", expires: .distantFuture)
        let request = try Subscription.request(token: "fake:fcm", rules: rules, credentials: proof)
        XCTAssertEqual(request.url?.absoluteString,
                       "https://asia-northeast1-daily-routine-app-8a832.cloudfunctions.net/syncRoutines")
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer identity")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json")
        XCTAssertEqual(request.value(forHTTPHeaderField: "X-Firebase-AppCheck"), "attested")
        XCTAssertFalse(request.httpShouldHandleCookies)
        XCTAssertEqual(try JSONDecoder().decode(J.self, from: XCTUnwrap(request.httpBody)), expected)
        XCTAssertThrowsError(try Subscription.request(token: "fake:fcm", rules: rules,
                                                      credentials: .init(idToken: "bad", appCheck: "bad", expires: .distantPast)))
    }

    func testRemoteRejectsInvalidTokenIdentifierAndOverflowWithoutTruncation() throws {
        for token in ["", "a/b", "a\n", "aa b", String(repeating: "x", count: 1025)] {
            XCTAssertThrowsError(try Subscription.body(token: token, rules: []))
        }
        let rows = (1...101).map { row("row\($0)") }
        let rules = try NotificationSchedule.rules(["routines": .array(rows)], on: "2027-01-01")
        XCTAssertThrowsError(try Subscription.body(token: "test", rules: rules))
        XCTAssertEqual(try Subscription.body(token: "test", rules: Array(rules.dropLast()))["routines"].items.count, 100)
        for invalid in ["bad/id", String(repeating: "🌿", count: 51)] {
            let invalidRules = try NotificationSchedule.rules(["routines": [row(invalid)]], on: "2027-01-01")
            XCTAssertThrowsError(try Subscription.body(token: "test", rules: invalidRules))
        }
    }

    func testRequireExactAcknowledgementForBothSubscribeAndStop() {
        func decode(_ status: Int, _ raw: String, _ count: Int = 0) -> Subscription.Reply {
            Subscription.reply(status: status, data: Data(raw.utf8), expected: count)
        }
        XCTAssertEqual(decode(200, #"{"success":true,"routinesCount":0}"#), .confirmed)
        XCTAssertEqual(decode(200, #"{"success":true,"routinesCount":1}"#, 1), .confirmed)
        XCTAssertEqual(decode(403, #"{"code":"subscription-owner-mismatch"}"#), .mismatch)
        XCTAssertEqual(decode(403, #"{"error":"Forbidden"}"#), .uncertain)
        XCTAssertEqual(decode(302, #"{"success":true,"routinesCount":0}"#), .uncertain)
        for raw in ["broken", #"{"success":true}"#, #"{"success":true,"routinesCount":1}"#,
                    #"{"success":1,"routinesCount":0}"#, #"{"success":true,"routinesCount":"0"}"#,
                    #"{"success":true,"routinesCount":1,"routinesCount":0}"#] {
            XCTAssertEqual(decode(200, raw), .uncertain)
        }
    }

    func testOnlyOwnerMismatchRenewsOnceAndStaleResponsesNeverConfirm() async throws {
        var tokens: [String] = []
        var valid = true
        let result = try await Subscription.submit(token: "a", verify: {
            guard valid else { throw CloudError.inactive }
        }, renew: { "b" }) { token in
            tokens.append(token)
            return token == "a" ? .mismatch : .confirmed
        }
        XCTAssertEqual(tokens, ["a", "b"])
        XCTAssertTrue(result)
        tokens = []
        let refused = try await Subscription.submit(token: "a", verify: {}, renew: { "b" }) {
            tokens.append($0)
            return .mismatch
        }
        XCTAssertEqual(tokens, ["a", "b"])
        XCTAssertFalse(refused)
        let unclear = try await Subscription.submit(token: "a", verify: {}, renew: {
            XCTFail("結果不明のときは所有者違いとして再試行しない")
            return "b"
        }, post: { _ in .uncertain })
        XCTAssertFalse(unclear)
        do {
            _ = try await Subscription.submit(token: "a", verify: {
                guard valid else { throw CloudError.inactive }
            }, renew: { "b" }) { _ in
                valid = false
                return .confirmed
            }
            XCTFail("ログアウト前の通信を確定しない")
        } catch CloudError.inactive {}
    }
}

@MainActor
private final class Device: NotificationDevice {
    var authorization: NotificationPermission = .allowed
    var ask: () async throws -> Void = {}
    var beforeAdd: () async throws -> Void = {}
    var requests = [String: UNNotificationRequest]()
    var delivered = [DeliveredNotice]()
    var accepted = [UNNotificationRequest]()
    var rejectRemoval = false
    var ignoredRemovals = 0
    var silentDrops = 0

    func permission() async -> NotificationPermission { authorization }
    func authorize() async throws { try await ask() }
    func pendingRequests() async -> [UNNotificationRequest] { Array(requests.values) }
    func history() async -> [DeliveredNotice] { delivered }

    func add(_ request: UNNotificationRequest) async throws {
        try await beforeAdd()
        accepted.append(request)
        if silentDrops > 0 { silentDrops -= 1; return }
        if request.trigger != nil { requests[request.identifier] = request }
    }

    func remove(pending: Set<String>, shown: Set<String>) {
        guard !rejectRemoval else { return }
        if ignoredRemovals > 0, !pending.isEmpty || !shown.isEmpty { ignoredRemovals -= 1; return }
        for id in pending { requests[id] = nil }
        delivered.removeAll { shown.contains($0.id) }
    }

    var active: [UNNotificationRequest] { requests.values.filter { $0.identifier != "other.feature" } }
    func reserveUnrelatedSlot() {
        requests["other.feature"] = UNNotificationRequest(identifier: "other.feature", content: UNMutableNotificationContent(),
                                                         trigger: UNTimeIntervalNotificationTrigger(timeInterval: 50, repeats: false))
    }
}

@MainActor
private final class Server: RoutineSubscription {
    var answers: [[NotificationSchedule.Rule]] = []
    var send: ([NotificationSchedule.Rule]) async throws -> Bool = { _ in true }
    func submit(_ rules: [NotificationSchedule.Rule], store: DailyStore) async throws -> Bool {
        answers.append(rules)
        return try await send(rules)
    }
    func disconnect() {}
}

extension NotificationTests {
    private func fixture(_ device: Device, _ server: Server? = nil) -> NotificationCoordinator {
        NotificationCoordinator(device: device, remote: server, now: { [newYear] in newYear })
    }

    func testInitialRefreshDoesNotWriteAndAnExplicitTestAsksOnlyWhenNeeded() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        device.authorization = .undetermined
        device.ask = { XCTFail("初回表示で権限を要求しない") }
        await coordinator.bind(store)
        XCTAssertEqual(store.local, [:])
        XCTAssertEqual(store.revision, 0)
        device.ask = { device.authorization = .denied }
        await coordinator.test(store)
        XCTAssertEqual(coordinator.permission, .denied)
        XCTAssertTrue(device.accepted.isEmpty)
        XCTAssertNotNil(coordinator.issue)
        device.authorization = .allowed
        await coordinator.refresh()
        await coordinator.test(store)
        let sent = try XCTUnwrap(device.accepted.first)
        XCTAssertEqual(device.accepted.count, 1)
        XCTAssertNil(sent.trigger)
        XCTAssertFalse(sent.content.body.isEmpty)
        XCTAssertNotNil(sent.content.sound)
        XCTAssertFalse(store.hasLocalChanges)
    }

    func testEditsAndRevocationReplaceOnlyOurReservationsAndUseFixedJapaneseTime() async throws {
        let store = try await open()
        let device = Device()
        device.reserveUnrelatedSlot()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a", [4], "23:50", 20)] }
        await coordinator.bind(store)
        XCTAssertEqual(device.active.count, 63)
        XCTAssertEqual(coordinator.next, newYear + 600)
        let dates = device.active.compactMap { $0.trigger as? UNCalendarNotificationTrigger }
        XCTAssertEqual(dates.count, 63)
        XCTAssertTrue(dates.allSatisfy { !$0.repeats && $0.dateComponents.timeZone?.identifier == "Asia/Tokyo" })
        let first = try XCTUnwrap(dates.first { $0.dateComponents.day == 1 && $0.dateComponents.month == 1 })
        XCTAssertEqual(first.dateComponents.hour, 0)
        XCTAssertEqual(first.dateComponents.minute, 10)
        XCTAssertTrue(device.active.allSatisfy { $0.content.body.contains("個人の予定") })
        let previous = Set(device.requests.keys)
        await coordinator.refresh()
        XCTAssertEqual(device.accepted.count, 63)
        try await store.edit { $0["routines"] = [row("a", [7], "09:30", 15)] }
        await coordinator.refresh()
        XCTAssertEqual(coordinator.next, newYear + 35_100)
        XCTAssertEqual(previous.intersection(device.requests.keys), ["other.feature"])
        device.authorization = .denied
        await coordinator.refresh()
        XCTAssertTrue(device.active.isEmpty)
        XCTAssertNil(coordinator.next)
        device.authorization = .allowed
        await coordinator.refresh()
        XCTAssertEqual(device.active.count, 63)
        try await store.edit { $0["routines"] = [] }
        await coordinator.refresh()
        XCTAssertEqual(Array(device.requests.keys), ["other.feature"])
        XCTAssertNil(coordinator.next)
    }

    func testTimerSoundAndPauseAreIndependentOfRoutineSetting() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a")] }
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: newYear + 0.2)
        await coordinator.bind(store)
        XCTAssertEqual(device.active.count, 64)
        try await coordinator.set(.routine, enabled: false, store: store)
        XCTAssertEqual(device.active.count, 1)
        let alarm = try XCTUnwrap(device.active.first)
        XCTAssertNotNil(alarm.content.sound)
        let trigger = try XCTUnwrap(alarm.trigger as? UNCalendarNotificationTrigger)
        XCTAssertEqual(trigger.dateComponents.minute, 25)
        XCTAssertEqual(trigger.dateComponents.second, 1)
        let options = coordinator.presentation(id: alarm.identifier, remote: false)
        XCTAssertTrue(options.contains(.banner))
        XCTAssertFalse(options.contains(.sound))
        try await coordinator.set(.sound, enabled: false, store: store)
        XCTAssertNil(device.active.first?.content.sound)
        try await coordinator.set(.timer, enabled: false, store: store)
        XCTAssertTrue(device.active.isEmpty)
        try await coordinator.set(.timer, enabled: true, store: store)
        XCTAssertEqual(device.active.count, 1)
        try await TimerCoordinator.control(.pause, store: store, expected: Pomodoro.read(store.local), now: newYear + 5)
        await coordinator.refresh()
        XCTAssertTrue(device.active.isEmpty)
    }

    func testReopenAndClearHistoryWithoutResurrectingSeenEntriesOrChangingSyncedData() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        await coordinator.bind(store)
        for _ in 0..<21 { await coordinator.test(store) }
        XCTAssertEqual(coordinator.logs.count, 20)
        device.delivered = [DeliveredNotice(id: try XCTUnwrap(device.accepted.first?.identifier), date: newYear, remote: false),
                            DeliveredNotice(id: "other.feature", date: newYear, remote: false)]
        await coordinator.refresh()
        let saved = coordinator.logs
        XCTAssertEqual(saved.count, 20)
        XCTAssertFalse(store.hasLocalChanges)
        store.invalidate()
        let reopened = try await open()
        let restored = fixture(device)
        await restored.bind(reopened)
        XCTAssertEqual(restored.logs, saved)
        try await restored.clearLogs(reopened, expected: saved)
        await restored.refresh()
        XCTAssertTrue(restored.logs.isEmpty)
        reopened.invalidate()
        await restored.bind(nil)
        XCTAssertEqual(device.delivered.map(\.id), ["other.feature"])
        let other = try await open("other")
        await restored.bind(other)
        XCTAssertTrue(restored.logs.isEmpty)
    }

    func testLogoutWhileAddingOrWaitingForPermissionDoesNotAffectSameUIDsNextSession() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a")] }
        device.beforeAdd = { store.invalidate() }
        await coordinator.bind(store)
        await coordinator.bind(nil)
        XCTAssertTrue(device.active.isEmpty)
        device.beforeAdd = {}
        let second = try await open()
        device.authorization = .undetermined
        await coordinator.bind(second)
        device.ask = {
            second.invalidate()
            device.authorization = .allowed
        }
        await coordinator.test(second)
        let third = try await open()
        try await third.edit { $0["routines"] = [] }
        await coordinator.bind(third)
        XCTAssertTrue(device.active.isEmpty)
        XCTAssertTrue(device.accepted.allSatisfy { $0.trigger != nil })
        XCTAssertTrue(coordinator.logs.isEmpty)
    }

    func testCorruptScheduleIsExplicitAndCannotEraseTheLastGoodServerData() async throws {
        let store = try await open(access: .firebase)
        let device = Device()
        let server = Server()
        let coordinator = fixture(device, server)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        await coordinator.changeDelivery(true, store: store)
        XCTAssertEqual(server.answers.count, 1)
        try await store.edit { $0["routines"] = [row("a"), row("invalid", [1], "25:00")] }
        await coordinator.refresh()
        XCTAssertNotNil(coordinator.issue)
        XCTAssertEqual(server.answers.count, 1)
        XCTAssertTrue(device.active.isEmpty)
        await coordinator.changeDelivery(false, store: store)
        XCTAssertEqual(server.answers.last, [])
    }

    func testUncertainSubscriptionAndStopPersistAndLeaveOnlyTheTimer() async throws {
        let store = try await open(access: .firebase)
        let device = Device()
        let server = Server()
        let coordinator = fixture(device, server)
        try await store.edit { $0["routines"] = [row("a")] }
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: newYear)
        await coordinator.bind(store)
        server.send = { _ in
            XCTAssertEqual(device.active.count, 1)
            return false
        }
        await coordinator.changeDelivery(true, store: store)
        XCTAssertEqual(coordinator.route, .subscribing)
        XCTAssertEqual(device.active.count, 1)
        store.invalidate()
        let reopened = try await open(access: .firebase)
        let other = fixture(device, server)
        await other.bind(reopened)
        XCTAssertEqual(device.active.count, 1)
        server.send = { _ in true }
        await other.changeDelivery(true, store: reopened)
        XCTAssertEqual(other.route, .server)
        server.send = { _ in throw URLError(.timedOut) }
        await other.changeDelivery(false, store: reopened)
        XCTAssertEqual(other.route, .stopping)
        XCTAssertEqual(server.answers.last, [])
        XCTAssertEqual(device.active.count, 1)
        server.send = { _ in true }
        await other.changeDelivery(false, store: reopened)
        XCTAssertEqual(other.route, .local)
        XCTAssertEqual(device.active.count, 64)
    }

    func testLocalOnlyAndDisabledBuildRejectBeforeRemoteCall() async throws {
        let store = try await open(access: .localOnly)
        let server = Server()
        let device = Device()
        let coordinator = fixture(device, server)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        await coordinator.changeDelivery(true, store: store)
        XCTAssertTrue(server.answers.isEmpty)
        XCTAssertFalse(coordinator.canUseServer)
        XCTAssertEqual(coordinator.route, .local)
        XCTAssertEqual(device.active.count, 64)
        XCTAssertFalse(NotificationConfiguration.enabled)
    }
}

extension NotificationTests {
    func testPushNeedsBothExplicitConfigurationAndTheTokenBasedContract() {
        var configured = Bundle.main.infoDictionary ?? [:]
        configured["DailyRoutinePushEntitlements"] = "Config/DailyRoutinePush.entitlements"
        configured["DailyRoutineAPNsEnvironment"] = "development"
        configured["DailyRoutineServerDelivery"] = "YES"
        XCTAssertTrue(NotificationConfiguration.permits(configured))
        for (key, invalid) in [
            ("DailyRoutinePushEntitlements", "Config/DailyRoutine.entitlements"),
            ("DailyRoutineAPNsEnvironment", "invalid"),
            ("DailyRoutineServerDelivery", "NO"),
            ("CFBundleIdentifier", "io.github.poteto317.dailyroutine.local")
        ] {
            var variant = configured
            variant[key] = invalid
            XCTAssertFalse(NotificationConfiguration.permits(variant))
        }
        for key in ["FirebaseMessagingAutoInitEnabled", "FirebaseAppDelegateProxyEnabled",
                    "FirebaseMessagingInstallationIdEnabled"] {
            var unsafe = configured
            unsafe[key] = true
            XCTAssertFalse(NotificationConfiguration.permits(unsafe))
        }
        XCTAssertFalse(NotificationConfiguration.useDevice)
    }

    func testServerIsNeverContactedUntilEveryLocalRoutineHasBeenCancelled() async throws {
        let store = try await open(access: .firebase)
        let device = Device()
        let server = Server()
        let coordinator = fixture(device, server)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        device.rejectRemoval = true
        await coordinator.changeDelivery(true, store: store)
        XCTAssertTrue(server.answers.isEmpty)
        XCTAssertNotNil(coordinator.issue)
        XCTAssertEqual(coordinator.route, .subscribing)
        device.rejectRemoval = false
        await coordinator.changeDelivery(true, store: store)
        XCTAssertEqual(server.answers.count, 1)
        XCTAssertEqual(coordinator.route, .server)
        XCTAssertTrue(device.active.isEmpty)
    }

    func testChangedPreviewsRejectAndEditsDuringAPostSendTheLatestRulesOnce() async throws {
        let store = try await open(access: .firebase)
        let server = Server()
        let device = Device()
        let coordinator = fixture(device, server)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        let obsolete = NotificationInput(store)
        try await store.edit { $0["routines"] = [row("b")] }
        await coordinator.changeDelivery(true, store: store, expected: obsolete)
        XCTAssertTrue(server.answers.isEmpty)
        server.send = { rules in
            if rules.first?.id == "b" { try await store.edit { $0["routines"] = [self.row("c")] } }
            return true
        }
        await coordinator.changeDelivery(true, store: store)
        await coordinator.refresh()
        XCTAssertEqual(server.answers.map { $0.map(\.id) }, [["b"], ["c"]])
        try await store.edit { $0["routines"] = [] }
        await coordinator.refresh()
        XCTAssertEqual(server.answers.map { $0.map(\.id) }, [["b"], ["c"], []])
        XCTAssertTrue(device.active.isEmpty)
    }

    func testSubscriptionCompletingAfterLogoutCannotConfirmForReopenedOwner() async throws {
        let owner = try await open(access: .firebase)
        let device = Device()
        let server = Server()
        let coordinator = fixture(device, server)
        try await owner.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(owner)
        server.send = { _ in
            owner.invalidate()
            await coordinator.bind(nil)
            return true
        }
        await coordinator.changeDelivery(true, store: owner)
        let replacement = try await open(access: .firebase)
        await coordinator.bind(replacement)
        XCTAssertEqual(coordinator.route, .subscribing)
        XCTAssertFalse(coordinator.busy)
        XCTAssertTrue(device.active.isEmpty)
        await coordinator.changeDelivery(false, store: owner)
        XCTAssertEqual(server.answers.count, 1)
    }

    func testBrokenRouteIsNotLocalAndDeniedPermissionDoesNotStartSubscription() async throws {
        let store = try await open(access: .firebase)
        let device = Device()
        let server = Server()
        let coordinator = fixture(device, server)
        try await store.edit { $0["routines"] = [row("a")] }
        device.authorization = .denied
        await coordinator.bind(store)
        await coordinator.changeDelivery(true, store: store)
        XCTAssertTrue(server.answers.isEmpty)
        device.authorization = .allowed
        try await store.editLocal { $0["notificationRoute"] = true }
        await coordinator.refresh()
        XCTAssertTrue(coordinator.route.uncertain)
        XCTAssertTrue(device.active.isEmpty)
    }

    func testPartialOSFailureReportsOnlySuccessfulBookingsAndRetriesMissingOnes() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a", [6])] }
        var failed = false
        device.beforeAdd = {
            if !failed { failed = true; throw URLError(.unknown) }
        }
        await coordinator.bind(store)
        XCTAssertEqual(coordinator.reserved, 63)
        XCTAssertEqual(coordinator.next, newYear + 720_300)
        XCTAssertNotNil(coordinator.issue)
        await coordinator.refresh()
        XCTAssertEqual(device.accepted.count, 64)
        XCTAssertEqual(coordinator.reserved, 64)
        XCTAssertEqual(coordinator.next, newYear + 115_500)
        XCTAssertNil(coordinator.issue)
    }
}

/// 通信の出口だけを差し替え、外部に送らず HTTP 契約を検査する。
private final class NotificationURL: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        guard let url = request.url, url.host == "asia-northeast1-daily-routine-app-8a832.cloudfunctions.net",
              url.path == "/syncRoutines", request.httpMethod == "POST",
              request.value(forHTTPHeaderField: "Authorization") == "Bearer identity",
              request.value(forHTTPHeaderField: "X-Firebase-AppCheck") == "proof",
              request.value(forHTTPHeaderField: "Cookie") == nil else {
            XCTFail("想定した送信先・認証ヘッダーと異なる")
            client?.urlProtocol(self, didFailWithError: URLError(.badURL))
            return
        }
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(#"{"success":true,"routinesCount":0}"#.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

extension NotificationTests {
    func testHTTPChecksSessionBeforeAndAfterAndRequiresMatchingCount() async throws {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [NotificationURL.self]
        let proof = CloudCredentials(idToken: "identity", appCheck: "proof", expires: .distantFuture)
        let reply = try await Subscription.post(token: "test", rules: [], credentials: proof, configuration: configuration) {}
        XCTAssertEqual(reply, .confirmed)
        let rules = try NotificationSchedule.rules(["routines": [row("a")]], on: "2027-01-01")
        let mismatch = try await Subscription.post(token: "test", rules: rules, credentials: proof,
                                                   configuration: configuration) {}
        XCTAssertEqual(mismatch, .uncertain)
        var attempts = 0
        do {
            _ = try await Subscription.post(token: "test", rules: [], credentials: proof, configuration: configuration) {
                attempts += 1
                if attempts > 1 { throw CloudError.inactive }
            }
            XCTFail("通信中に失効したセッションを確定しない")
        } catch CloudError.inactive {}
    }

    func testServerAdapterRefusesLocalSessionBeforeSystemOrTokenRegistration() async throws {
        let store = try await open(access: .localOnly)
        let client = NotificationRemote()
        do {
            _ = try await client.submit([], store: store)
            XCTFail("端末版は登録不可")
        } catch CloudError.unavailable {}
    }
}

extension NotificationTests {
    func testLifecycleReplacesSchedulesFromOtherScreensAndRollsAcrossDays() async throws {
        let device = Device()
        let session = SessionController(localDirectory: directory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let folder = directory
        addTeardownBlock { try FileManager.default.removeItem(at: folder) }
        await session.start()
        let store = try XCTUnwrap(session.store)
        var clock = newYear
        let coordinator = NotificationCoordinator(device: device, now: { clock })
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        let root = Text("別の画面").notificationLifecycle(coordinator).environment(session)
            .environment(\.scenePhase, .active)
        window.rootViewController = UIHostingController(rootView: root)
        window.isHidden = false
        window.layoutIfNeeded()
        store.refreshClock(clock)
        try await store.edit { $0["routines"] = [row("a", [7], "00:00", 1)] }
        for _ in 0..<60 where coordinator.next != newYear + 60 { try await Task.sleep(for: .milliseconds(30)) }
        XCTAssertEqual(coordinator.next, newYear + 60)
        clock += 86_400
        store.refreshClock(clock)
        for _ in 0..<60 where coordinator.next == newYear + 60 { try await Task.sleep(for: .milliseconds(30)) }
        XCTAssertEqual(coordinator.next, newYear + 864_060) // 成人の日
        try await store.edit { $0["routines"] = [] }
        for _ in 0..<60 where coordinator.next != nil { try await Task.sleep(for: .milliseconds(30)) }
        XCTAssertTrue(device.active.isEmpty)
    }

    func testSettingsRenderAtPhoneAndTabletWidthsWithoutChangingTheProfile() async throws {
        let store = try await open(access: .localOnly)
        let device = Device()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        defer { window.isHidden = true }
        let local = store.local
        let samples: [(CGFloat, DynamicTypeSize, ColorScheme, String)] = [
            (320, .large, .light, "phone"), (320, .accessibility2, .dark, "large"), (768, .large, .light, "wide")
        ]
        for (width, type, scheme, name) in samples {
            let root = NotificationView().environment(store).environment(coordinator)
                .environment(\.locale, Locale(identifier: "ja_JP"))
                .environment(\.horizontalSizeClass, width > 600 ? .regular : .compact)
                .environment(\.dynamicTypeSize, type)
                .preferredColorScheme(scheme)
            let controller = UIHostingController(rootView: root)
            window.rootViewController = controller
            window.isHidden = false
            window.frame = CGRect(x: 0, y: 0, width: width, height: 1080)
            window.layoutIfNeeded()
            try await Task.sleep(for: .milliseconds(140))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
                window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
            }
            let attachment = XCTAttachment(image: image)
            attachment.name = "notifications-" + name
            attachment.lifetime = .keepAlways
            add(attachment)
            XCTAssertEqual(store.local, local)
            XCTAssertEqual(store.revision, 1)
        }
    }
}


extension NotificationTests {
    func testOneUnacknowledgedOSBookingIsRetriedOnceWithoutDisplacingOtherFeatures() async throws {
        let store = try await open()
        let device = Device()
        device.reserveUnrelatedSlot()
        device.silentDrops = 1
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a", [6])] }
        await coordinator.bind(store)
        XCTAssertEqual(device.active.count, 63)
        XCTAssertEqual(device.accepted.count, 64)
        XCTAssertEqual(device.requests.count, 64)
        XCTAssertNotNil(device.requests["other.feature"])
        XCTAssertEqual(coordinator.next, newYear + 115_500)
        XCTAssertNil(coordinator.issue)
        try await store.edit { $0["routines"] = [row("b", [6])] }
        device.silentDrops = 200
        await coordinator.refresh()
        XCTAssertEqual(device.active.count, 0)
        XCTAssertEqual(device.accepted.count, 190)
        XCTAssertNil(coordinator.next)
        XCTAssertNotNil(coordinator.issue)
    }

    func testReopeningWithIntactBookingsDoesNotAddAnUnrelatedBookingLog() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a", [6])] }
        await coordinator.bind(store)
        await coordinator.test(store)
        let previous = coordinator.logs
        XCTAssertFalse(previous.isEmpty)
        store.invalidate()
        XCTAssertTrue(coordinator.logs.isEmpty)
        let restored = try await open()
        let replacement = fixture(device)
        await replacement.bind(restored)
        XCTAssertEqual(replacement.logs, previous)
    }

    func testAlreadyRemovedRoutineCannotPresentAndOtherUsersCannotSeeOurLog() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        let id = try XCTUnwrap(device.active.first?.identifier)
        XCTAssertTrue(coordinator.presentation(id: id, remote: false).contains(.sound))
        try await store.edit { $0["routines"] = [] }
        await coordinator.refresh()
        XCTAssertTrue(coordinator.presentation(id: id, remote: false).isEmpty)
        let second = try await open("bob")
        await coordinator.bind(second)
        XCTAssertTrue(coordinator.logs.isEmpty)
        XCTAssertTrue(coordinator.presentation(id: id, remote: false).isEmpty)
        XCTAssertTrue(coordinator.presentation(id: "other.feature", remote: false).isEmpty)
    }
}

extension NotificationTests {
    func testColdLaunchAfterAccountSwitchLeavesFreshProfileUntouched() async throws {
        let old = try await open()
        let device = Device()
        try await old.edit { $0["routines"] = [row("a")] }
        let previous = fixture(device)
        await previous.bind(old)
        XCTAssertFalse(device.active.isEmpty)
        old.invalidate()
        let other = try await open("bob")
        let newCoordinator = fixture(device)
        await newCoordinator.bind(other)
        XCTAssertTrue(device.active.isEmpty)
        XCTAssertTrue(newCoordinator.logs.isEmpty)
        XCTAssertEqual(other.local, [:])
    }

    func testStalePausedTimerCannotPresentButJustCompletedTimerCanStillShowOneBanner() async throws {
        let store = try await open()
        let device = Device()
        var clock = newYear
        let coordinator = NotificationCoordinator(device: device, now: { clock })
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: clock)
        await coordinator.bind(store)
        let pausedID = try XCTUnwrap(device.active.first?.identifier)
        clock += 60
        try await TimerCoordinator.control(.pause, store: store, expected: Pomodoro.read(store.local), now: clock)
        await coordinator.refresh()
        XCTAssertTrue(coordinator.presentation(id: pausedID, remote: false).isEmpty)
        clock += 60
        try await TimerCoordinator.control(.start, store: store, expected: Pomodoro.read(store.local), now: clock)
        await coordinator.refresh()
        let alarmID = try XCTUnwrap(device.active.first?.identifier)
        XCTAssertNotEqual(pausedID, alarmID)
        clock += 1_440
        try await TimerCoordinator.reconcile(store, now: clock)
        await coordinator.refresh()
        let options = coordinator.presentation(id: alarmID, remote: false)
        XCTAssertTrue(options.contains(.banner))
        XCTAssertFalse(options.contains(.sound))
        clock += 10
        XCTAssertTrue(coordinator.presentation(id: alarmID, remote: false).isEmpty)
    }

    func testTokenRefreshDuringRegistrationIsNotLostOrSentInParallel() async throws {
        let store = try await open(access: .firebase)
        let device = Device()
        let server = Server()
        let coordinator = fixture(device, server)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        var posting = false
        server.send = { _ in
            XCTAssertFalse(posting)
            posting = true
            if server.answers.count == 1 { await coordinator.refresh(forceServer: true) }
            posting = false
            return true
        }
        await coordinator.changeDelivery(true, store: store)
        for _ in 0..<30 where server.answers.count < 2 || coordinator.busy {
            try await Task.sleep(for: .milliseconds(15))
        }
        XCTAssertEqual(server.answers.map { $0.map(\.id) }, [["a"], ["a"]])
        XCTAssertEqual(coordinator.route, .server)
        XCTAssertTrue(device.active.isEmpty)
        server.send = { _ in true }
    }
}

extension NotificationTests {
    func testFractionalCompletionKeepsTheRealPendingRequestUntilSystemDelivery() async throws {
        let store = try await open()
        let device = Device()
        var clock = newYear + 0.2
        let coordinator = NotificationCoordinator(device: device, now: { clock })
        try await store.edit { $0["routines"] = [row("full")] }
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: clock)
        await coordinator.bind(store)
        let alarm = try XCTUnwrap(device.active.first { DeviceNotice.kind($0.identifier, owner: store.uid) == .timer })
        let trigger = try XCTUnwrap(alarm.trigger as? UNCalendarNotificationTrigger)
        XCTAssertEqual(trigger.dateComponents.second, 1)
        clock = newYear + 1_500.2
        try await TimerCoordinator.reconcile(store, now: clock)
        await coordinator.refresh()
        XCTAssertEqual(device.active.count, 64)
        XCTAssertNotNil(device.requests[alarm.identifier])
        clock = newYear + 1_500.9
        await coordinator.refresh()
        let delivered = try XCTUnwrap(device.requests.removeValue(forKey: alarm.identifier))
        clock = newYear + 1_501
        let options = coordinator.presentation(id: delivered.identifier, remote: false)
        XCTAssertTrue(options.contains(.banner))
        XCTAssertFalse(options.contains(.sound))
        await coordinator.received(.init(id: delivered.identifier, date: clock, remote: false))
        await coordinator.refresh()
        XCTAssertNil(device.requests[alarm.identifier])
        XCTAssertEqual(device.accepted.filter { $0.identifier == alarm.identifier }.count, 1)
        XCTAssertEqual(device.active.count, 64)
    }

    func testRelaunchNearDeadlineKeepsOnlyAnExistingAlarmAndNeverReschedulesIt() async throws {
        let store = try await open()
        let device = Device()
        let due = newYear + 0.125
        var clock = due - 5
        let first = NotificationCoordinator(device: device, now: { clock })
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: due - 1_500)
        await first.bind(store)
        let id = try XCTUnwrap(device.active.first?.identifier)
        clock = due + 0.01
        await first.refresh()
        XCTAssertNotNil(device.requests[id])
        try await TimerCoordinator.reconcile(store, now: clock)
        store.invalidate()
        clock = due + 0.5
        let restored = try await open()
        let second = NotificationCoordinator(device: device, now: { clock })
        await second.bind(restored)
        XCTAssertNotNil(device.requests[id])
        XCTAssertTrue(second.presentation(id: id, remote: false).contains(.banner))
        device.requests[id] = nil
        let afterDelivery = NotificationCoordinator(device: device, now: { clock })
        await afterDelivery.bind(restored)
        XCTAssertTrue(device.active.isEmpty)
        XCTAssertEqual(device.accepted.count, 1)
        XCTAssertTrue(afterDelivery.presentation(id: id, remote: false).isEmpty)
    }

    func testSkippingJustBeforeFractionalDeadlineDoesNotRetainTheAlarm() async throws {
        let store = try await open()
        let device = Device()
        var clock = newYear + 0.2
        let coordinator = NotificationCoordinator(device: device, now: { clock })
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: clock)
        await coordinator.bind(store)
        let id = try XCTUnwrap(device.active.first?.identifier)
        try await TimerCoordinator.control(.skip, store: store, expected: Pomodoro.read(store.local), now: newYear + 1_500.1)
        // 操作直後の予約処理が期限を越えて開始しても、スキップを自然完了と取り違えない。
        clock = newYear + 1_500.4
        await coordinator.refresh()
        XCTAssertTrue(device.active.isEmpty)
        XCTAssertTrue(coordinator.presentation(id: id, remote: false).isEmpty)
    }

    func testTapBeforeRestorationIsSavedOnceEvenAfterTheSystemRemovesItFromHistory() async throws {
        let device = Device()
        let store = try await open()
        let restored = fixture(device)
        let id = DeviceNotice(owner: store.uid, event: .init(id: "old", title: "個人の予定", date: newYear - 15)).id
        let notice = DeliveredNotice(id: id, date: newYear - 15, remote: false)
        await restored.received(notice)
        await restored.received(notice)
        XCTAssertTrue(restored.logs.isEmpty)
        await restored.bind(store)
        XCTAssertEqual(restored.logs.map(\.date), [newYear - 15])
        XCTAssertTrue(restored.presentation(id: id, remote: false).isEmpty)
        await restored.received(notice)
        device.delivered = [notice]
        await restored.refresh()
        XCTAssertEqual(restored.logs.count, 1)
        XCTAssertFalse(restored.logs.contains { $0.message.contains("個人の予定") })
        let another = DeviceNotice(owner: store.uid, event: .init(id: "other", title: "旧予定", date: newYear - 5))
        await restored.received(.init(id: another.id, date: newYear - 5, remote: false))
        XCTAssertEqual(restored.logs.map(\.date), [newYear - 5, newYear - 15])
        store.invalidate()
        let reopened = try await open()
        let coordinator = fixture(Device())
        await coordinator.bind(reopened)
        XCTAssertEqual(coordinator.logs.map(\.date), [newYear - 5, newYear - 15])
    }

    func testTapCannotCrossOwnerOrSignOutEvenWhenUIDIsReused() async throws {
        let store = try await open()
        let other = try await open("bob")
        let device = Device()
        let notice = DeliveredNotice(id: DeviceNotice.test(owner: store.uid).id, date: newYear - 10, remote: false)
        let switched = fixture(device)
        await switched.received(notice)
        await switched.bind(other)
        await switched.received(notice)
        XCTAssertTrue(switched.logs.isEmpty)
        await switched.bind(store)
        XCTAssertTrue(switched.logs.isEmpty)
        let signedOut = fixture(device)
        await signedOut.received(notice)
        await signedOut.bind(nil)
        await signedOut.received(notice)
        await signedOut.bind(store)
        await signedOut.received(notice)
        XCTAssertTrue(signedOut.logs.isEmpty)
        let recent = DeliveredNotice(id: DeviceNotice.test(owner: store.uid).id, date: newYear + 1, remote: false)
        await signedOut.received(recent)
        XCTAssertEqual(signedOut.logs.map(\.date), [newYear + 1])
    }

    func testSignOutChecksCancellationRetriesOnceAndPreservesUnrelatedPendingAndDelivered() async throws {
        let store = try await open()
        let device = Device()
        device.reserveUnrelatedSlot()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        let first = try XCTUnwrap(device.active.first)
        device.delivered = [.init(id: first.identifier, date: newYear, remote: false),
                            .init(id: "other.feature", date: newYear, remote: false)]
        device.ignoredRemovals = 1
        store.invalidate()
        await coordinator.bind(nil)
        XCTAssertEqual(device.delivered.map(\.id), ["other.feature"])
        XCTAssertEqual(Array(device.requests.keys), ["other.feature"])
        XCTAssertNil(coordinator.issue)
    }

    func testSignOutWithPersistentRemovalFailureWarnsUntilBothQueuesClear() async throws {
        let store = try await open()
        let device = Device()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a")] }
        await coordinator.bind(store)
        let id = try XCTUnwrap(device.active.first?.identifier)
        device.delivered = [.init(id: id, date: newYear, remote: false)]
        device.rejectRemoval = true
        store.invalidate()
        await coordinator.bind(nil)
        XCTAssertNotNil(coordinator.cleanupProblem)
        XCTAssertTrue(coordinator.presentation(id: id, remote: false).isEmpty)
        device.requests = [:]
        await coordinator.refresh()
        XCTAssertNotNil(coordinator.cleanupProblem)
        device.rejectRemoval = false
        await coordinator.refresh()
        XCTAssertNil(coordinator.cleanupProblem)
        XCTAssertNil(coordinator.issue)
        XCTAssertTrue(device.delivered.isEmpty)
    }
}

extension NotificationTests {
    func testFailedRemovalCannotLogAnOldDeliveryAfterSameUIDSignsInAgain() async throws {
        let store = try await open()
        let device = Device()
        var clock = newYear
        let coordinator = NotificationCoordinator(device: device, now: { clock })
        try await store.edit { $0["routines"] = [row("prior", [7], "00:00", 1)] }
        await coordinator.bind(store)
        let request = try XCTUnwrap(device.accepted.first)
        let id = request.identifier
        let trigger = try XCTUnwrap(request.trigger as? UNCalendarNotificationTrigger)
        XCTAssertEqual(trigger.dateComponents.minute, 1)
        device.rejectRemoval = true
        store.invalidate()
        await coordinator.bind(nil)
        XCTAssertNotNil(coordinator.cleanupProblem)
        clock += 10
        let next = try await open()
        try await next.edit { $0["routines"] = [] }
        await coordinator.bind(next)
        XCTAssertNotNil(coordinator.cleanupProblem)
        let before = next.local
        clock = newYear + 60
        let old = DeliveredNotice(id: id, date: clock, remote: false)
        XCTAssertNotNil(device.requests.removeValue(forKey: id))
        await coordinator.received(old)
        XCTAssertEqual(next.local, before)
        device.rejectRemoval = false
        await coordinator.refresh()
        XCTAssertNil(coordinator.cleanupProblem)
        await coordinator.received(old)
        device.delivered = [old]
        await coordinator.refresh()
        XCTAssertEqual(next.local, before)
    }

    func testRebookingTheSameTimeAfterSuccessfulCleanupAcceptsTheFreshDeliveryOnce() async throws {
        let store = try await open()
        let device = Device()
        let file = directory.appending(path: "cleanup.json")
        var clock = newYear
        let coordinator = NotificationCoordinator(device: device, cleanupFile: file, now: { clock })
        try await store.edit { $0["routines"] = [row("prior", [7], "00:00", 1)] }
        await coordinator.bind(store)
        let id = try XCTUnwrap(device.accepted.first?.identifier)
        XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
        device.rejectRemoval = true
        store.invalidate()
        await coordinator.bind(nil)
        clock += 10
        let next = try await open()
        await coordinator.bind(next)
        XCTAssertNotNil(coordinator.cleanupProblem)
        device.rejectRemoval = false
        device.beforeAdd = { XCTAssertFalse(FileManager.default.fileExists(atPath: file.path)) }
        await coordinator.refresh()
        XCTAssertNil(coordinator.cleanupProblem)
        XCTAssertEqual(device.accepted.filter { $0.identifier == id }.count, 2)
        XCTAssertNotNil(device.requests.removeValue(forKey: id))
        clock = newYear + 60
        let fresh = DeliveredNotice(id: id, date: clock, remote: false)
        await coordinator.received(fresh)
        XCTAssertEqual(coordinator.logs.filter { $0.message == "ルーティンの通知" }.map(\.date), [clock])
        next.invalidate()
        let afterLaunch = NotificationCoordinator(device: device, cleanupFile: file, now: { clock })
        await afterLaunch.received(fresh)
        await afterLaunch.bind(try await open())
        XCTAssertEqual(afterLaunch.logs.filter { $0.message == "ルーティンの通知" }.map(\.date), [clock])
    }
}

extension NotificationTests {
    func testColdTapCannotReviveAnUnremovedAlarmFromThePreviousSession() async throws {
        let store = try await open()
        let device = Device()
        let file = directory.appending(path: "cleanup.json")
        var clock = newYear
        let first = NotificationCoordinator(device: device, cleanupFile: file, now: { clock })
        try await TimerCoordinator.control(.start, store: store, expected: nil, now: clock)
        await first.bind(store)
        let id = try XCTUnwrap(device.accepted.first?.identifier)
        device.rejectRemoval = true
        store.invalidate()
        await first.bind(nil)
        XCTAssertNotNil(first.cleanupProblem)
        let saved = try JSONDecoder().decode([String].self, from: Data(contentsOf: file))
        XCTAssertEqual(saved, [DeviceNotice.digest(id)])
        clock += 5
        let second = try await open()
        await first.bind(second)
        XCTAssertNotNil(first.cleanupProblem)
        let before = second.local
        second.invalidate()
        // アプリの終了中に旧予約が配信され、タップで OS の一覧から消える。
        clock = newYear + 1_500
        XCTAssertNotNil(device.requests.removeValue(forKey: id))
        let old = DeliveredNotice(id: id, date: clock, remote: false)
        let relaunched = NotificationCoordinator(device: device, cleanupFile: file, now: { clock })
        await relaunched.received(old)
        let restored = try await open()
        await relaunched.bind(restored)
        XCTAssertNil(relaunched.cleanupProblem)
        XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
        XCTAssertEqual(restored.local, before)
        XCTAssertTrue(device.active.isEmpty)
        let fresh = DeliveredNotice(id: DeviceNotice.test(owner: restored.uid).id, date: clock, remote: false)
        await relaunched.received(fresh)
        XCTAssertEqual(relaunched.logs.filter { $0.message == "テスト通知" }.count, 1)
    }
}

extension NotificationTests {
    func testCleanupReadFailureBlocksStaleTapsUntilRecoveryAndPreservesNewBookings() async throws {
        let store = try await open()
        let file = directory.appending(path: "cleanup.json")
        let device = Device()
        let coordinator = NotificationCoordinator(device: device, cleanupFile: file, now: { [newYear] in newYear })
        let id = DeviceNotice.test(owner: store.uid).id
        let bytes = Data("invalid".utf8)
        try bytes.write(to: file)
        try await store.edit { $0["routines"] = [row("next")] }
        await coordinator.received(.init(id: id, date: newYear, remote: false))
        await coordinator.bind(store)
        XCTAssertNotNil(coordinator.cleanupProblem)
        XCTAssertTrue(device.accepted.isEmpty)
        XCTAssertTrue(coordinator.logs.isEmpty)
        XCTAssertEqual(try Data(contentsOf: file), bytes)
        try JSONEncoder().encode([DeviceNotice.digest(id)]).write(to: file)
        await coordinator.refresh()
        XCTAssertNil(coordinator.cleanupProblem)
        XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
        XCTAssertFalse(coordinator.logs.contains { $0.message == "テスト通知" })
        XCTAssertEqual(device.active.count, 64)
        let restored = NotificationCoordinator(device: device, cleanupFile: file, now: { [newYear] in newYear })
        await restored.bind(store)
        XCTAssertEqual(device.accepted.count, 64)
    }
}

extension NotificationTests {
    func testCorruptCleanupStillPurgesOldRequestsAndRecoversWithoutExternalRepair() async throws {
        let previous = try await open()
        let file = directory.appending(path: "cleanup.json")
        let device = Device()
        device.reserveUnrelatedSlot()
        let first = NotificationCoordinator(device: device, cleanupFile: file, now: { [newYear] in newYear })
        try await previous.edit { $0["routines"] = [row("prior")] }
        await first.bind(previous)
        let old = try XCTUnwrap(device.active.first?.identifier)
        device.delivered = [.init(id: old, date: newYear, remote: false),
                            .init(id: "other.feature", date: newYear, remote: false)]
        device.rejectRemoval = true
        previous.invalidate()
        await first.bind(nil)
        XCTAssertNotNil(first.cleanupProblem)
        try Data("corrupt".utf8).write(to: file)
        let next = try await open("bob")
        try await next.edit { $0["routines"] = [row("next")] }
        let restored = NotificationCoordinator(device: device, cleanupFile: file, now: { [newYear] in newYear })
        device.rejectRemoval = false
        device.ignoredRemovals = 1
        await restored.bind(next)
        XCTAssertNil(device.requests[old])
        XCTAssertEqual(device.delivered.map(\.id), ["other.feature"])
        await restored.refresh()
        XCTAssertNil(restored.cleanupProblem)
        XCTAssertFalse(FileManager.default.fileExists(atPath: file.path))
        XCTAssertNotNil(device.requests["other.feature"])
        XCTAssertEqual(device.active.count, 63)
        XCTAssertTrue(device.active.allSatisfy { DeviceNotice.kind($0.identifier, owner: next.uid) == .routine })
    }

    func testCorruptCleanupDropsColdAndDelayedTapsFromSameUIDUntilRebooked() async throws {
        let store = try await open()
        let device = Device()
        let file = directory.appending(path: "cleanup.json")
        try Data("[]".utf8).write(to: file)
        let old = DeliveredNotice(id: DeviceNotice.test(owner: store.uid).id, date: newYear, remote: false)
        let restored = NotificationCoordinator(device: device, cleanupFile: file, now: { [newYear] in newYear })
        await restored.received(old)
        await restored.bind(store)
        await restored.refresh()
        XCTAssertNil(restored.cleanupProblem)
        await restored.received(old)
        XCTAssertTrue(restored.logs.isEmpty)
        await restored.received(.init(id: DeviceNotice.test(owner: store.uid).id, date: newYear + 1, remote: false))
        XCTAssertEqual(restored.logs.map(\.message), ["テスト通知"])
    }
}

extension NotificationTests {
    func testRetainedRoutineBookingsSurviveUnreadableScheduleAndColdStart() async throws {
        let store = try await open()
        let device = Device()
        device.reserveUnrelatedSlot()
        let coordinator = fixture(device)
        try await store.edit { $0["routines"] = [row("a", [6])] }
        await coordinator.bind(store)
        let expectedNext = try XCTUnwrap(coordinator.next)
        let original = Set(device.active.map(\.identifier))
        let id = try XCTUnwrap(original.first)
        XCTAssertEqual(original.count, 63)

        try await store.edit { $0["routines"] = [row("invalid", [1], "25:00")] }
        await coordinator.refresh()
        let restored = fixture(device)
        await restored.bind(store)
        for current in [coordinator, restored] {
            XCTAssertNotNil(current.issue)
            XCTAssertEqual(current.reserved, original.count)
            XCTAssertEqual(current.next, expectedNext)
            XCTAssertTrue(current.presentation(id: id, remote: false).contains(.banner))
            XCTAssertTrue(current.presentation(id: "other.feature", remote: false).isEmpty)
        }
        XCTAssertEqual(Set(device.active.map(\.identifier)), original)

        try await store.edit { $0["routines"] = [] }
        await restored.refresh()
        XCTAssertNil(restored.issue)
        XCTAssertNil(restored.next)
        XCTAssertEqual(restored.reserved, 0)
        XCTAssertTrue(restored.presentation(id: id, remote: false).isEmpty)
        XCTAssertEqual(Set(device.requests.keys), ["other.feature"])
    }
}

private final class RegistrationTokens: NotificationTokenService {
    var current = "first"
    var reads = 0
    var deletions = 0

    func token() async throws -> String {
        reads += 1
        return current
    }

    func deleteToken() async throws {
        deletions += 1
        current = "replacement"
    }
}

extension NotificationTests {
    func testTokenRenewalUsesNewTokenOrDeletesOnlyTheUnchangedToken() async throws {
        for previous in ["old", "first"] {
            let service = RegistrationTokens()
            let fresh = try await service.renew(replacing: previous, verify: {})
            XCTAssertEqual(fresh, previous == "first" ? "replacement" : "first")
            XCTAssertEqual(service.deletions, previous == "first" ? 1 : 0)
            XCTAssertEqual(service.reads, service.deletions + 1)
        }
    }

    func testTokenRenewalStopsAtEachSessionBoundary() async throws {
        for limit in 0...3 {
            let service = RegistrationTokens()
            do {
                _ = try await service.renew(replacing: "first") {
                    if service.reads + service.deletions == limit { throw CloudError.inactive }
                }
                XCTFail("利用者の切り替え後にトークンを返した")
            } catch CloudError.inactive {}
            XCTAssertEqual(service.reads + service.deletions, limit)
        }
    }
}

extension NotificationTests {
    func testSubscriptionRejectsInvalidCredentialsBeforeMakingARequest() throws {
        let expired = CloudCredentials(idToken: "identity", appCheck: "proof", expires: .distantPast)
        let missing = CloudCredentials(idToken: "identity", appCheck: "", expires: .distantFuture)
        for credentials in [expired, missing] {
            XCTAssertThrowsError(try Subscription.request(token: "device", rules: [], credentials: credentials))
        }
    }
}
