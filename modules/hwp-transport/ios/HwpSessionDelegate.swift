import Foundation

/**
 * Per-connection TLS trust policy.
 *
 * - `.strict`: system trust anchors only; never consults `HwpTrustStore.shared`.
 * - `.allowSelfSigned(host:port:)`: system trust first, falling back ONLY when
 *   the challenge matches this exact `host:port`. Never consults or mutates
 *   `HwpTrustStore.shared`, eliminating cross-talk between concurrent connections.
 * - `.trustStore`: legacy fallback for HTTP `request` callers that omit
 *   `allowSelfSigned` and configure `setAllowSelfSigned` separately.
 */
enum HwpTrustPolicy: Equatable, Hashable {
  case strict
  case allowSelfSigned(host: String, port: Int)
  case trustStore

  func allowsUntrustedServer(host: String, port: Int) -> Bool {
    switch self {
    case .strict:
      return false
    case .allowSelfSigned(let allowedHost, let allowedPort):
      return HwpTrustStore.key(host: host, port: port)
        == HwpTrustStore.key(host: allowedHost, port: allowedPort)
    case .trustStore:
      return HwpTrustStore.shared.isAllowed(host: host, port: port)
    }
  }

  func handleServerTrustChallenge(
    _ challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
          let serverTrust = challenge.protectionSpace.serverTrust else {
      completionHandler(.performDefaultHandling, nil)
      return
    }

    var evaluationError: CFError?
    if SecTrustEvaluateWithError(serverTrust, &evaluationError) {
      completionHandler(.useCredential, URLCredential(trust: serverTrust))
      return
    }

    let host = challenge.protectionSpace.host
    let port = challenge.protectionSpace.port
    guard allowsUntrustedServer(host: host, port: port) else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }

    // Explicit per-connection relaxation only. The credential is scoped to this
    // challenge; nothing leaks to other hosts or sessions.
    completionHandler(.useCredential, URLCredential(trust: serverTrust))
  }
}

/**
 * URLSession delegate bound to a single connection's `HwpTrustPolicy`.
 */
final class HwpSessionDelegate: NSObject, URLSessionDelegate {
  let policy: HwpTrustPolicy

  init(policy: HwpTrustPolicy = .trustStore) {
    self.policy = policy
    super.init()
  }

  func urlSession(
    _ session: URLSession,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    policy.handleServerTrustChallenge(challenge, completionHandler: completionHandler)
  }
}

/// Incremental UTF-8 decoder that buffers at most 3 trailing incomplete bytes
/// across `URLSessionDataDelegate` chunks so multi-byte characters are never split.
struct HwpUtf8ChunkDecoder {
  private var pending = Data()

  mutating func decode(_ chunk: Data) -> String {
    guard !chunk.isEmpty else { return "" }
    pending.append(chunk)

    let splitIndex = completePrefixLength(in: pending)
    guard splitIndex > 0 else { return "" }

    let complete = pending.prefix(splitIndex)
    pending = Data(pending.dropFirst(splitIndex))
    return String(decoding: complete, as: UTF8.self)
  }

  mutating func flush() -> String {
    guard !pending.isEmpty else { return "" }
    let remaining = pending
    pending.removeAll(keepingCapacity: false)
    return String(decoding: remaining, as: UTF8.self)
  }

  private func completePrefixLength(in data: Data) -> Int {
    let count = data.count
    guard count > 0 else { return 0 }

    let lastByte = data[count - 1]
    if lastByte < 0x80 {
      return count
    }

    // Walk back up to 3 bytes to locate the leading byte of a trailing sequence.
    let lookback = min(count, 4)
    for offset in 1...lookback {
      let idx = count - offset
      let byte = data[idx]
      if (byte & 0xC0) != 0x80 {
        let expectedLength: Int
        if (byte & 0xE0) == 0xC0 {
          expectedLength = 2
        } else if (byte & 0xF0) == 0xE0 {
          expectedLength = 3
        } else if (byte & 0xF8) == 0xF0 {
          expectedLength = 4
        } else {
          // Invalid leading byte; let UTF-8 replacement handle it immediately.
          return count
        }
        return offset < expectedLength ? idx : count
      }
    }

    // More than 3 continuation bytes with no leader; invalid sequence, emit all.
    return count
  }
}

enum HwpStreamValidation {
  static func resolvedPort(for url: URL) -> Int? {
    if let port = url.port {
      return port
    }
    switch url.scheme?.lowercased() {
    case "https", "wss":
      return 443
    case "http", "ws":
      return 80
    default:
      return nil
    }
  }

  static func isValidWebSocketURL(_ url: URL) -> Bool {
    guard let scheme = url.scheme?.lowercased(),
          scheme == "ws" || scheme == "wss",
          let host = url.host,
          !host.isEmpty else {
      return false
    }
    return resolvedPort(for: url) != nil
  }

  static func isValidHttpURL(_ url: URL) -> Bool {
    guard let scheme = url.scheme?.lowercased(),
          scheme == "http" || scheme == "https",
          let host = url.host,
          !host.isEmpty else {
      return false
    }
    return resolvedPort(for: url) != nil
  }

  static func isEventStreamContentType(_ contentType: String?) -> Bool {
    guard let contentType else { return false }
    let mediaType = contentType
      .split(separator: ";", maxSplits: 1, omittingEmptySubsequences: false)
      .first?
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .lowercased()
    return mediaType == "text/event-stream"
  }
}

/**
 * Streaming SSE `URLSessionDataDelegate` bound to one connection's `HwpTrustPolicy`.
 *
 * Validates HTTP 2xx status and `text/event-stream` content-type on header receipt
 * before streaming UTF-8 chunks, and supports idempotent cancellation/cleanup.
 */
final class HwpEventStreamDelegate: NSObject, URLSessionDataDelegate {
  private let id: String
  private let policy: HwpTrustPolicy
  private let onEvent: ([String: Any]) -> Void
  private let onFinished: () -> Void
  private let classifyError: (Error) -> (code: String, message: String)

  private let lock = NSLock()
  private var closed = false
  private var opened = false
  private var decoder = HwpUtf8ChunkDecoder()
  private var connectTimeoutItem: DispatchWorkItem?

  init(
    id: String,
    policy: HwpTrustPolicy,
    classifyError: @escaping (Error) -> (code: String, message: String),
    onEvent: @escaping ([String: Any]) -> Void,
    onFinished: @escaping () -> Void
  ) {
    self.id = id
    self.policy = policy
    self.classifyError = classifyError
    self.onEvent = onEvent
    self.onFinished = onFinished
    super.init()
  }

  func scheduleConnectTimeout(seconds: TimeInterval, onTimeout: @escaping () -> Void) {
    let workItem = DispatchWorkItem { [weak self] in
      guard let self else { return }
      let shouldFail: Bool = self.withLock {
        guard !self.closed && !self.opened else { return false }
        self.closed = true
        self.connectTimeoutItem = nil
        return true
      }
      guard shouldFail else { return }
      onTimeout()
      self.onFinished()
      self.onEvent([
        "id": self.id,
        "type": "error",
        "errorCode": "timeout",
        "errorMessage": "Event stream connection timed out",
      ])
    }

    withLock {
      connectTimeoutItem?.cancel()
      connectTimeoutItem = workItem
    }
    DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + seconds, execute: workItem)
  }

  func markClosed() {
    withLock {
      closed = true
      connectTimeoutItem?.cancel()
      connectTimeoutItem = nil
    }
  }

  func urlSession(
    _ session: URLSession,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    policy.handleServerTrustChallenge(challenge, completionHandler: completionHandler)
  }

  func urlSession(
    _ session: URLSession,
    dataTask: URLSessionDataTask,
    didReceive response: URLResponse,
    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void
  ) {
    let alreadyClosed: Bool = withLock {
      connectTimeoutItem?.cancel()
      connectTimeoutItem = nil
      return closed
    }
    if alreadyClosed {
      completionHandler(.cancel)
      return
    }

    guard let httpResponse = response as? HTTPURLResponse else {
      finishWithError(
        payload: [
          "id": id,
          "type": "error",
          "errorCode": "network",
          "errorMessage": "No HTTP response",
        ],
        completionHandler: completionHandler
      )
      return
    }

    let status = httpResponse.statusCode
    guard (200..<300).contains(status) else {
      finishWithError(
        payload: [
          "id": id,
          "type": "error",
          "errorCode": "http",
          "status": status,
          "errorMessage": "Unexpected log response status: \(status)",
        ],
        completionHandler: completionHandler
      )
      return
    }

    let contentType = httpResponse.value(forHTTPHeaderField: "Content-Type") ?? ""
    guard HwpStreamValidation.isEventStreamContentType(contentType) else {
      let displayType = contentType.isEmpty ? "(none)" : contentType
      finishWithError(
        payload: [
          "id": id,
          "type": "error",
          "errorCode": "content-type",
          "status": status,
          "contentType": contentType,
          "errorMessage": "Unexpected log response content-type: \(displayType)",
        ],
        completionHandler: completionHandler
      )
      return
    }

    let shouldOpen: Bool = withLock {
      guard !closed else { return false }
      opened = true
      return true
    }
    guard shouldOpen else {
      completionHandler(.cancel)
      return
    }

    onEvent([
      "id": id,
      "type": "open",
      "status": status,
      "contentType": contentType,
    ])
    completionHandler(.allow)
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    let text: String? = withLock {
      guard !closed else { return nil }
      return decoder.decode(data)
    }
    if let text, !text.isEmpty {
      onEvent(["id": id, "type": "chunk", "data": text])
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    let result: (shouldEmit: Bool, trailing: String) = withLock {
      connectTimeoutItem?.cancel()
      connectTimeoutItem = nil
      guard !closed else { return (false, "") }
      closed = true
      return (true, error == nil ? decoder.flush() : "")
    }
    guard result.shouldEmit else { return }

    onFinished()

    if let error {
      let classified = classifyError(error)
      onEvent([
        "id": id,
        "type": "error",
        "errorCode": classified.code,
        "errorMessage": classified.message,
      ])
      return
    }

    if !result.trailing.isEmpty {
      onEvent(["id": id, "type": "chunk", "data": result.trailing])
    }
    onEvent(["id": id, "type": "close"])
  }

  private func finishWithError(
    payload: [String: Any],
    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void
  ) {
    let shouldEmit: Bool = withLock {
      guard !closed else { return false }
      closed = true
      return true
    }
    completionHandler(.cancel)
    guard shouldEmit else { return }
    onFinished()
    onEvent(payload)
  }

  private func withLock<T>(_ body: () -> T) -> T {
    lock.lock()
    defer { lock.unlock() }
    return body()
  }
}

/// Cookie storage stays in JS (`CookieJar`) so each server instance owns its
/// jar; URLSession must not keep a second, process-wide store.
final class HwpSessionFactory {
  private let configuration: URLSessionConfiguration
  private let streamConfiguration: URLSessionConfiguration
  private let sessionsLock = NSLock()
  private var sessionsByPolicy: [HwpTrustPolicy: URLSession] = [:]
  private var delegatesByPolicy: [HwpTrustPolicy: HwpSessionDelegate] = [:]

  init() {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieStorage = nil
    configuration.httpShouldSetCookies = false
    configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
    self.configuration = configuration

    let streamConfig = URLSessionConfiguration.ephemeral
    streamConfig.httpCookieStorage = nil
    streamConfig.httpShouldSetCookies = false
    streamConfig.requestCachePolicy = .reloadIgnoringLocalCacheData
    // Keep follow=true SSE streams alive across quiet intervals; initial
    // response-header timeout is enforced separately by `HwpEventStreamDelegate`.
    streamConfig.timeoutIntervalForRequest = 60 * 60 * 24
    streamConfig.timeoutIntervalForResource = 60 * 60 * 24 * 7
    self.streamConfiguration = streamConfig
  }

  static func resolveTrustPolicy(
    url: URL,
    allowSelfSigned: Bool?,
    fallbackToStore: Bool
  ) -> HwpTrustPolicy {
    if let allowSelfSigned {
      guard allowSelfSigned,
            let host = url.host,
            !host.isEmpty,
            let port = HwpStreamValidation.resolvedPort(for: url) else {
        return .strict
      }
      return .allowSelfSigned(host: host, port: port)
    }
    return fallbackToStore ? .trustStore : .strict
  }

  func makeSession(policy: HwpTrustPolicy = .trustStore) -> URLSession {
    sessionsLock.lock()
    defer { sessionsLock.unlock() }
    if let existing = sessionsByPolicy[policy] {
      return existing
    }
    let delegate = HwpSessionDelegate(policy: policy)
    let session = URLSession(configuration: configuration, delegate: delegate, delegateQueue: nil)
    sessionsByPolicy[policy] = session
    delegatesByPolicy[policy] = delegate
    return session
  }

  func makeEventStreamSession(delegate: HwpEventStreamDelegate) -> URLSession {
    let queue = OperationQueue()
    queue.name = "com.hw618.hwpanel.sse"
    queue.maxConcurrentOperationCount = 1
    return URLSession(configuration: streamConfiguration, delegate: delegate, delegateQueue: queue)
  }
}
