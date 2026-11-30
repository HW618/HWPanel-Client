import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repoRoot = resolve(__dirname, '..', '..');
const script = join(repoRoot, 'scripts', 'check-contrast.mjs');

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'hwpanel-contrast-'));
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

function run(args: string[]) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
}

describe('check-contrast', () => {
  it('passes all 16 text/background pairs in the design tokens', () => {
    const result = run([]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('16/16');
    expect(result.stdout).toContain('4.69');
  });

  it('fails when a text/background pair is below 4.5:1', () => {
    const blackOnBlack = {
      color: {
        semantic: {
          light: {
            'bg.canvas': { $value: '#000000', $type: 'color' },
            'bg.surface': { $value: '#000000', $type: 'color' },
            'text.primary': { $value: '#000000', $type: 'color' },
            'text.secondary': { $value: '#000000', $type: 'color' },
            'text.muted': { $value: '#000000', $type: 'color' },
            'text.subtle': { $value: '#000000', $type: 'color' },
          },
          dark: {
            'bg.canvas': { $value: '#FFFFFF', $type: 'color' },
            'bg.surface': { $value: '#FFFFFF', $type: 'color' },
            'text.primary': { $value: '#FFFFFF', $type: 'color' },
            'text.secondary': { $value: '#FFFFFF', $type: 'color' },
            'text.muted': { $value: '#FFFFFF', $type: 'color' },
            'text.subtle': { $value: '#FFFFFF', $type: 'color' },
          },
        },
      },
    };
    const fixture = join(tmp, 'tokens.json');
    writeFileSync(fixture, JSON.stringify(blackOnBlack));

    const result = run(['--tokens', fixture]);

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('FAIL');
    expect(result.stdout).toContain('1.00');
  });
});
