import type {
  ProxyRule,
  WebsiteCreateInput,
  WebsiteDomainEntry,
  WebsiteSummary,
} from './api/types';

/**
 * Pure form validation and request-body builders for roadmap R2
 * (contracts/api/website.md §6). Messages are i18n keys: the screens own the
 * zh-CN copy.
 */

export type WebsiteFormField =
  | 'primaryDomain'
  | 'remark'
  | 'protocol'
  | 'upstreamHost'
  | 'upstreamPort'
  | 'path'
  | 'upstream';

export type WebsiteIssueCode =
  | 'required'
  | 'domainFormat'
  | 'duplicateDomain'
  | 'remarkTooLong'
  | 'portRange'
  | 'pathFormat'
  | 'pathConflict'
  | 'upstreamFormat';

export interface WebsiteFormIssue {
  field: WebsiteFormField;
  code: WebsiteIssueCode;
  /** Offending value for conflict/duplicate copy. */
  value?: string;
}

const DOMAIN_LABEL_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const UPSTREAM_RE = /^(https?):\/\/([^/\s:]+)(?::(\d{1,5}))?\/?$/i;
const ADVANCED_MARKERS = [
  'rewrite ',
  'sub_filter ',
  'proxy_cache ',
  'auth_basic ',
  'limit_req ',
  'limit_conn ',
  'return ',
  'if (',
] as const;

export function normalizeDomain(value: string): string {
  return value.trim().toLowerCase();
}

/** At least two labels; each 1–63 chars of `[a-z0-9-]`, no edge hyphens. */
export function isValidDomain(value: string): boolean {
  const domain = normalizeDomain(value);
  if (domain.length === 0 || domain.length > 253) {
    return false;
  }
  const labels = domain.split('.');
  if (labels.length < 2) {
    return false;
  }
  return labels.every(
    (label) => label.length >= 1 && label.length <= 63 && DOMAIN_LABEL_RE.test(label),
  );
}

/** Primary domain plus comma/whitespace-separated aliases. */
export function knownDomains(websites: readonly WebsiteSummary[]): Set<string> {
  const domains = new Set<string>();
  for (const site of websites) {
    if (site.primaryDomain.length > 0) {
      domains.add(normalizeDomain(site.primaryDomain));
    }
    for (const alias of site.alias.split(/[\s,]+/)) {
      if (alias.length > 0) {
        domains.add(normalizeDomain(alias));
      }
    }
  }
  return domains;
}

export interface ParsedUpstream {
  protocol: 'http' | 'https';
  host: string;
  port: number;
}

/** Full `http(s)://host[:port]`; defaults to 80/443 when the port is omitted. */
export function parseUpstream(value: string): ParsedUpstream | null {
  const match = UPSTREAM_RE.exec(value.trim());
  if (!match) {
    return null;
  }
  const protocol = match[1]!.toLowerCase() as 'http' | 'https';
  const host = match[2]!;
  const port = match[3] != null ? Number(match[3]) : protocol === 'https' ? 443 : 80;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }
  return { host, port, protocol };
}

export function buildUpstream(protocol: 'http' | 'https', host: string, port: number): string {
  return `${protocol}://${host.trim()}:${port}`;
}

export function validateCreateWebsite(
  input: WebsiteCreateInput,
  existingDomains: ReadonlySet<string>,
): WebsiteFormIssue[] {
  const issues: WebsiteFormIssue[] = [];
  const domain = normalizeDomain(input.primaryDomain);

  if (domain.length === 0) {
    issues.push({ code: 'required', field: 'primaryDomain' });
  } else if (!isValidDomain(domain)) {
    issues.push({ code: 'domainFormat', field: 'primaryDomain' });
  } else if (existingDomains.has(domain)) {
    issues.push({ code: 'duplicateDomain', field: 'primaryDomain', value: domain });
  }

  if (input.remark.length > 30) {
    issues.push({ code: 'remarkTooLong', field: 'remark' });
  }
  if (input.upstreamHost.trim().length === 0) {
    issues.push({ code: 'required', field: 'upstreamHost' });
  }
  if (
    !Number.isInteger(input.upstreamPort) ||
    input.upstreamPort < 1 ||
    input.upstreamPort > 65535
  ) {
    issues.push({ code: 'portRange', field: 'upstreamPort' });
  }
  return issues;
}

export interface ProxyRuleDraft {
  path: string;
  upstream: string;
}

export function validateProxyRule(
  draft: ProxyRuleDraft,
  existingPaths: readonly string[],
  currentPath?: string,
): WebsiteFormIssue[] {
  const issues: WebsiteFormIssue[] = [];
  const path = draft.path.trim();

  if (path.length === 0) {
    issues.push({ code: 'required', field: 'path' });
  } else if (!path.startsWith('/') || /\s/.test(path)) {
    issues.push({ code: 'pathFormat', field: 'path' });
  } else {
    const conflicts = existingPaths.some(
      (existing) => existing === path && existing !== currentPath,
    );
    if (conflicts) {
      issues.push({ code: 'pathConflict', field: 'path', value: path });
    }
  }

  if (draft.upstream.trim().length === 0) {
    issues.push({ code: 'required', field: 'upstream' });
  } else if (parseUpstream(draft.upstream) == null) {
    issues.push({ code: 'upstreamFormat', field: 'upstream' });
  }
  return issues;
}

export function issueOf(
  issues: readonly WebsiteFormIssue[],
  field: WebsiteFormField,
): WebsiteFormIssue | undefined {
  return issues.find((issue) => issue.field === field);
}

export type DomainAddIssue = 'required' | 'domainFormat' | 'duplicateDomain';

/** R3: append-domain validation (format + global uniqueness). */
export function validateDomainAddition(
  raw: string,
  existingDomains: ReadonlySet<string>,
): DomainAddIssue | null {
  const domain = normalizeDomain(raw);
  if (domain.length === 0) {
    return 'required';
  }
  if (!isValidDomain(domain)) {
    return 'domainFormat';
  }
  if (existingDomains.has(domain)) {
    return 'duplicateDomain';
  }
  return null;
}

/**
 * R3: the primary domain and the last remaining domain are protected; both
 * rules live here so the screen and its tests share one definition.
 */
export function canDeleteDomain(
  entry: WebsiteDomainEntry,
  entries: readonly WebsiteDomainEntry[],
  primaryDomain: string,
): boolean {
  if (normalizeDomain(entry.domain) === normalizeDomain(primaryDomain)) {
    return false;
  }
  return entries.length > 1;
}

/** `POST /websites` body; fields verified on 1Panel v2.5.1 (R2 evidence). */
export function buildCreateWebsiteBody(input: WebsiteCreateInput, websiteGroupID: number) {
  const domain = normalizeDomain(input.primaryDomain);
  return {
    IPV6: false,
    alias: domain,
    appType: 'new',
    domains: [{ allowFirewall: false, domain, port: 80, ssl: false }],
    enableSSL: false,
    proxy: buildUpstream(input.protocol, input.upstreamHost, input.upstreamPort),
    proxyType: 'tcp',
    remark: input.remark,
    type: 'proxy',
    webSiteGroupID: websiteGroupID,
  };
}

/** `POST /websites/proxies/update` body with `operate: "edit"`. */
export function buildProxyRuleUpdateBody(input: {
  websiteId: number;
  rule: ProxyRule;
  match: string;
  upstream: string;
}) {
  return {
    cache: input.rule.cache,
    cacheTime: input.rule.cacheTime,
    content: input.rule.content,
    cors: input.rule.cors,
    enable: input.rule.enable,
    filePath: input.rule.filePath,
    id: input.websiteId,
    match: input.match.trim(),
    modifier: input.rule.modifier.length > 0 ? input.rule.modifier : '^~',
    name: input.rule.name,
    operate: 'edit',
    proxyHost: input.rule.proxyHost.length > 0 ? input.rule.proxyHost : '$host',
    proxyPass: input.upstream.trim(),
    proxySSLName: input.rule.proxySSLName.length > 0 ? input.rule.proxySSLName : '$proxy_host',
    serverCacheTime: 0,
    serverCacheUnit: '',
    sni: input.rule.sni,
    sslVerify: input.rule.sslVerify,
  };
}

/**
 * A rule is editable only when the panel returned no advanced features.
 * Anything with cache/CORS/SNI/rewrite/sub_filter is displayed read-only so a
 * save cannot silently drop configuration the client cannot represent.
 */
export function isProxyRuleEditable(rule: ProxyRule): boolean {
  if (rule.cache || rule.cors || rule.sni || rule.sslVerify || rule.replaces != null) {
    return false;
  }
  const content = rule.content.toLowerCase();
  return !ADVANCED_MARKERS.some((marker) => content.includes(marker));
}

/** Default rule first, then sub-paths alphabetically. */
export function sortProxyRules(rules: readonly ProxyRule[]): ProxyRule[] {
  return [...rules].sort((a, b) => {
    if (a.match === b.match) {
      return a.name.localeCompare(b.name);
    }
    if (a.match === '/') {
      return -1;
    }
    if (b.match === '/') {
      return 1;
    }
    return a.match.localeCompare(b.match);
  });
}

export type WebsiteWriteErrorCode = 'aliasExists' | 'domainInvalid' | 'ruleConflict' | 'unknown';

/** Maps verified panel messages to distinct form errors (never a generic "save failed"). */
export function classifyWebsiteWriteMessage(message: string): WebsiteWriteErrorCode {
  if (/alias already exists|ErrAliasIsExist|域名.*已存在/i.test(message)) {
    return 'aliasExists';
  }
  if (/invalid domain format|ErrDomainFormat|域名格式/i.test(message)) {
    return 'domainInvalid';
  }
  if (/ErrNameIsExist|name is exist|proxy path|规则.*冲突/i.test(message)) {
    return 'ruleConflict';
  }
  return 'unknown';
}
