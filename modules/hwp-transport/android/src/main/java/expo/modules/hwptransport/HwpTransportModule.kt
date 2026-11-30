package expo.modules.hwptransport

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.InterruptedIOException
import java.net.SocketTimeoutException
import java.security.cert.CertificateException
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLException
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * `HwpTransport` — panel HTTP transport with a per-instance TLS relaxation.
 *
 * Header/cookie/CSRF policy lives in JS (`src/core/transport`); this module
 * owns TLS, timeouts and byte transfer.
 */
class HwpTransportModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HwpTransport")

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
