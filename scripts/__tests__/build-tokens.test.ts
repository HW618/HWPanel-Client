import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repoRoot = resolve(__dirname, '..', '..');
const script = join(repoRoot, 'scripts', 'build-tokens.mjs');
const generatedFile = join(repoRoot, 'src', 'core', 'theme', 'tokens.generated.ts');

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'hwpanel-tokens-'));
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

function writeFixture(tokens: unknown): string {
  const path = join(tmp, 'tokens.json');
  writeFileSync(path, JSON.stringify(tokens, null, 2));
  return path;
}

function baseFixture() {
  const semanticLight = {
    'bg.canvas': { $value: '#F2F3F6', $type: 'color' },
    'bg.pillGlass': { $value: 'rgba(255, 255, 255, 0.82)', $type: 'color' },
    'bg.heroGradient': {
      $value: [
        { color: '#DDE4F5', position: 0 },
        { color: '#EDF0F7', position: 0.22 },
      ],
      $type: 'gradient',
    },
    'text.primary': { $value: '#171B26', $type: 'color' },
    'test.pillAlias': { $value: '{bg.pillGlass}', $type: 'color' },
  };
  const semanticDark = {
    'bg.canvas': { $value: '#0D1017', $type: 'color' },
    'bg.pillGlass': { $value: 'rgba(31, 38, 54, 0.82)', $type: 'color' },
    'bg.heroGradient': {
      $value: [{ color: '#15213B', position: 0 }],
      $type: 'gradient',
    },
    'text.primary': { $value: '#F3F6FC', $type: 'color' },
    'test.pillAlias': { $value: '{bg.pillGlass}', $type: 'color' },
  };

  return {
    color: {
      primitive: {
        blue: {
          500: { $value: '#2F6BFF', $type: 'color' },
        },
      },
      semantic: { light: semanticLight, dark: semanticDark },
    },
    typography: {
      fontFamily: {
        sans: { $value: ['SF Pro Text', 'sans-serif'], $type: 'fontFamily' },
        mono: { $value: ['SFMono-Regular', 'monospace'], $type: 'fontFamily' },
      },
      scale: {
        body: {
          $type: 'typography',
          $value: {
            fontFamily: '{typography.fontFamily.sans}',
            fontSize: '15px',
            lineHeight: '22px',
            fontWeight: 400,
            letterSpacing: '0px',
          },
        },
        code: {
          $type: 'typography',
          $value: {
            fontFamily: '{typography.fontFamily.mono}',
            fontSize: '12px',
            lineHeight: '19px',
            fontWeight: 400,
            letterSpacing: '0px',
          },
        },
        metricLarge: {
          $type: 'typography',
          $value: {
            fontFamily: '{typography.fontFamily.sans}',
            fontSize: '20px',
            lineHeight: '24px',
            fontWeight: 700,
            letterSpacing: '-0.4px',
          },
          $extensions: { hwpanel: { fontVariantNumeric: 'tabular-nums' } },
        },
      },
    },
    spacing: {
      1: { $value: '4px', $type: 'dimension' },
      cardGap: { $value: '12px', $type: 'dimension' },
      legacy: { $value: '{spacing.3}', $type: 'dimension' },
    },
    radius: {
      md: { $value: '16px', $type: 'dimension' },
    },
    borderWidth: {
      hairline: { $value: '1px', $type: 'dimension' },
    },
    iconSize: {
      md: { $value: '20px', $type: 'dimension' },
    },
    blur: {
      tabBar: { $value: '18px', $type: 'dimension' },
      pill: { $value: '12px', $type: 'dimension' },
    },
    opacity: {
      disabled: { $value: 0.45, $type: 'number' },
    },
    elevation: {
      light: {
        card: {
          $type: 'shadow',
          $value: {
            offsetX: '0px',
            offsetY: '8px',
            blur: '24px',
            spread: '0px',
            color: 'rgba(20, 30, 60, 0.06)',
          },
          $extensions: { hwpanel: { androidElevation: 2 } },
        },
      },
      dark: {
        card: {
          $type: 'shadow',
          $value: {
            offsetX: '0px',
            offsetY: '6px',
            blur: '20px',
            spread: '0px',
            color: 'rgba(0, 0, 0, 0.32)',
          },
          $extensions: { hwpanel: { androidElevation: 2 } },
        },
      },
    },
    zIndex: {
      modal: { $value: 80, $type: 'number' },
      toast: { $value: 95, $type: 'number' },
    },
    motion: {
      duration: { fast: { $value: '160ms', $type: 'duration' } },
      easing: { standard: { $value: [0.2, 0.7, 0.2, 1], $type: 'cubicBezier' } },
      pressScale: { $value: 0.97, $type: 'number' },
    },
    $extensions: {
      hwpanel: {
        layout: { tabBarHeight: 56 },
        components: {
          tabBar: {
            activeIndicator: 'bottom-dot-5px',
            fixedIds: ['overview', 'settings'],
            items: [{ id: 'overview', label: '概览', icon: 'gauge' }],
            maxColumns: 5,
            optionalLimit: 3,
          },
          loadThresholds: { normalMax: 69, warningMax: 89, dangerMin: 90 },
        },
      },
    },
  };
}

describe('build-tokens', () => {
  it('keeps the committed tokens module reproducible', () => {
    expect(existsSync(generatedFile)).toBe(true);
    const result = run(['check']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('builds a deterministic, platform-converted tokens module', () => {
    const out = join(tmp, 'tokens.generated.ts');
    const fixture = writeFixture(baseFixture());

    const first = run(['build', '--tokens', fixture, '--out', out]);
    expect(first.status).toBe(0);
    const source = readFileSync(out, 'utf8');

    const second = run(['build', '--tokens', fixture, '--out', out]);
    expect(second.status).toBe(0);
    expect(readFileSync(out, 'utf8')).toBe(source);

    expect(source).toContain("'1': 4,");
    expect(source).toContain('fontSize: 15,');
    expect(source).not.toContain('15px');
    expect(source).toContain("fontFamily: 'sans'");
    expect(source).toContain("fontFamily: 'mono'");
    expect(source).toContain('letterSpacing: -0.4,');
    expect(source).toContain("fontVariant: ['tabular-nums']");
    expect(source).toContain('shadowRadius: 24,');
    expect(source).toContain('shadowOpacity: 0.06,');
    expect(source).toContain("shadowColor: 'rgb(20, 30, 60)',");
    expect(source).toContain('elevation: 2,');
    expect(source).toContain('activeDotSize: 5,');
    expect(source).toContain('maxColumns: 5,');
    expect(source).toContain('optionalLimit: 3,');
    expect(source).toContain('legacy: 12,');
    expect(source).not.toContain('概览');

    const semanticBlock = source.slice(
      source.indexOf('export const lightSemantic'),
      source.indexOf('export type SemanticKey'),
    );
    expect(semanticBlock).not.toContain('bg.heroGradient');
    expect(semanticBlock).toContain("'test.pillAlias': 'rgba(255, 255, 255, 0.82)'");

    const gradientBlock = source.slice(
      source.indexOf('export const lightGradients'),
      source.indexOf('export type GradientKey'),
    );
    expect(gradientBlock).toContain("'bg.heroGradient'");
  });

  it('rejects an unknown token reference', () => {
    const tokens = baseFixture();
    tokens.typography.scale.body.$value.fontFamily = '{color.missing}';
    const fixture = writeFixture(tokens);
    const out = join(tmp, 'tokens.generated.ts');

    const result = run(['build', '--tokens', fixture, '--out', out]);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('color.missing');
    expect(result.stderr.toLowerCase()).toContain('unknown');
    expect(existsSync(out)).toBe(false);
  });

  it('rejects a leaf without $type', () => {
    const tokens = baseFixture() as Record<string, unknown>;
    const spacing = tokens.spacing as Record<string, unknown>;
    spacing.bad = { $value: '4px' };
    const fixture = writeFixture(tokens);
    const out = join(tmp, 'tokens.generated.ts');

    const result = run(['build', '--tokens', fixture, '--out', out]);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('$type');
  });

  it('rejects light/dark semantic key drift', () => {
    const tokens = baseFixture();
    (tokens.color.semantic.light as Record<string, unknown>)['extra.key'] = {
      $value: '#000000',
      $type: 'color',
    };
    const fixture = writeFixture(tokens);
    const out = join(tmp, 'tokens.generated.ts');

    const result = run(['build', '--tokens', fixture, '--out', out]);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('extra.key');
  });

  it('detects a stale committed module in check mode', () => {
    const out = join(tmp, 'tokens.generated.ts');
    const fixture = writeFixture(baseFixture());

    expect(run(['build', '--tokens', fixture, '--out', out]).status).toBe(0);
    expect(run(['check', '--tokens', fixture, '--out', out]).status).toBe(0);

    writeFileSync(out, `${readFileSync(out, 'utf8')}\n// drift\n`);

    const stale = run(['check', '--tokens', fixture, '--out', out]);
    expect(stale.status).not.toBe(0);
    expect(stale.stderr.toLowerCase()).toContain('out of date');
  });
});
