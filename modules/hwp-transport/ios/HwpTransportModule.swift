import ExpoModulesCore
import Foundation

struct HwpSocketError: Error, LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

/**
 * `HwpTransport` — panel HTTP transport with a per-instance TLS relaxation.
 *
 * T01 exposes `ping()` plus the trust-policy controls. The URLSession factory
 * and delegate below are the real implementation T05 will use for requests;
 * there is intentionally NO global "allow all certificates" switch.
 */
public class HwpTransportModule: Module {
  private let sessionFactory = HwpSessionFactory()
  private var sockets: [String: (session: URLSession, task: URLSessionWebSocketTask)] = [:]
  private let socketsLock = NSLock()

  public func definition() -> ModuleDefinition {
    Name("HwpTransport")

    Events("onSocketEvent")

    Constant("platform") {
      "ios"
    }

    AsyncFunction("ping") { () -> String in
      "hwp-transport/ios"
    }

    /// `host:port` is the only thing that gets relaxed. Disabling revokes it
    /// immediately for new challenges.
    AsyncFunction("setAllowSelfSigned") { (host: String, port: Int, enabled: Bool) in
      HwpTrustStore.shared.setAllowed(host: host, port: port, allowed: enabled)
    }

    AsyncFunction("getAllowedHosts") { () -> [String] in
      HwpTrustStore.shared.allowedKeys()
    }

    /**
     * Executes one HTTP request. Header/cookie/CSRF policy lives in JS
     * (`src/core/transport`); this method owns TLS, timeouts and byte transfer.
     */
    AsyncFunction("request") { (input: [String: Any]) -> [String: Any] in
      guard let urlString = input["url"] as? String,
            let url = URL(string: urlString) else {
        return Self.failure(code: "network", message: "Invalid request URL")
      }

      let timeoutMs = (input["timeoutMs"] as? NSNumber)?.doubleValue ?? 15_000
      var request = URLRequest(url: url)
      request.httpMethod = input["method"] as? String ?? "GET"
      request.timeoutInterval = max(timeoutMs, 1) / 1_000
      if let headers = input["headers"] as? [String: String] {
        for (name, value) in headers {
          request.setValue(value, forHTTPHeaderField: name)
        }
      }
      if let body = input["body"] as? String {
        request.httpBody = body.data(using: .utf8)
      }

      let session = self.sessionFactory.makeSession()
      let semaphore = DispatchSemaphore(value: 0)
      let lock = NSLock()
      var payload: [String: Any] = Self.failure(code: "network", message: "No response")

      let task = session.dataTask(with: request) { data, response, error in
        defer { semaphore.signal() }

        if let error {
          let classified = Self.classify(error)
          lock.lock()
          payload = Self.failure(code: classified.code, message: classified.message)
          lock.unlock()
          return
        }

        guard let httpResponse = response as? HTTPURLResponse else {
          lock.lock()
          payload = Self.failure(code: "network", message: "No HTTP response")
          lock.unlock()
          return
        }

        var headerMap: [String: String] = [:]
        for (key, value) in httpResponse.allHeaderFields {
          if let name = key as? String, let text = value as? String {
            headerMap[name] = text
          }
        }
        let cookies = HTTPCookie.cookies(withResponseHeaderFields: headerMap, for: url)
          .map { "\($0.name)=\($0.value)" }
        let text = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""

        lock.lock()
        payload = [
          "status": httpResponse.statusCode,
          "headers": headerMap,
          "body": text,
          "setCookieHeaders": cookies,
        ]
        lock.unlock()
      }

      task.resume()
      let wait = DispatchTime.now() + .milliseconds(Int(max(timeoutMs, 1)) + 5_000)
      if semaphore.wait(timeout: wait) == .timedOut {
        task.cancel()
        session.finishTasksAndInvalidate()
        return Self.failure(code: "timeout", message: "Request timed out")
      }
      session.finishTasksAndInvalidate()

      lock.lock()
      defer { lock.unlock() }
      return payload
    }

    /**
     * WebSocket on the same per-host trust policy. Frames arrive as
     * `onSocketEvent` events; `closeWebSocket` is idempotent.
     */
    AsyncFunction("openWebSocket") { (input: [String: Any]) -> String in
      guard let urlString = input["url"] as? String,
            let url = URL(string: urlString) else {
        throw HwpSocketError(message: "Invalid WebSocket URL")
      }

      var request = URLRequest(url: url)
      if let headers = input["headers"] as? [String: String] {
        for (name, value) in headers {
          request.setValue(value, forHTTPHeaderField: name)
        }
      }

      let session = self.sessionFactory.makeSession()
      let task = session.webSocketTask(with: request)
      let id = UUID().uuidString

      self.socketsLock.lock()
      self.sockets[id] = (session, task)
      self.socketsLock.unlock()

      task.resume()
      self.receive(id: id)
      return id
    }

    AsyncFunction("sendWebSocket") { (id: String, message: String) -> Bool in
      guard let entry = self.entry(id: id) else {
        return false
      }
      entry.task.send(.string(message)) { [weak self] error in
        if let error {
          self?.finish(id: id, reason: error.localizedDescription)
        }
      }
      return true
    }

    AsyncFunction("closeWebSocket") { (id: String) in
      guard let entry = self.take(id: id) else {
        return
      }
      entry.task.cancel(with: .normalClosure, reason: nil)
      entry.session.invalidateAndCancel()
    }
  }

  private func entry(id: String) -> (session: URLSession, task: URLSessionWebSocketTask)? {
    socketsLock.lock()
    defer { socketsLock.unlock() }
    return sockets[id]
  }

  private func take(id: String) -> (session: URLSession, task: URLSessionWebSocketTask)? {
    socketsLock.lock()
    defer { socketsLock.unlock() }
    return sockets.removeValue(forKey: id)
  }

  private func receive(id: String) {
    guard let entry = entry(id: id) else {
      return
    }
    entry.task.receive { [weak self] result in
      guard let self else { return }
      switch result {
      case .success(let message):
        switch message {
        case .string(let text):
          self.sendEvent("onSocketEvent", ["id": id, "type": "message", "data": text])
        case .data(let data):
          if let text = String(data: data, encoding: .utf8) {
            self.sendEvent("onSocketEvent", ["id": id, "type": "message", "data": text])
          }
        @unknown default:
          break
        }
        self.receive(id: id)
      case .failure(let error):
        self.finish(id: id, reason: error.localizedDescription)
      }
    }
  }

  private func finish(id: String, reason: String?) {
    guard let entry = take(id: id) else {
      return
    }
    entry.session.invalidateAndCancel()
    sendEvent("onSocketEvent", ["id": id, "type": "close", "reason": reason ?? ""])
  }

  private static func failure(code: String, message: String) -> [String: Any] {
    return [
      "status": 0,
      "headers": [String: String](),
      "body": "",
      "setCookieHeaders": [String](),
      "errorCode": code,
      "errorMessage": message,
    ]
  }

  private static func classify(_ error: Error) -> (code: String, message: String) {
    guard let urlError = error as? URLError else {
      return ("network", error.localizedDescription)
    }

    switch urlError.code {
    case .timedOut:
      return ("timeout", urlError.localizedDescription)
    case .serverCertificateUntrusted,
         .serverCertificateHasBadDate,
         .serverCertificateHasUnknownRoot,
         .serverCertificateNotYetValid,
         .clientCertificateRejected,
         .secureConnectionFailed:
      return ("tls", urlError.localizedDescription)
    default:
      return ("network", urlError.localizedDescription)
    }
  }
}
