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
