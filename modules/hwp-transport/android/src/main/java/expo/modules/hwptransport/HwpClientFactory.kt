package expo.modules.hwptransport

import java.net.Socket
import java.security.KeyStore
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLEngine
import javax.net.ssl.SSLSocket
import javax.net.ssl.TrustManager
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509ExtendedTrustManager
import javax.net.ssl.X509TrustManager
import okhttp3.OkHttpClient

/**
 * One strict client for normal endpoints, plus lazily built relaxed clients
 * scoped strictly to a single `host:port`.
 *
 * Explicit per-connection callers (`clientFor(host, port, allowSelfSigned)`)
 * NEVER consult or mutate `HwpTrustStore`, so concurrent connections targeting
 * the same `host:port` with different TLS settings cannot cross-talk.
 *
 * The 2-arg `clientFor(host, port)` overload exists only for legacy HTTP
 * callers that omit `allowSelfSigned` and rely on `setAllowSelfSigned()`.
 */
object HwpClientFactory {
  private const val CONNECT_TIMEOUT_MS = 15_000L

  private val strictClient: OkHttpClient by lazy {
    OkHttpClient.Builder()
      .connectTimeout(CONNECT_TIMEOUT_MS, TimeUnit.MILLISECONDS)
      .build()
  }

  /** Clients bound to an explicit per-connection `allowSelfSigned = true` for one `host:port`. */
  private val scopedRelaxedClients = ConcurrentHashMap<String, OkHttpClient>()

  /** Legacy clients whose relaxation is gated dynamically by `HwpTrustStore`. */
  private val storeRelaxedClients = ConcurrentHashMap<String, OkHttpClient>()

  /** Per-call clients keyed by trust scope plus `callTimeout`; keeps one pool per scope. */
  private val callClients = ConcurrentHashMap<String, OkHttpClient>()

  /**
   * Returns a client strictly bound to this connection's `allowSelfSigned` flag.
   * Never reads `HwpTrustStore`.
   */
  fun clientFor(host: String, port: Int, allowSelfSigned: Boolean): OkHttpClient {
    if (!allowSelfSigned) {
      return strictClient
    }
    val normalizedHost = HwpTrustStore.normalize(host)
    val key = HwpTrustStore.key(normalizedHost, port)
    return scopedRelaxedClients.getOrPut(key) {
      buildRelaxedClient(normalizedHost, port) { true }
    }
  }

  /**
   * Returns a cached client for one blocking call, keyed by trust scope
   * (`host`, `port`, `allowSelfSigned`) plus `timeoutMs`. A null
   * `allowSelfSigned` keeps the legacy `HwpTrustStore`-gated base client;
   * a relaxed base stays strictly bound to its single `host:port`.
   */
  fun clientForCall(
    host: String,
    port: Int,
    allowSelfSigned: Boolean?,
    timeoutMs: Long,
  ): OkHttpClient {
    val callTimeoutMs = timeoutMs.coerceAtLeast(1)
    val normalizedHost = HwpTrustStore.normalize(host)
    // The legacy store-gated base can flip when the trust store changes, so
    // its derived clients stay uncached; JS always passes an explicit flag.
    if (allowSelfSigned == null) {
      return clientFor(normalizedHost, port)
        .newBuilder()
        .callTimeout(callTimeoutMs, TimeUnit.MILLISECONDS)
        .build()
    }
    val key = "${HwpTrustStore.key(normalizedHost, port)}|${allowSelfSigned}|$callTimeoutMs"
    return callClients.getOrPut(key) {
      clientFor(normalizedHost, port, allowSelfSigned)
        .newBuilder()
        .callTimeout(callTimeoutMs, TimeUnit.MILLISECONDS)
        .build()
    }
  }

  /** Legacy overload for callers that omit per-request `allowSelfSigned`. */
  fun clientFor(host: String, port: Int): OkHttpClient {
    if (!HwpTrustStore.isAllowed(host, port)) {
      return strictClient
    }
    val normalizedHost = HwpTrustStore.normalize(host)
    val key = HwpTrustStore.key(normalizedHost, port)
    return storeRelaxedClients.getOrPut(key) {
      buildRelaxedClient(normalizedHost, port) {
        HwpTrustStore.isAllowed(normalizedHost, port)
      }
    }
  }

  private fun buildRelaxedClient(
    normalizedHost: String,
    expectedPort: Int,
    isRelaxationEnabled: () -> Boolean,
  ): OkHttpClient {
    val trustManager = ScopedRelaxedTrustManager(normalizedHost, expectedPort, isRelaxationEnabled)
    val sslContext = SSLContext.getInstance("TLS").apply {
      init(null, arrayOf<TrustManager>(trustManager), SecureRandom())
    }
    val verifier = buildScopedHostnameVerifier(normalizedHost, expectedPort, isRelaxationEnabled)

    return strictClient.newBuilder()
      .sslSocketFactory(sslContext.socketFactory, trustManager)
      .hostnameVerifier(verifier)
      .build()
  }

  internal fun buildScopedHostnameVerifier(
    normalizedHost: String,
    expectedPort: Int,
    isRelaxationEnabled: () -> Boolean,
    defaultVerifier: HostnameVerifier = HttpsURLConnection.getDefaultHostnameVerifier(),
  ): HostnameVerifier = HostnameVerifier { hostname, session ->
    val hostMatches = HwpTrustStore.normalize(hostname) == normalizedHost
    val portMatches = session.peerPort == expectedPort
    if (hostMatches && portMatches && isRelaxationEnabled()) {
      true
    } else {
      defaultVerifier.verify(hostname, session)
    }
  }
}

/**
 * Evaluates against the platform trust anchors first; only when that fails AND
 * the peer matches the exact opted-in `host:port` does it accept the chain.
 */
internal class ScopedRelaxedTrustManager(
  private val normalizedHost: String,
  private val expectedPort: Int,
  private val isRelaxationEnabled: () -> Boolean,
  private val defaultTrustManager: X509TrustManager = loadDefaultTrustManager(),
) : X509ExtendedTrustManager() {

  override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {
    defaultTrustManager.checkClientTrusted(chain, authType)
  }

  override fun checkClientTrusted(
    chain: Array<out X509Certificate>?,
    authType: String?,
    socket: Socket?,
  ) {
    if (defaultTrustManager is X509ExtendedTrustManager) {
      defaultTrustManager.checkClientTrusted(chain, authType, socket)
    } else {
      defaultTrustManager.checkClientTrusted(chain, authType)
    }
  }

  override fun checkClientTrusted(
    chain: Array<out X509Certificate>?,
    authType: String?,
    engine: SSLEngine?,
  ) {
    if (defaultTrustManager is X509ExtendedTrustManager) {
      defaultTrustManager.checkClientTrusted(chain, authType, engine)
    } else {
      defaultTrustManager.checkClientTrusted(chain, authType)
    }
  }

  override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {
    defaultTrustManager.checkServerTrusted(chain, authType)
  }

  override fun checkServerTrusted(
    chain: Array<out X509Certificate>?,
    authType: String?,
    socket: Socket?,
  ) {
    try {
      if (defaultTrustManager is X509ExtendedTrustManager) {
        defaultTrustManager.checkServerTrusted(chain, authType, socket)
      } else {
        defaultTrustManager.checkServerTrusted(chain, authType)
      }
    } catch (error: CertificateException) {
      val sslSocket = socket as? SSLSocket
      val session = sslSocket?.handshakeSession
      val peerHost = session?.peerHost ?: socket?.inetAddress?.hostAddress
      val peerPort = session?.peerPort?.takeIf { it > 0 } ?: (socket?.port ?: -1)
      if (!matchesTarget(peerHost, peerPort)) {
        throw error
      }
    }
  }

  override fun checkServerTrusted(
    chain: Array<out X509Certificate>?,
    authType: String?,
    engine: SSLEngine?,
  ) {
    try {
      if (defaultTrustManager is X509ExtendedTrustManager) {
        defaultTrustManager.checkServerTrusted(chain, authType, engine)
      } else {
        defaultTrustManager.checkServerTrusted(chain, authType)
      }
    } catch (error: CertificateException) {
      val session = engine?.handshakeSession
      val peerHost = session?.peerHost ?: engine?.peerHost
      val peerPort = session?.peerPort?.takeIf { it > 0 } ?: (engine?.peerPort ?: -1)
      if (!matchesTarget(peerHost, peerPort)) {
        throw error
      }
    }
  }

  override fun getAcceptedIssuers(): Array<X509Certificate> = defaultTrustManager.acceptedIssuers

  internal fun matchesTarget(peerHost: String?, peerPort: Int): Boolean {
    if (peerHost == null || peerPort <= 0) {
      return false
    }
    return isRelaxationEnabled() &&
      HwpTrustStore.normalize(peerHost) == normalizedHost &&
      peerPort == expectedPort
  }

  companion object {
    private fun loadDefaultTrustManager(): X509TrustManager {
      val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
      factory.init(null as KeyStore?)
      return factory.trustManagers.filterIsInstance<X509TrustManager>().first()
    }
  }
}
