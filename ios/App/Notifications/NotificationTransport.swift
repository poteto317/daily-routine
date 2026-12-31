import Foundation

extension Subscription {
    @MainActor
    static func request(token: String, rules: [NotificationSchedule.Rule], credentials: PhotoCredentials) throws -> URLRequest {
        try credentials.validate()
        let project = PhotoTransfer.project
        guard let url = URL(string: "https://asia-northeast1-\(project).cloudfunctions.net/syncRoutines") else {
            throw CloudError.invalidPath
        }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.httpBody = try JSONEncoder().encode(body(token: token, rules: rules))
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer " + credentials.idToken, forHTTPHeaderField: "Authorization")
        request.setValue(credentials.appCheck, forHTTPHeaderField: "X-Firebase-AppCheck")
        return request
    }

    static func reply(status: Int, data: Data, expected: Int) -> Reply {
        guard let body = try? JSONDocument.decode(data, limit: 4096) else { return .uncertain }
        if status == 403, body["code"] == "subscription-owner-mismatch" { return .mismatch }
        guard status == 200, body["success"].bool == true, body["routinesCount"].int == expected,
              body.fields["error"] == nil else { return .uncertain }
        return .confirmed
    }
}

extension Subscription {
    @MainActor
    static func post(token: String, rules: [NotificationSchedule.Rule], credentials: PhotoCredentials,
                     configuration: URLSessionConfiguration = .ephemeral, verify: @MainActor () throws -> Void) async throws -> Reply {
        let request = try request(token: token, rules: rules, credentials: credentials)
        let options = URLSessionConfiguration.ephemeral
        options.protocolClasses = configuration.protocolClasses
        options.timeoutIntervalForResource = 15
        options.timeoutIntervalForRequest = 15
        options.urlCache = nil
        options.urlCredentialStorage = nil
        options.httpCookieStorage = nil
        options.httpShouldSetCookies = false
        let session = URLSession(configuration: options, delegate: RejectRedirects(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        try Task.checkCancellation()
        try verify()
        let (data, response) = try await session.data(for: request)
        try Task.checkCancellation()
        try verify()
        guard let http = response as? HTTPURLResponse, http.url == request.url,
              http.mimeType?.lowercased() == "application/json" else { return .uncertain }
        return reply(status: http.statusCode, data: data, expected: rules.count)
    }

    private final class RejectRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            task.cancel()
            completionHandler(nil)
        }
    }
}
