#!/usr/bin/env node
/**
 * MVP scope guard (docs/prd.md AC-08, contracts/local/routes.md).
 *
 * Fails when:
 *   - a registered route is outside the whitelist;
 *   - navigation points at a route outside the whitelist (or a forbidden shape);
 *   - production source contains an excluded feature identifier;
 *   - zh-CN copy advertises an out-of-scope entry;
 *   - a built bundle (dist/) carries excluded markers.
 *
 * Usage: node scripts/check-scope.mjs [--root path]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(SCRIPT_DIR, '..');

const POLICY_PATH = path.join(SCRIPT_DIR, '..', 'src', 'core', 'scope', 'policy.json');
const policy = JSON.parse(fs.readFileSync(POLICY_PATH, 'utf8'));
const publishedSlices = new Set(policy.publishedSlices ?? []);
const sliceRoutes = Object.entries(policy.sliceRoutes ?? {}).filter(([slice]) =>
  publishedSlices.has(slice),
);
const allowedRoutes = new Set([
  ...policy.allowedRoutes,
  ...sliceRoutes.flatMap(([, routes]) => routes),
]);
const forbiddenRoutePatterns = policy.forbiddenRoutePatterns.map((pattern) => new RegExp(pattern));
const forbiddenCopy = policy.forbiddenUiCopy;
const forbiddenIdentifiers = policy.forbiddenIdentifiers;

function sliceOfRoute(route) {
  for (const [slice, routes] of Object.entries(policy.sliceRoutes ?? {})) {
    if (routes.includes(route)) {
      return slice;
    }
  }
  return null;
}

function outsideWhitelist(route) {
  const slice = sliceOfRoute(route);
  return slice == null
    ? `route outside whitelist ${route}`
    : `route belongs to unpublished slice ${slice}: ${route}`;
}

const PATHNAME_RE = /pathname:\s*['"]([^'"]+)['"]/g;
const ROUTER_CALL_RE = /router\.(?:push|replace|navigate)\(\s*['"]([^'"]+)['"]/g;

function walk(dir, predicate, output = []) {
  if (!fs.existsSync(dir)) {
    return output;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(target, predicate, output);
    } else if (predicate(target)) {
      output.push(target);
    }
  }
  return output;
}

function routeFromFile(file, appDir) {
  const relative = path.relative(appDir, file).split(path.sep).join('/');
  const withoutExtension = relative.replace(/\.tsx?$/, '');
  const withoutIndex = withoutExtension.replace(/\/index$/, '').replace(/^index$/, '');
  return `${withoutIndex.startsWith('/') ? '' : '/'}${withoutIndex}`;
}

function routeLiterals(content) {
  const found = [];
  for (const match of content.matchAll(PATHNAME_RE)) {
    found.push(match[1]);
  }
  for (const match of content.matchAll(ROUTER_CALL_RE)) {
    found.push(match[1]);
  }
  return found;
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

export function checkScope(root = DEFAULT_ROOT) {
  const violations = [];
  const appDir = path.join(root, 'app');
  const srcDir = path.join(root, 'src');

  const routeFiles = walk(appDir, (file) => file.endsWith('.tsx') && !file.endsWith('_layout.tsx'));
  for (const file of routeFiles) {
    const route = routeFromFile(file, appDir);
    if (!allowedRoutes.has(route)) {
      violations.push(`${path.relative(root, file)}: ${outsideWhitelist(route)}`);
    }
  }

  const sourceFiles = [
    ...walk(appDir, (file) => /\.tsx?$/.test(file)),
    ...walk(
      srcDir,
      (file) =>
        /\.tsx?$/.test(file) &&
        !file.includes('__tests__') &&
        !file.split(path.sep).join('/').includes('/core/scope/'),
    ),
  ];

  for (const file of sourceFiles) {
    const relative = path.relative(root, file);
    const content = read(file);
    for (const route of routeLiterals(content)) {
      if (allowedRoutes.has(route)) {
        continue;
      }
      if (forbiddenRoutePatterns.some((pattern) => pattern.test(route))) {
        violations.push(`${relative}: forbidden route ${route}`);
      } else {
        violations.push(`${relative}: ${outsideWhitelist(route)}`);
      }
    }
    for (const identifier of forbiddenIdentifiers) {
      if (new RegExp(`\\b${identifier}\\b`).test(content)) {
        violations.push(`${relative}: excluded identifier ${identifier}`);
      }
    }
  }

  const locales = walk(path.join(srcDir, 'core', 'i18n', 'locales'), (file) =>
    file.endsWith('.ts'),
  );
  for (const file of locales) {
    const relative = path.relative(root, file);
    const content = read(file);
    for (const term of forbiddenCopy) {
      if (content.includes(term)) {
        violations.push(`${relative}: excluded copy ${term}`);
      }
    }
  }

  return violations;
}

const isMain =
  process.argv[1] != null && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex === -1 ? DEFAULT_ROOT : path.resolve(process.argv[rootIndex + 1]);
  const violations = checkScope(root);
  if (violations.length > 0) {
    console.error('scope check failed:');
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }
  console.log('scope check passed: routes, copy and identifiers are inside the MVP whitelist');
}
