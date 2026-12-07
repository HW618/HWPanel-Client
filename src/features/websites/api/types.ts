/** Read-only website management (contracts/api/website.md). */
export interface WebsiteSummary {
  id: number;
  primaryDomain: string;
  alias: string;
  remark: string;
  /** Panel status: `Running` | `Stopped`. */
  status: string;
  type: string;
  appName: string;
  runtimeName: string;
  runtimeType: string;
  sitePath: string;
  sslExpireDate: string;
  /** null means HTTPS is not configured (or the panel sent a zero date). */
  sslDaysLeft: number | null;
}

export interface WebsiteDetail {
  id: number;
  primaryDomain: string;
  alias: string;
  remark: string;
  status: string;
  type: string;
  protocol: string;
  sitePath: string;
  siteDir: string;
  proxy: string;
  proxyType: string;
  appName: string;
  runtimeName: string;
  runtimeType: string;
}

export interface WebsiteDomain {
  domain: string;
  port: number;
  ssl: boolean;
}

/** R3: domain row with the panel id needed for deletion. */
export interface WebsiteDomainEntry extends WebsiteDomain {
  id: number;
}

export interface WebsiteSsl {
  provider: string;
  startDate: string;
  expireDate: string;
  daysLeft: number | null;
  status: string;
}

/** R3: one row of `POST /websites/ssl/search`. Never carries key material. */
export interface CertificateSummary {
  id: number;
  primaryDomain: string;
  /** Comma-separated `domains` split into labels. */
  domains: string[];
  provider: string;
  organization: string;
  status: string;
  /** Panel failure text (`applyError`); never contains key material. */
  message: string;
  startDate: string;
  expireDate: string;
  daysLeft: number | null;
  autoRenew: boolean;
  type: string;
  description: string;
}

/** R8: one ACME account from `POST /websites/acme/search` (keys dropped). */
export interface AcmeAccount {
  id: number;
  type: string;
  keyType: string;
}

/** R8: `POST /websites/ssl` body (HTTP-01, reusing the panel ACME account). */
export interface CertificateCreateInput {
  primaryDomain: string;
  acmeAccountId: number;
  keyType: string;
  autoRenew: boolean;
}

/** R3: `GET /websites/:id/https`; `certificateId == 0` means HTTPS off. */
export interface HttpsConfig {
  enable: boolean;
  httpConfig: string;
  httpsPort: string;
  certificateId: number;
  certificate: CertificateSummary | null;
}

export type WebsiteStatusOperation = 'start' | 'stop';

/**
 * One Nginx proxy location (`/websites/proxies`, contracts/api/website.md §1).
 * `content` is the raw location block; rules with advanced directives are
 * shown read-only.
 */
export interface ProxyRule {
  name: string;
  /** `^~`, `=`, or empty. */
  modifier: string;
  match: string;
  proxyPass: string;
  proxyHost: string;
  enable: boolean;
  cache: boolean;
  cacheTime: number;
  sni: boolean;
  proxySSLName: string;
  sslVerify: boolean;
  cors: boolean;
  content: string;
  filePath: string;
  replaces: Record<string, string> | null;
}

export interface WebsiteCreateInput {
  primaryDomain: string;
  remark: string;
  protocol: 'http' | 'https';
  upstreamHost: string;
  upstreamPort: number;
}

export interface ProxyRuleUpdateInput {
  websiteId: number;
  rule: ProxyRule;
  match: string;
  /** Full `http(s)://host[:port]` upstream. */
  upstream: string;
}
