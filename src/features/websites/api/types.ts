/** Website and certificate management (contracts/api/website.md). */

export interface WebsiteSummary {
  id: number;
  primaryDomain: string;
  alias: string;
  remark: string;
  favorite: boolean;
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
  favorite: boolean;
  websiteGroupId: number;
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

export interface WebsiteGroup {
  id: number;
  name: string;
  isDefault: boolean;
}

export type WebsiteManageType = 'static' | 'proxy';

export interface WebsiteCreateInput {
  type: WebsiteManageType;
  alias: string;
  remark: string;
  domain: string;
  port: number;
  proxy: string;
  websiteGroupId: number;
}

export interface WebsiteEditInput {
  id: number;
  primaryDomain: string;
  remark: string;
  websiteGroupId: number;
  favorite: boolean;
}

export interface WebsiteSslSummary extends WebsiteSsl {
  id: number;
  primaryDomain: string;
  domains: string;
  autoRenew: boolean;
  description: string;
  keyType: string;
}

export interface WebsiteSslUploadInput {
  certificate: string;
  privateKey: string;
  description: string;
}
