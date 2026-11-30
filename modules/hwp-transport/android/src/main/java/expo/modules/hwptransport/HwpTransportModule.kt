package expo.modules.hwptransport

import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.InterruptedIOException
import java.net.SocketTimeoutException
import java.security.cert.CertificateException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLException
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

/**
 * `HwpTransport` — panel HTTP transport with a per-instance TLS relaxation.
 *
 * Header/cookie/CSRF policy lives in JS (`src/core/transport`); this module
 * owns TLS, timeouts and byte transfer.
 */
class HwpTransportModule : Module() {
  private val sockets = ConcurrentHashMap<String, WebSocket>()

  override fun definition() = ModuleDefinition {
    Name("HwpTransport")

    Events("onSocketEvent")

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

      val client = HwpClientFactory.clientFor(url.host, url.port)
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

    // WebSocket on the same per-host trust policy; frames arrive as events.
    AsyncFunction("openWebSocket") { input: Map<String, Any?> ->
      val url = (input["url"] as? String)?.toHttpUrlOrNull()
        ?: throw IllegalArgumentException("Invalid WebSocket URL")
      val builder = Request.Builder().url(url)
      (input["headers"] as? Map<*, *>)?.forEach { (key, value) ->
        if (key is String && value is String) {
          builder.header(key, value)
        }
      }

      val id = UUID.randomUUID().toString()
      val client = HwpClientFactory.clientFor(url.host, url.port)
      val socket = client.newWebSocket(builder.build(), object : WebSocketListener() {
        override fun onMessage(webSocket: WebSocket, text: String) {
          emitEvent(id, "message", text, null)
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
          sockets.remove(id)
          emitEvent(id, "close", null, reason.ifEmpty { "closed ($code)" })
        }

        override fun onFailure(webSocket: WebSocket, error: Throwable, response: Response?) {
          sockets.remove(id)
          emitEvent(id, "close", null, error.message ?: error.javaClass.simpleName)
        }
      })
      sockets[id] = socket
      id
    }

    AsyncFunction("sendWebSocket") { id: String, message: String ->
      sockets[id]?.send(message) ?: false
    }

    AsyncFunction("closeWebSocket") { id: String ->
      sockets.remove(id)?.close(1000, "client closed")
      Unit
    }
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
}
