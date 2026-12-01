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

export interface WebsiteSsl {
  provider: string;
  startDate: string;
  expireDate: string;
  daysLeft: number | null;
  status: string;
}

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
