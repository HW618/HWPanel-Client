// i18n-allow-cjk-file -- fixtures exercise the excluded zh-CN copy.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const repoRoot = resolve(__dirname, '..', '..');
const script = join(repoRoot, 'scripts', 'check-scope.mjs');

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'hwpanel-scope-'));
});

afterEach(() => {
  rmSync(tmp, { force: true, recursive: true });
});

function write(relative: string, content: string) {
  const target = join(tmp, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function run(args: string[]) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

describe('check-scope', () => {
  it('passes on the repository', () => {
    const result = run([]);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('scope check passed');
  });

  it('passes an empty fixture root', () => {
    const result = run(['--root', tmp]);
    expect(result.status).toBe(0);
  });

  it('rejects a route file outside the whitelist', () => {
    write('app/(tabs)/ai/index.tsx', 'export default function Ai() { return null; }\n');
    const result = run(['--root', tmp]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('route outside whitelist /(tabs)/ai');
  });

  it('rejects navigation to an excluded route', () => {
    write('src/feature.ts', "router.push('/tasks/new');\n");
    const result = run(['--root', tmp]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('forbidden route /tasks/new');
  });

  it('rejects pages owned by an unpublished roadmap slice', () => {
    write(
      'app/ai/write/[actionId].tsx',
      'export default function Page() { return null; }\n',
    );
    const result = run(['--root', tmp]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('route belongs to unpublished slice R9');
  });

  it('rejects excluded identifiers', () => {
    write('src/feature.ts', 'const webTerminal = 1;\n');
    const result = run(['--root', tmp]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('excluded identifier webTerminal');
  });

  it('rejects excluded zh-CN copy', () => {
    write('src/core/i18n/locales/zh-CN.ts', "export default { entry: '终端' };\n");
    const result = run(['--root', tmp]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('excluded copy 终端');
  });

  it('accepts whitelisted routes and harmless copy', () => {
    write('app/(tabs)/website/index.tsx', 'export default function Page() { return null; }\n');
    write('src/feature.ts', "router.push('/(tabs)/website');\n");
    write('src/core/i18n/locales/zh-CN.ts', "export default { entry: '网站管理' };\n");
    const result = run(['--root', tmp]);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});
