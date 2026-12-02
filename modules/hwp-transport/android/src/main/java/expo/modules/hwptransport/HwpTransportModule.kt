package expo.modules.hwptransport

import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.InputStreamReader
import java.io.InterruptedIOException
import java.net.SocketTimeoutException
import java.security.cert.CertificateException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.SSLException
import okhttp3.Call
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString

/**
 * `HwpTransport` — panel HTTP/WebSocket/SSE transport with per-connection
 * `host:port` TLS relaxation.
 *
 * Header/cookie/CSRF policy lives in JS (`src/core/transport`); this module
 * owns TLS, timeouts, streaming reads and byte transfer.
 */
class HwpTransportModule : Module() {
  private data class ActiveEventStream(
    val call: Call,
    val cancelled: AtomicBoolean = AtomicBoolean(false),
  )

  private val sockets = ConcurrentHashMap<String, WebSocket>()
  private val eventStreams = ConcurrentHashMap<String, ActiveEventStream>()
  private val sseExecutor = Executors.newCachedThreadPool { runnable ->
    Thread(runnable, "hwp-sse-stream").apply { isDaemon = true }
  }

  override fun definition() = ModuleDefinition {
    Name("HwpTransport")

    Events("onSocketEvent", "onSseEvent")

    Constant("platform") {
      "android"
    }

    AsyncFunction("ping") {
      "hwp-transport/android"
    }

    // `host:port` is the only thing relaxed; disabling revokes it for new
    // handshakes (the hostname verifier re-checks the allow-list).
    AsyncFunction("setAllowSelfSigned") { host: String, port: Int, enabled: Boolean ->
      HwpTrustStore.setAllowed(host, port, enabled)
    }

    AsyncFunction("getAllowedHosts") {
      HwpTrustStore.allowedKeys()
    }

    AsyncFunction("request") { input: Map<String, Any?> ->
      val url = (input["url"] as? String)?.toHttpUrlOrNull()
        ?: return@AsyncFunction failure("network", "Invalid request URL")
      val method = (input["method"] as? String ?: "GET").uppercase()
      val timeoutMs = (input["timeoutMs"] as? Number)?.toLong() ?: 15_000L
      val allowSelfSigned = input["allowSelfSigned"] as? Boolean

      val baseClient = if (allowSelfSigned != null) {
        HwpClientFactory.clientFor(url.host, url.port, allowSelfSigned)
      } else {
        HwpClientFactory.clientFor(url.host, url.port)
      }
      val client = baseClient
        .newBuilder()
        .callTimeout(timeoutMs.coerceAtLeast(1), TimeUnit.MILLISECONDS)
        .build()

      val builder = Request.Builder().url(url)
      val headers = input["headers"] as? Map<*, *>
      headers?.forEach { (key, value) ->
        if (key is String && value is String) {
          builder.header(key, value)
        }
      }

      val mediaType = "application/json; charset=utf-8".toMediaType()
      val bodyText = input["body"] as? String
      val body = (bodyText ?: "").toRequestBody(mediaType)

      when (method) {
        "POST" -> builder.post(body)
        "PUT" -> builder.put(body)
        "PATCH" -> builder.patch(body)
        "DELETE" -> if (bodyText != null) builder.delete(body) else builder.delete()
        else -> builder.get()
      }

      try {
        client.newCall(builder.build()).execute().use { response ->
          val headerMap = mutableMapOf<String, String>()
          for (name in response.headers.names()) {
            headerMap[name] = response.headers.values(name).joinToString(", ")
          }
          mapOf<String, Any>(
            "status" to response.code,
            "headers" to headerMap,
            "body" to (response.body?.string() ?: ""),
            "setCookieHeaders" to response.headers.values("Set-Cookie"),
          )
        }
      } catch (error: Throwable) {
        val classified = classify(error)
        failure(classified.first, classified.second)
      }
    }

    // WebSocket bound to this connection's own `allowSelfSigned` and `host:port`.
    // Never consults the shared `HwpTrustStore`.
    AsyncFunction("openWebSocket") { input: Map<String, Any?> ->
      val url = parseWebSocketUrl(input["url"] as? String)
        ?: throw IllegalArgumentException("Invalid WebSocket URL")
      val allowSelfSigned = (input["allowSelfSigned"] as? Boolean) ?: false

      val builder = Request.Builder().url(url)
      (input["headers"] as? Map<*, *>)?.forEach { (key, value) ->
        if (key is String && value is String) {
          builder.header(key, value)
        }
      }

      val id = UUID.randomUUID().toString()
      val closed = AtomicBoolean(false)
      val client = HwpClientFactory.clientFor(url.host, url.port, allowSelfSigned)
      val socket = client.newWebSocket(builder.build(), object : WebSocketListener() {
        override fun onMessage(webSocket: WebSocket, text: String) {
          if (!closed.get()) {
            emitEvent(id, "message", text, null)
          }
        }

        override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
          if (!closed.get()) {
            emitEvent(id, "message", bytes.utf8(), null)
          }
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
          webSocket.close(code, reason)
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
          sockets.remove(id)
          if (closed.compareAndSet(false, true)) {
            emitEvent(id, "close", null, reason.ifEmpty { "closed ($code)" })
          }
        }

        override fun onFailure(webSocket: WebSocket, error: Throwable, response: Response?) {
          sockets.remove(id)
          if (closed.compareAndSet(false, true)) {
            emitEvent(id, "close", null, error.message ?: error.javaClass.simpleName)
          }
        }
      })
      if (closed.get()) {
        socket.cancel()
      } else {
        sockets[id] = socket
      }
      id
    }

    AsyncFunction("sendWebSocket") { id: String, message: String ->
      sockets[id]?.send(message) ?: false
    }

    AsyncFunction("closeWebSocket") { id: String ->
      sockets.remove(id)?.close(1000, "client closed")
      Unit
    }

    // Native SSE stream with per-connection headers and `host:port` TLS policy.
    // Validates HTTP 2xx + `text/event-stream` before streaming chunks as `onSseEvent`.
    AsyncFunction("openEventStream") { input: Map<String, Any?> ->
      val url = (input["url"] as? String)?.toHttpUrlOrNull()
        ?: throw IllegalArgumentException("Invalid event stream URL")
      val allowSelfSigned = (input["allowSelfSigned"] as? Boolean) ?: false

      val method = ((input["method"] as? String) ?: "GET").uppercase()
      val bodyText = input["body"] as? String
      val requestBody = bodyText?.toRequestBody("application/json".toMediaType())
      val builder = Request.Builder().url(url).method(method, requestBody)
      (input["headers"] as? Map<*, *>)?.forEach { (key, value) ->
        if (key is String && value is String && !key.equals("Accept", ignoreCase = true)) {
          builder.header(key, value)
        }
      }
      builder.header("Accept", "text/event-stream")
      builder.header("Cache-Control", "no-cache")

      val id = UUID.randomUUID().toString()
      val client = HwpClientFactory.clientFor(url.host, url.port, allowSelfSigned)
        .newBuilder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .callTimeout(0, TimeUnit.MILLISECONDS)
        .build()

      val call = client.newCall(builder.build())
      val handle = ActiveEventStream(call = call)
      eventStreams[id] = handle

      sseExecutor.execute {
        runEventStream(id, handle)
      }
      id
    }

    AsyncFunction("closeEventStream") { id: String ->
      val handle = eventStreams.remove(id)
      if (handle != null) {
        handle.cancelled.set(true)
        handle.call.cancel()
      }
      Unit
    }

    OnDestroy {
      cleanupAll()
    }
  }

  private fun runEventStream(id: String, handle: ActiveEventStream) {
    try {
      handle.call.execute().use { response ->
        if (handle.cancelled.get()) {
          return
        }

        val status = response.code
        if (status !in 200..299) {
          if (handle.cancelled.compareAndSet(false, true)) {
            emitSseEvent(
              id = id,
              type = "error",
              status = status,
              errorCode = "http",
              errorMessage = "Unexpected log response status: $status",
            )
          }
          return
        }

        val contentType = response.header("Content-Type") ?: ""
        if (!isEventStreamContentType(contentType)) {
          if (handle.cancelled.compareAndSet(false, true)) {
            emitSseEvent(
              id = id,
              type = "error",
              status = status,
              contentType = contentType,
              errorCode = "content-type",
              errorMessage = "Unexpected log response content-type: ${contentType.ifEmpty { "(none)" }}",
            )
          }
          return
        }

        val body = response.body
        if (body == null) {
          if (handle.cancelled.compareAndSet(false, true)) {
            emitSseEvent(
              id = id,
              type = "error",
              status = status,
              errorCode = "network",
              errorMessage = "Log response has no readable body",
            )
          }
          return
        }

        emitSseEvent(
          id = id,
          type = "open",
          status = status,
          contentType = contentType,
        )

        InputStreamReader(body.byteStream(), Charsets.UTF_8).use { reader ->
          val buffer = CharArray(4096)
          while (!handle.cancelled.get()) {
            val count = reader.read(buffer)
            if (count == -1) {
              break
            }
            if (count > 0 && !handle.cancelled.get()) {
              emitSseEvent(id = id, type = "chunk", data = String(buffer, 0, count))
            }
          }
        }

        if (handle.cancelled.compareAndSet(false, true)) {
          emitSseEvent(id = id, type = "close")
        }
      }
    } catch (error: Throwable) {
      if (handle.cancelled.compareAndSet(false, true)) {
        val classified = classify(error)
        emitSseEvent(
          id = id,
          type = "error",
          errorCode = classified.first,
          errorMessage = classified.second,
        )
      }
    } finally {
      eventStreams.remove(id, handle)
    }
  }

  private fun cleanupAll() {
    sockets.keys.toList().forEach { id ->
      sockets.remove(id)?.close(1000, "module destroyed")
    }
    eventStreams.keys.toList().forEach { id ->
      eventStreams.remove(id)?.let { handle ->
        handle.cancelled.set(true)
        handle.call.cancel()
      }
    }
    sseExecutor.shutdownNow()
  }

  private fun emitEvent(id: String, type: String, data: String?, reason: String?) {
    val body = Bundle().apply {
      putString("id", id)
      putString("type", type)
      if (data != null) putString("data", data)
      if (reason != null) putString("reason", reason)
    }
    sendEvent("onSocketEvent", body)
  }

  private fun emitSseEvent(
    id: String,
    type: String,
    data: String? = null,
    status: Int? = null,
    contentType: String? = null,
    errorCode: String? = null,
    errorMessage: String? = null,
  ) {
    val body = Bundle().apply {
      putString("id", id)
      putString("type", type)
      if (data != null) putString("data", data)
      if (status != null) putInt("status", status)
      if (contentType != null) putString("contentType", contentType)
      if (errorCode != null) putString("errorCode", errorCode)
      if (errorMessage != null) putString("errorMessage", errorMessage)
    }
    sendEvent("onSseEvent", body)
  }

  private fun failure(code: String, message: String): Map<String, Any> = mapOf(
    "status" to 0,
    "headers" to emptyMap<String, String>(),
    "body" to "",
    "setCookieHeaders" to emptyList<String>(),
    "errorCode" to code,
    "errorMessage" to message,
  )

  private fun classify(error: Throwable): Pair<String, String> = when (error) {
    is SocketTimeoutException, is InterruptedIOException ->
      "timeout" to (error.message ?: "Request timed out")
    is SSLException, is CertificateException ->
      "tls" to (error.message ?: "TLS verification failed")
    else -> "network" to (error.message ?: error.javaClass.simpleName)
  }

  companion object {
    /**
     * Parses `ws://` and `wss://` URLs into OkHttp `HttpUrl` (`http://`/`https://`)
     * because `HttpUrl.toHttpUrlOrNull()` rejects `ws`/`wss` schemes directly.
     */
    internal fun parseWebSocketUrl(rawUrl: String?): HttpUrl? {
      val trimmed = rawUrl?.trim() ?: return null
      val httpEquivalent = when {
        trimmed.startsWith("ws://", ignoreCase = true) -> "http://" + trimmed.substring(5)
        trimmed.startsWith("wss://", ignoreCase = true) -> "https://" + trimmed.substring(6)
        else -> return null
      }
      return httpEquivalent.toHttpUrlOrNull()
    }

    internal fun isEventStreamContentType(contentType: String?): Boolean {
      if (contentType == null) {
        return false
      }
      val mediaType = contentType.substringBefore(';').trim().lowercase()
      return mediaType == "text/event-stream"
    }
  }
}
