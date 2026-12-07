import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import policyFile from './policy.json';

export interface SlicedRoutePolicy {
  allowedRoutes: readonly string[];
  /** Routes that only become legal once the owning slice is published. */
  sliceRoutes?: Readonly<Record<string, readonly string[]>>;
  publishedSlices?: readonly string[];
  forbiddenRoutePatterns: readonly string[];
  forbiddenUiCopy: readonly string[];
  forbiddenIdentifiers: readonly string[];
}

const POLICY = policyFile as SlicedRoutePolicy;

/**
 * MVP whitelist plus the slices already published (contracts/local/routes.md).
 * A slice listed in `sliceRoutes` stays forbidden until its id appears in
 * `publishedSlices`, so one roadmap PR cannot quietly open another milestone.
 */
export function allowedRoutesFor(policy: SlicedRoutePolicy = POLICY): readonly string[] {
  const published = new Set(policy.publishedSlices ?? []);
  const sliceRoutes = Object.entries(policy.sliceRoutes ?? {})
    .filter(([slice]) => published.has(slice))
    .flatMap(([, routes]) => routes);
  return Array.from(new Set([...policy.allowedRoutes, ...sliceRoutes]));
}

export const ALLOWED_ROUTES: readonly string[] = allowedRoutesFor(POLICY);

/** Route shapes that must never be registered (AC-08). */
export const FORBIDDEN_ROUTE_PATTERNS: readonly RegExp[] = POLICY.forbiddenRoutePatterns.map(
  (pattern) => new RegExp(pattern),
);

/** UI copy that would advertise an out-of-scope entry point. */
export const FORBIDDEN_UI_COPY: readonly string[] = POLICY.forbiddenUiCopy;

/** Identifiers for modules that do not exist in the MVP. */
export const FORBIDDEN_IDENTIFIERS: readonly string[] = POLICY.forbiddenIdentifiers;

/** Slice that owns a routed page, or null for the base MVP. */
export function sliceOfRoute(
  route: string,
  policy: SlicedRoutePolicy = POLICY,
): string | null {
  for (const [slice, routes] of Object.entries(policy.sliceRoutes ?? {})) {
    if (routes.includes(route)) {
      return slice;
    }
  }
  return null;
}

export function isPublishedSlice(slice: string, policy: SlicedRoutePolicy = POLICY): boolean {
  return (policy.publishedSlices ?? []).includes(slice);
}

export interface SourceFile {
  path: string;
  content: string;
}

export function isAllowedRoute(route: string): boolean {
  return ALLOWED_ROUTES.includes(route);
}

/** A published slice route wins over the legacy forbidden shapes. */
export function isForbiddenRoute(route: string): boolean {
  if (isAllowedRoute(route)) {
    return false;
  }
  return FORBIDDEN_ROUTE_PATTERNS.some((pattern) => pattern.test(route));
}

const PATHNAME_RE = /pathname:\s*['"]([^'"]+)['"]/g;
const ROUTER_CALL_RE = /router\.(?:push|replace|navigate)\(\s*['"]([^'"]+)['"]/g;

/** Static route strings used for navigation in one source file. */
export function collectRouteLiterals(content: string): string[] {
  const found: string[] = [];
  for (const match of content.matchAll(PATHNAME_RE)) {
    found.push(match[1]!);
  }
  for (const match of content.matchAll(ROUTER_CALL_RE)) {
    found.push(match[1]!);
  }
  return found;
}

/** `app/**` file path → Expo Router path (`/servers`, `/(tabs)/overview`, …). */
export function routeFromFile(file: string, appDir: string): string {
  const relative = file.slice(appDir.length).replace(/\\/g, '/');
  const withoutExtension = relative.replace(/\.tsx?$/, '');
  const withoutIndex = withoutExtension.replace(/\/index$/, '').replace(/^index$/, '');
  return `${withoutIndex.startsWith('/') ? '' : '/'}${withoutIndex}`;
}

/** Route files that are not `_layout.tsx`. */
export function isRouteFile(path: string): boolean {
  return path.endsWith('.tsx') && !path.endsWith('_layout.tsx');
}

export interface Violation {
  file: string;
  detail: string;
}

export function findRouteViolations(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    for (const route of collectRouteLiterals(file.content)) {
      if (isAllowedRoute(route)) {
        continue;
      }
      if (isForbiddenRoute(route)) {
        violations.push({ detail: `forbidden route ${route}`, file: file.path });
      } else {
        const slice = sliceOfRoute(route);
        violations.push({
          detail:
            slice == null
              ? `route outside whitelist ${route}`
              : `route belongs to unpublished slice ${slice}: ${route}`,
          file: file.path,
        });
      }
    }
  }
  return violations;
}

export function findCopyViolations(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    for (const term of FORBIDDEN_UI_COPY) {
      if (file.content.includes(term)) {
        violations.push({ detail: `excluded copy ${term}`, file: file.path });
      }
    }
  }
  return violations;
}

export function findIdentifierViolations(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    for (const identifier of FORBIDDEN_IDENTIFIERS) {
      if (new RegExp(`\\b${identifier}\\b`).test(file.content)) {
        violations.push({ detail: `excluded identifier ${identifier}`, file: file.path });
      }
    }
  }
  return violations;
}

/** Reads one repository file for the integration tests. */
export function readSource(root: string, relative: string): SourceFile {
  return { content: readFileSync(join(root, relative), 'utf8'), path: relative };
}
