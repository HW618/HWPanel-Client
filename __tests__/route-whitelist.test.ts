import fs from 'node:fs';
import path from 'node:path';

/**
 * contracts/local/routes.md is the single route whitelist. This test guards
 * both registration (files under app/) and navigation literals, so a
 * table-outside path (terminal, files, AI, "new" flows, ...) cannot slip in.
 */

const repoRoot = path.resolve(__dirname, '..');
const appDir = path.join(repoRoot, 'app');
const srcDir = path.join(repoRoot, 'src');

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readWhitelist(): string[] {
  const markdown = fs.readFileSync(path.join(repoRoot, 'contracts/local/routes.md'), 'utf8');
  const paths = Array.from(markdown.matchAll(/^\|\s*\d+[a-z]?\s*\|\s*`([^`]+)`\s*\|/gm)).map(
    (match) => match[1]!,
  );
  return Array.from(new Set(paths));
}

const whitelist = readWhitelist();

/**
 * Effective whitelist = contract table + routes of published roadmap slices
 * (contracts/local/routes.md §5). Unpublished slice routes stay outside.
 */
function readPublishedSliceRoutes(): string[] {
  const policy = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'src/core/scope/policy.json'), 'utf8'),
  ) as {
    publishedSlices: string[];
    sliceRoutes: Record<string, string[]>;
  };
  return policy.publishedSlices.flatMap((slice) => policy.sliceRoutes[slice] ?? []);
}

const effectiveWhitelist = [...whitelist, ...readPublishedSliceRoutes()];

function patternMatches(pattern: string, route: string): boolean {
  const expression = pattern
    .split('/')
    .map((segment) => (/^\[[^\]]+\]$/.test(segment) ? '[^/]+' : escapeRegExp(segment)))
    .join('/');
  return new RegExp(`^${expression}$`).test(route);
}

function normalizeRoute(route: string): string {
  if (route.length > 1 && route.endsWith('/')) {
    return route.slice(0, -1);
  }
  return route;
}

function isWhitelisted(route: string): boolean {
  const normalized = normalizeRoute(route);
  // Group segments such as `/(tabs)` are containers, not leaf routes.
  return (
    effectiveWhitelist.some((pattern) => patternMatches(pattern, normalized)) ||
    effectiveWhitelist.some((pattern) => pattern.startsWith(`${normalized}/`))
  );
}

function walk(directory: string, predicate: (file: string) => boolean): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(absolute, predicate));
    } else if (predicate(absolute)) {
      results.push(absolute);
    }
  }
  return results;
}

function routeFromFile(file: string): string {
  const relative = path.relative(appDir, file).replace(/\.(tsx?|jsx?)$/, '');
  const segments = relative.split(path.sep);
  if (segments[segments.length - 1] === 'index') {
    segments.pop();
  }
  return normalizeRoute(`/${segments.join('/')}`);
}

describe('route whitelist (contracts/local/routes.md)', () => {
  it('parses the whitelist table', () => {
    expect(whitelist).toContain('/servers');
    expect(whitelist).toContain('/(tabs)/overview');
    expect(whitelist).toContain('/(tabs)/settings');
    expect(whitelist).toContain('/(tabs)/website');
    expect(whitelist).toContain('/toolbox/disk-clean');
    expect(whitelist).toContain('/toolbox/fail2ban');
    expect(whitelist).toHaveLength(36);
  });

  it('rejects every Phase-2 path listed in the contract', () => {
    const banned = [
      '/terminal',
      '/files',
      '/websites/new',
      '/websites/abc/edit',
      '/containers/new',
      '/compose/new',
      '/tasks/new',
    ];

    for (const route of banned) {
      expect(isWhitelisted(route)).toBe(false);
    }
  });

  it('admits only the published slice routes (R2–R8, R10), not later milestones', () => {
    expect(isWhitelisted('/(tabs)/website/new')).toBe(true);
    expect(isWhitelisted('/(tabs)/website/4/rules/1')).toBe(true);
    expect(isWhitelisted('/(tabs)/website/4/domains')).toBe(true);
    expect(isWhitelisted('/(tabs)/website/certificates/2')).toBe(true);
    expect(isWhitelisted('/(tabs)/logs')).toBe(true);
    expect(isWhitelisted('/(tabs)/website/4/logs')).toBe(true);
    expect(isWhitelisted('/(tabs)/tasks/1/schedule')).toBe(true);
    expect(isWhitelisted('/(tabs)/tasks/1/edit')).toBe(true);
    expect(isWhitelisted('/(tabs)/tasks/1/records/4')).toBe(true);
    expect(isWhitelisted('/(tabs)/tasks/new')).toBe(true);
    expect(isWhitelisted('/toolbox')).toBe(true);
    expect(isWhitelisted('/toolbox/disk-clean')).toBe(true);
    expect(isWhitelisted('/toolbox/clean/preview')).toBe(true);
    expect(isWhitelisted('/toolbox/clean/result')).toBe(true);
    expect(isWhitelisted('/toolbox/ssh')).toBe(true);
    expect(isWhitelisted('/toolbox/fail2ban')).toBe(true);
    expect(isWhitelisted('/ai')).toBe(true);
    expect(isWhitelisted('/ai/settings')).toBe(true);
    expect(isWhitelisted('/ai/audit')).toBe(true);
    expect(isWhitelisted('/ai/write/1')).toBe(false);
    expect(isWhitelisted('/features')).toBe(true);
  });

  it('registers no route file outside the whitelist', () => {
    const routeFiles = walk(appDir, (file) => {
      const base = path.basename(file);
      return /\.(tsx?|jsx?)$/.test(base) && !base.startsWith('_') && !base.startsWith('+');
    });

    const offenders: string[] = [];
    for (const file of routeFiles) {
      const route = routeFromFile(file);
      // `app/index.tsx` is the framework boot entry, not a product screen.
      if (route === '/') {
        continue;
      }
      if (!isWhitelisted(route)) {
        offenders.push(`${path.relative(repoRoot, file)} -> ${route}`);
      }
    }

    expect(offenders).toEqual([]);
  });

  it('registers no explicit screen outside the whitelist in layouts', () => {
    const layouts = walk(appDir, (file) => path.basename(file) === '_layout.tsx');
    const offenders: string[] = [];

    for (const layout of layouts) {
      const source = fs.readFileSync(layout, 'utf8');
      const layoutRoute = routeFromFile(layout).replace(/\/_layout$/, '') || '/';
      for (const match of source.matchAll(
        /<(?:Stack|Tabs|Drawer)\.Screen\s+name=["']([^"']+)["']/g,
      )) {
        const name = match[1]!;
        const route = normalizeRoute(`${layoutRoute === '/' ? '' : layoutRoute}/${name}`);
        if (!isWhitelisted(route)) {
          offenders.push(`${path.relative(repoRoot, layout)} -> ${route}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it('navigates only to whitelisted paths', () => {
    const sources = [
      ...walk(appDir, (file) => /\.(tsx?|jsx?)$/.test(file)),
      ...walk(srcDir, (file) => /\.(tsx?|jsx?)$/.test(file) && !file.includes('__tests__')),
    ];

    const navigationPatterns = [
      /router\.(?:push|replace|navigate)\(\s*(['"`])([^'"`]+)\1/g,
      /<Redirect[^>]*\bhref=(['"])([^'"]+)\1/g,
      /<Link[^>]*\bhref=(['"])([^'"]+)\1/g,
    ];

    const offenders: string[] = [];
    for (const file of sources) {
      const source = fs.readFileSync(file, 'utf8');
      for (const pattern of navigationPatterns) {
        pattern.lastIndex = 0;
        for (const match of source.matchAll(pattern)) {
          const target = match[2]!;
          // Dynamic and external targets are out of scope for this static scan.
          if (target.includes('${') || /^[a-z]+:\/\//i.test(target)) {
            continue;
          }
          const route = normalizeRoute(target.split(/[?#]/, 1)[0] ?? target);
          if (!isWhitelisted(route)) {
            offenders.push(`${path.relative(repoRoot, file)} -> ${route}`);
          }
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
