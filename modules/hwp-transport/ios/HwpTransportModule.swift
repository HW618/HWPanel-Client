import ExpoModulesCore
import Foundation

struct HwpSocketError: Error, LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

/**
 * `HwpTransport` — panel HTTP/WebSocket/SSE transport with per-connection
 * `host:port` TLS relaxation.
 *
 * There is intentionally NO global "allow all certificates" switch.
 */
public class HwpTransportModule: Module {
  private struct ActiveEventStream {
    let session: URLSession
    let task: URLSessionDataTask
    let delegate: HwpEventStreamDelegate
  }

  private let sessionFactory = HwpSessionFactory()
  private var sockets: [String: (session: URLSession, task: URLSessionWebSocketTask)] = [:]
  private let socketsLock = NSLock()
  private var eventStreams: [String: ActiveEventStream] = [:]
  private let eventStreamsLock = NSLock()

  public func definition() -> ModuleDefinition {
    Name("HwpTransport")

    Events("onSocketEvent", "onSseEvent")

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
      HwpTrustStore.shared.allowedKeysSnapshot()
    }

    /**
     * Executes one HTTP request. Header/cookie/CSRF policy lives in JS
     * (`src/core/transport`); this method owns TLS, timeouts and byte transfer.
     */
    AsyncFunction("request") { (input: [String: Any]) -> [String: Any] in
      guard let urlString = input["url"] as? String,
            let url = URL(string: urlString),
            HwpStreamValidation.isValidHttpURL(url) else {
        return Self.failure(code: "network", message: "Invalid request URL")
      }

      let timeoutMs = (input["timeoutMs"] as? NSNumber)?.doubleValue ?? 15_000
      let policy = HwpSessionFactory.resolveTrustPolicy(
        url: url,
        allowSelfSigned: input["allowSelfSigned"] as? Bool,
        fallbackToStore: true
      )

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

      let session = self.sessionFactory.makeSession(policy: policy)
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
     * WebSocket bound to this connection's own `allowSelfSigned` and `host:port`.
     * Never consults the shared `HwpTrustStore`.
     */
    AsyncFunction("openWebSocket") { (input: [String: Any]) -> String in
      guard let urlString = input["url"] as? String,
            let url = URL(string: urlString),
            HwpStreamValidation.isValidWebSocketURL(url) else {
        throw HwpSocketError(message: "Invalid WebSocket URL")
      }

      let policy = HwpSessionFactory.resolveTrustPolicy(
        url: url,
        allowSelfSigned: input["allowSelfSigned"] as? Bool,
        fallbackToStore: false
      )

      var request = URLRequest(url: url)
      if let headers = input["headers"] as? [String: String] {
        for (name, value) in headers {
          request.setValue(value, forHTTPHeaderField: name)
        }
      }

      let session = self.sessionFactory.makeSession(policy: policy)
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

    /**
     * Native SSE stream with per-connection headers and `host:port` TLS policy.
     * Validates HTTP 2xx + `text/event-stream` before streaming chunks as `onSseEvent`.
     */
    AsyncFunction("openEventStream") { (input: [String: Any]) -> String in
      guard let urlString = input["url"] as? String,
            let url = URL(string: urlString),
            HwpStreamValidation.isValidHttpURL(url) else {
        throw HwpSocketError(message: "Invalid event stream URL")
      }

      let policy = HwpSessionFactory.resolveTrustPolicy(
        url: url,
        allowSelfSigned: input["allowSelfSigned"] as? Bool,
        fallbackToStore: false
      )

      var request = URLRequest(url: url)
      request.httpMethod = input["method"] as? String ?? "GET"
      if let body = input["body"] as? String {
        request.httpBody = body.data(using: .utf8)
      }
      request.cachePolicy = .reloadIgnoringLocalCacheData
      if let headers = input["headers"] as? [String: String] {
        for (name, value) in headers where name.caseInsensitiveCompare("Accept") != .orderedSame {
          request.setValue(value, forHTTPHeaderField: name)
        }
      }
      request.setValue("text/event-stream", forHTTPHeaderField: "Accept")
      request.setValue("no-cache", forHTTPHeaderField: "Cache-Control")

      let id = UUID().uuidString
      let delegate = HwpEventStreamDelegate(
        id: id,
        policy: policy,
        classifyError: { Self.classify($0) },
        onEvent: { [weak self] payload in
          self?.sendEvent("onSseEvent", payload)
        },
        onFinished: { [weak self] in
          if let finished = self?.takeEventStream(id: id) {
            finished.session.invalidateAndCancel()
          }
        }
      )

      let session = self.sessionFactory.makeEventStreamSession(delegate: delegate)
      let task = session.dataTask(with: request)
      let active = ActiveEventStream(session: session, task: task, delegate: delegate)

      self.eventStreamsLock.lock()
      self.eventStreams[id] = active
      self.eventStreamsLock.unlock()

      delegate.scheduleConnectTimeout(seconds: 15) {
        task.cancel()
      }
      task.resume()
      return id
    }

    AsyncFunction("closeEventStream") { (id: String) in
      guard let entry = self.takeEventStream(id: id) else {
        return
      }
      entry.delegate.markClosed()
      entry.task.cancel()
      entry.session.invalidateAndCancel()
    }

    OnDestroy {
      self.cleanupAll()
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

  private func takeEventStream(id: String) -> ActiveEventStream? {
    eventStreamsLock.lock()
    defer { eventStreamsLock.unlock() }
    return eventStreams.removeValue(forKey: id)
  }

  private func cleanupAll() {
    socketsLock.lock()
    let activeSockets = sockets
    sockets.removeAll()
    socketsLock.unlock()

    for (_, entry) in activeSockets {
      entry.task.cancel(with: .normalClosure, reason: nil)
      entry.session.invalidateAndCancel()
    }

    eventStreamsLock.lock()
    let activeStreams = eventStreams
    eventStreams.removeAll()
    eventStreamsLock.unlock()

    for (_, entry) in activeStreams {
      entry.delegate.markClosed()
      entry.task.cancel()
      entry.session.invalidateAndCancel()
    }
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

  static func classify(_ error: Error) -> (code: String, message: String) {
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
