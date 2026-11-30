// i18n-allow-cjk-file -- fixtures exercise the excluded zh-CN copy.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const repoRoot = resolve(__dirname, '..', '..');
const script = join(repoRoot, 'scripts', 'release-check.mjs');

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'hwpanel-release-'));
});

afterEach(() => {
  rmSync(tmp, { force: true, recursive: true });
});

function write(relative: string, content: string) {
  const target = join(tmp, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function run(root: string) {
  return spawnSync(process.execPath, [script, '--root', root, '--static-only'], {
    encoding: 'utf8',
  });
}

describe('release-check static scan', () => {
  it('passes on the repository', () => {
    const result = spawnSync(process.execPath, [script, '--static-only'], { encoding: 'utf8' });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('rejects a committed .env file', () => {
    write('.env.local', 'EXPO_PUBLIC_X=1\n');
    const result = run(tmp);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('signing/credential artifact');
  });

  it('rejects signing artifacts', () => {
    write('release.p12', 'binary');
    write('upload.keystore', 'binary');
    const result = run(tmp);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('upload.keystore');
    expect(result.stderr).toContain('release.p12');
  });

  it('rejects hard-coded credential literals', () => {
    const keyName = 'api' + 'Key';
    write('src/config.ts', 'export const ' + keyName + " = '" + '0123456789abcdef' + "';\n");
    const result = run(tmp);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('hard-coded credential literal');
  });

  it('rejects credentials baked into build output', () => {
    const keyName = 'api' + 'Key';
    write('dist/app.js', 'const ' + keyName + " = '" + '0123456789abcdef' + "';\n");
    const result = run(tmp);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('build output contains a credential literal');
  });

  it('chains the scope guard', () => {
    write('app/(tabs)/terminal/index.tsx', 'export default function Page() { return null; }\n');
    const result = run(tmp);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('route outside whitelist /(tabs)/terminal');
  });

  it('passes a clean fixture', () => {
    write('app/index.tsx', 'export default function Page() { return null; }\n');
    write('src/core/i18n/locales/zh-CN.ts', "export default { app: { name: 'HWPanel' } };\n");
    const result = run(tmp);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});
