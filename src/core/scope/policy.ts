import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import policy from './policy.json';

/**
 * MVP scope whitelist (contracts/local/routes.md, docs/prd.md AC-08).
 * `scripts/check-scope.mjs` reads the same `policy.json`, so the two cannot
 * drift apart.
 */
export const ALLOWED_ROUTES: readonly string[] = policy.allowedRoutes;

/** Route shapes that must never be registered (AC-08). */
export const FORBIDDEN_ROUTE_PATTERNS: readonly RegExp[] = policy.forbiddenRoutePatterns.map(
  (pattern) => new RegExp(pattern),
);

/** UI copy that would advertise an out-of-scope entry point. */
export const FORBIDDEN_UI_COPY: readonly string[] = policy.forbiddenUiCopy;

/** Identifiers for modules that do not exist in the MVP. */
export const FORBIDDEN_IDENTIFIERS: readonly string[] = policy.forbiddenIdentifiers;

export interface SourceFile {
  path: string;
  content: string;
}

export function isAllowedRoute(route: string): boolean {
  return ALLOWED_ROUTES.includes(route);
}

export function isForbiddenRoute(route: string): boolean {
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
      if (isForbiddenRoute(route)) {
        violations.push({ detail: `forbidden route ${route}`, file: file.path });
      } else if (!isAllowedRoute(route)) {
        violations.push({ detail: `route outside whitelist ${route}`, file: file.path });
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
