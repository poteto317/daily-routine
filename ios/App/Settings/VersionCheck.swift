import Foundation

enum VersionCheck: Equatable {
    case current, ahead, update(String, Int), unavailable

    var message: String {
        switch self {
        case .current: "最新版です。"
        case .ahead: "公開版より新しいビルドです。"
        case .update(let name, let number): "新しいバージョン \(name)（ビルド \(number)）があります。"
        case .unavailable: "更新を確認できません。公開前か、通信に失敗しました。"
        }
    }

    static func compare(_ info: J, installed: Int) -> Self {
        guard installed > 0, let build = info["build"].int, (1...Int(Int32.max)).contains(build),
              let name = info["version"].string, name.utf8.count <= 50,
              name.wholeMatch(of: #/[0-9]+(?:\.[0-9]+){1,2}/#) != nil else { return .unavailable }
        if build == installed { return .current }
        return build > installed ? .update(name, build) : .ahead
    }

    static func response(_ data: Data, status: Int, installed: Int) -> Self {
        guard status == 200, let json = try? JSONStructure.decode(data, limit: 4096) else { return .unavailable }
        return compare(json, installed: installed)
    }

    /// 更新ボタンからだけ呼ぶ。シミュレータの UI 試験では外部通信しない。
    static func check(installed: Int) async -> Self {
        #if targetEnvironment(simulator)
        return .unavailable
        #else
        guard AppLaunch.current != .testHost else { return .unavailable }
        return await check(installed: installed, configuration: .ephemeral)
        #endif
    }

    static func check(installed: Int, configuration: URLSessionConfiguration) async -> Self {
        guard let url = URL(string: "https://daily-routine-murex.vercel.app/ios-version.json") else { return .unavailable }
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = configuration.protocolClasses
        config.urlCache = nil
        config.urlCredentialStorage = nil
        config.httpCookieStorage = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 10
        config.timeoutIntervalForResource = 20
        let session = URLSession(configuration: config, delegate: VersionPolicy(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        do {
            var request = URLRequest(url: url)
            request.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
            try Task.checkCancellation()
            let (bytes, reply) = try await session.bytes(for: request)
            guard let http = reply as? HTTPURLResponse, http.statusCode == 200,
                  http.mimeType == "application/json", http.expectedContentLength <= 4096 else { return .unavailable }
            var body = Data()
            for try await byte in bytes {
                guard body.count < 4096 else { return .unavailable }
                body.append(byte)
            }
            try Task.checkCancellation()
            return response(body, status: http.statusCode, installed: installed)
        } catch { return .unavailable }
    }
}

private final class VersionPolicy: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        task.cancel()
        completionHandler(nil)
    }
}
