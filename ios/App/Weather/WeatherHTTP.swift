import Foundation

/// 予報と地名検索のみに使う。リクエストごとにキャッシュ・Cookie・資格情報を持たない通信を作る。
enum WeatherHTTP {
    static func get(_ url: URL, configuration: URLSessionConfiguration = .ephemeral) async throws -> J {
        guard url.scheme == "https", url.user == nil, url.password == nil, url.port == nil,
              (url.host == "api.open-meteo.com" && url.path == "/v1/forecast")
                || (url.host == "geocoding-api.open-meteo.com" && url.path == "/v1/search") else {
            throw WeatherError.invalid
        }
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = configuration.protocolClasses
        config.timeoutIntervalForRequest = 10
        config.timeoutIntervalForResource = 10
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.urlCredentialStorage = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        let session = URLSession(configuration: config, delegate: WeatherSessionPolicy(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpShouldHandleCookies = false
        try Task.checkCancellation()
        let (bytes, response) = try await session.bytes(for: request)
        let limit = 256 * 1024
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { throw WeatherError.failed }
        guard http.mimeType == "application/json", http.expectedContentLength <= Int64(limit)
        else { throw WeatherError.invalid }
        var data = Data()
        for try await byte in bytes {
            guard data.count < limit else { throw WeatherError.invalid }
            data.append(byte)
        }
        try Task.checkCancellation()
        guard let value = try? JSONStructure.decode(data, limit: limit), case .object = value else { throw WeatherError.invalid }
        return value
    }
}

private final class WeatherSessionPolicy: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        task.cancel()
        completionHandler(nil)
    }
}
