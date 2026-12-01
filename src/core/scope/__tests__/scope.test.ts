// i18n-allow-cjk-file -- the forbidden-copy fixtures are intentionally Chinese.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ALLOWED_ROUTES,
  allowedRoutesFor,
  collectRouteLiterals,
  findCopyViolations,
  findIdentifierViolations,
  findRouteViolations,
  isAllowedRoute,
  isForbiddenRoute,
  isPublishedSlice,
  isRouteFile,
  routeFromFile,
  sliceOfRoute,
  type SourceFile,
  type SlicedRoutePolicy,
} from '../policy';

const ROOT = process.cwd();

function walk(dir: string, predicate: (path: string) => boolean): string[] {
  const output: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      output.push(...walk(path, predicate));
    } else if (predicate(path)) {
      output.push(path);
    }
  }
  return output;
}

function readAll(files: string[]): SourceFile[] {
  return files.map((path) => ({
    content: readFileSync(path, 'utf8'),
    path: path.slice(ROOT.length + 1),
  }));
}

const SOURCE_FILES = [
  ...walk(join(ROOT, 'app'), (path) => /\.tsx?$/.test(path)),
  ...walk(
    join(ROOT, 'src'),
    (path) => /\.tsx?$/.test(path) && !path.includes('__tests__') && !path.includes('/core/scope/'),
  ),
];

describe('scope policy', () => {
  it('extracts static navigation routes', () => {
    const content = `
      router.push({ pathname: '/(tabs)/tasks/[taskId]', params: {} });
      router.replace('/servers');
      router.push(pathnameDynamic);
    `;
    expect(collectRouteLiterals(content)).toEqual(['/(tabs)/tasks/[taskId]', '/servers']);
  });

  it('maps app files to router paths', () => {
    expect(routeFromFile('/repo/app/index.tsx', '/repo/app')).toBe('/');
    expect(routeFromFile('/repo/app/servers/index.tsx', '/repo/app')).toBe('/servers');
    expect(routeFromFile('/(tabs)/apps/catalog/[appId]/index.tsx', '')).toBe(
      '/(tabs)/apps/catalog/[appId]',
    );
  });

  it('flags excluded route shapes', () => {
    expect(isForbiddenRoute('/terminal')).toBe(true);
    expect(isForbiddenRoute('/websites/new')).toBe(true);
    expect(isForbiddenRoute('/websites/4/edit')).toBe(true);
    expect(isForbiddenRoute('/containers/new')).toBe(true);
    expect(isForbiddenRoute('/compose/new')).toBe(true);
    expect(isForbiddenRoute('/tasks/new')).toBe(true);
    expect(isForbiddenRoute('/(tabs)/tasks/[taskId]')).toBe(false);
  });

  it('registers exactly the whitelisted route files', () => {
    const appDir = join(ROOT, 'app');
    const routes = walk(appDir, (path) => path.endsWith('.tsx'))
      .filter(isRouteFile)
      .map((path) => routeFromFile(path, appDir))
      .sort();

    expect(routes).toEqual([...ALLOWED_ROUTES].sort());
  });

  it('keeps unpublished slice routes out of the whitelist', () => {
    // R2–R8 and R10 are published; every later roadmap route must stay blocked.
    expect(isAllowedRoute('/(tabs)/website/new')).toBe(true);
    expect(isAllowedRoute('/(tabs)/website/[siteId]/domains')).toBe(true);
    expect(isAllowedRoute('/(tabs)/website/certificates/[certId]')).toBe(true);
    expect(isAllowedRoute('/(tabs)/logs')).toBe(true);
    expect(isAllowedRoute('/(tabs)/website/[siteId]/logs')).toBe(true);
    expect(isAllowedRoute('/(tabs)/tasks/[taskId]/schedule')).toBe(true);
    expect(isAllowedRoute('/(tabs)/tasks/[taskId]/edit')).toBe(true);
    expect(isAllowedRoute('/(tabs)/tasks/[taskId]/records/[recordId]')).toBe(true);
    expect(isAllowedRoute('/(tabs)/tasks/new')).toBe(true);
    expect(isAllowedRoute('/toolbox')).toBe(true);
    expect(isAllowedRoute('/toolbox/clean/preview')).toBe(true);
    expect(isAllowedRoute('/toolbox/clean/result')).toBe(true);
    expect(isAllowedRoute('/toolbox/ssh')).toBe(true);
    expect(isAllowedRoute('/ai')).toBe(true);
    expect(isAllowedRoute('/ai/settings')).toBe(true);
    expect(isAllowedRoute('/ai/audit')).toBe(true);
    expect(isAllowedRoute('/ai/write/[actionId]')).toBe(false);
    expect(isAllowedRoute('/features')).toBe(true);
    expect(isPublishedSlice('R2')).toBe(true);
    expect(isPublishedSlice('R3')).toBe(true);
    expect(isPublishedSlice('R4')).toBe(true);
    expect(isPublishedSlice('R5')).toBe(true);
    expect(isPublishedSlice('R6')).toBe(true);
    expect(isPublishedSlice('R7')).toBe(true);
    expect(isPublishedSlice('R8')).toBe(true);
    expect(isPublishedSlice('R10')).toBe(true);
    expect(isPublishedSlice('R9')).toBe(false);
  });

  it('merges only published slice routes', () => {
    const policy: SlicedRoutePolicy = {
      allowedRoutes: ['/base'],
      forbiddenIdentifiers: [],
      forbiddenRoutePatterns: [],
      forbiddenUiCopy: [],
      publishedSlices: ['R2'],
      sliceRoutes: {
        R2: ['/r2-page'],
        R3: ['/r3-page'],
      },
    };

    expect(allowedRoutesFor(policy)).toEqual(['/base', '/r2-page']);
    expect(sliceOfRoute('/r2-page', policy)).toBe('R2');
    expect(isPublishedSlice('R2', policy)).toBe(true);
    expect(isPublishedSlice('R3', policy)).toBe(false);
  });

  it('navigates only to whitelisted routes', () => {
    expect(findRouteViolations(readAll(SOURCE_FILES))).toEqual([]);
  });

  it('contains no out-of-scope identifiers', () => {
    expect(findIdentifierViolations(readAll(SOURCE_FILES))).toEqual([]);
  });

  it('contains no out-of-scope UI copy', () => {
    const locales = walk(join(ROOT, 'src', 'core', 'i18n', 'locales'), (path) =>
      path.endsWith('.ts'),
    );
    expect(findCopyViolations(readAll(locales))).toEqual([]);
  });

  it('flags fixture violations', () => {
    expect(findCopyViolations([{ content: '终端与文件管理', path: 'zh-CN.ts' }])).toHaveLength(2);
    expect(
      findIdentifierViolations([{ content: 'const webTerminal = 1;', path: 'x.ts' }]),
    ).toHaveLength(1);
    expect(
      findRouteViolations([{ content: "router.push('/tasks/new')", path: 'x.tsx' }]),
    ).toHaveLength(1);
  });
});
