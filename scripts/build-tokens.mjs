#!/usr/bin/env node
/**
 * Token pipeline: docs/design/tokens.json (strict DTCG v1.0.1)
 *   -> src/core/theme/tokens.generated.ts
 *
 * Contract: contracts/local/tokens.md
 *   - 184 leaf tokens, aliases resolved, unknown references exit non-zero.
 *   - Platform conversion: px -> number, ms -> number, shadow -> RN props,
 *     font stacks -> RN font-family roles (resolved by the Theme at runtime).
 *   - $extensions.hwpanel is split into layoutConfig / appConfig, never mixed
 *     into the theme token maps.
 *
 * Usage:
 *   node scripts/build-tokens.mjs build [--tokens path] [--out path]
 *   node scripts/build-tokens.mjs check [--tokens path] [--out path]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_TOKENS = path.join(ROOT, 'docs/design/tokens.json');
const DEFAULT_OUT = path.join(ROOT, 'src/core/theme/tokens.generated.ts');

const REQUIRED_GROUPS = [
  'color',
  'typography',
  'spacing',
  'radius',
  'borderWidth',
  'iconSize',
  'blur',
  'opacity',
  'elevation',
  'zIndex',
  'motion',
  '$extensions',
];

const KNOWN_TYPES = new Set([
  'color',
  'gradient',
  'fontFamily',
  'typography',
  'dimension',
  'number',
  'shadow',
  'duration',
  'cubicBezier',
]);

/**
 * Defensive fallback for the four OpenDesign internal IDs that used to leak
 * out of the design export (contracts/local/tokens.md §2). v1.0.1 has zero
 * hits; if a future export reintroduces one, it is mapped instead of guessed.
 */
const LEGACY_ALIASES = {
  'bg.heroGradient': { group: 'color', key: 'bg.canvas' },
  'bg.pillGlass': { group: 'color', key: 'bg.pillGlass' },
  'spacing.3': { group: 'spacing', key: 'cardGap' },
  'spacing.4': { group: 'spacing', key: 'cardPadding' },
};

const REFERENCE = /^\{([^{}]+)\}$/;

class TokenError extends Error {}

function fail(message) {
  throw new TokenError(message);
}

function readTokens(tokensPath) {
  let raw;
  try {
    raw = fs.readFileSync(tokensPath, 'utf8');
  } catch (error) {
    fail(`cannot read tokens file ${tokensPath}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    fail(`invalid JSON in ${tokensPath}: ${error.message}`);
  }
}

function indexTokens(root) {
  const index = new Map();

  function walk(node, trail) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      return;
    }
    if (Object.prototype.hasOwnProperty.call(node, '$value')) {
      const id = trail.join('.');
      if (typeof node.$type !== 'string' || node.$type.length === 0) {
        fail(`${id}: token is missing $type`);
      }
      if (!KNOWN_TYPES.has(node.$type)) {
        fail(`${id}: unsupported $type "${node.$type}"`);
      }
      index.set(id, node);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith('$')) {
        continue;
      }
      walk(value, [...trail, key]);
    }
  }

  walk(root, []);
  return index;
}

function resolveReference(reference, mode, index, seen) {
  // Real token paths win; the legacy table is only a fallback for IDs that no
  // longer exist in the design export (contracts/local/tokens.md §2).
  let id = reference;
  if (!index.has(id)) {
    const alias = LEGACY_ALIASES[reference];
    if (!alias) {
      fail(`Unknown token reference "{${reference}}"`);
    }
    id =
      alias.group === 'color'
        ? `color.semantic.${mode ?? 'light'}.${alias.key}`
        : `${alias.group}.${alias.key}`;
  }

  if (seen.has(id)) {
    fail(`circular token reference: ${id}`);
  }
  const node = index.get(id);
  if (!node) {
    fail(`Unknown token reference "{${reference}}" (resolved as ${id})`);
  }
  seen.add(id);
  try {
    return resolveDeep(node.$value, mode, index, seen);
  } finally {
    seen.delete(id);
  }
}

function resolveDeep(value, mode, index, seen) {
  if (typeof value === 'string') {
    const match = REFERENCE.exec(value);
    return match ? resolveReference(match[1].trim(), mode, index, seen) : value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => resolveDeep(entry, mode, index, seen));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, resolveDeep(entry, mode, index, seen)]),
    );
  }
  return value;
}

function resolveLeaf(node, id, mode, index) {
  return resolveDeep(node.$value, mode, index, new Set());
}

function pxToNumber(value, id) {
  if (typeof value !== 'string') {
    fail(`${id}: expected a px string, got ${JSON.stringify(value)}`);
  }
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(value);
  if (!match) {
    fail(`${id}: expected a px value, got ${JSON.stringify(value)}`);
  }
  return Number(match[1]);
}

function msToNumber(value, id) {
  if (typeof value !== 'string') {
    fail(`${id}: expected a duration string, got ${JSON.stringify(value)}`);
  }
  const match = /^(-?\d+(?:\.\d+)?)ms$/.exec(value);
  if (!match) {
    fail(`${id}: expected a ms duration, got ${JSON.stringify(value)}`);
  }
  return Number(match[1]);
}

function numberValue(value, id) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${id}: expected a finite number, got ${JSON.stringify(value)}`);
  }
  return value;
}

function stringValue(value, id) {
  if (typeof value !== 'string' || value.length === 0) {
    fail(`${id}: expected a non-empty string, got ${JSON.stringify(value)}`);
  }
  return value;
}

function parseRgbColor(value, id) {
  if (typeof value !== 'string') {
    fail(`${id}: expected a color string, got ${JSON.stringify(value)}`);
  }
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] === undefined ? 1 : Number(rgba[4]),
    };
  }
  const hex = /^#([0-9a-fA-F]{6})$/.exec(value);
  if (hex) {
    const int = Number.parseInt(hex[1], 16);
    return { r: (int >> 16) & 0xff, g: (int >> 8) & 0xff, b: int & 0xff, a: 1 };
  }
  const shortHex = /^#([0-9a-fA-F]{3})$/.exec(value);
  if (shortHex) {
    const [r, g, b] = shortHex[1];
    return {
      r: Number.parseInt(`${r}${r}`, 16),
      g: Number.parseInt(`${g}${g}`, 16),
      b: Number.parseInt(`${b}${b}`, 16),
      a: 1,
    };
  }
  fail(`${id}: unsupported color ${JSON.stringify(value)}`);
}

function buildSemantic(tokens, mode, index) {
  const semantic = tokens.color?.semantic?.[mode];
  if (!semantic || typeof semantic !== 'object') {
    fail(`missing color.semantic.${mode}`);
  }

  const colors = {};
  const gradients = {};

  for (const [key, node] of Object.entries(semantic)) {
    if (
      !node ||
      typeof node !== 'object' ||
      !Object.prototype.hasOwnProperty.call(node, '$value')
    ) {
      fail(`color.semantic.${mode}.${key}: expected a token leaf`);
    }
    const id = `color.semantic.${mode}.${key}`;
    const value = resolveLeaf(node, id, mode, index);
    if (node.$type === 'gradient') {
      if (!Array.isArray(value)) {
        fail(`${id}: expected a gradient stop array`);
      }
      gradients[key] = value.map((stop, position) => ({
        color: stringValue(stop?.color, `${id}[${position}].color`),
        position: numberValue(stop?.position, `${id}[${position}].position`),
      }));
    } else if (node.$type === 'color') {
      colors[key] = stringValue(value, id);
    } else {
      fail(`${id}: unsupported semantic $type "${node.$type}"`);
    }
  }

  return { colors, gradients };
}

function assertMatchingKeys(light, dark, label) {
  const lightKeys = Object.keys(light).sort();
  const darkKeys = Object.keys(dark).sort();
  const onlyLight = lightKeys.filter((key) => !darkKeys.includes(key));
  const onlyDark = darkKeys.filter((key) => !lightKeys.includes(key));
  if (onlyLight.length > 0 || onlyDark.length > 0) {
    fail(`${label} light/dark keys differ: ${[...onlyLight, ...onlyDark].join(', ')}`);
  }
}

function buildTypography(tokens, index) {
  const scale = tokens.typography?.scale;
  if (!scale || typeof scale !== 'object') {
    fail('missing typography.scale');
  }

  const output = {};
  for (const [key, node] of Object.entries(scale)) {
    if (!node || typeof node !== 'object' || node.$type !== 'typography') {
      fail(`typography.scale.${key}: expected a typography token`);
    }
    const id = `typography.scale.${key}`;
    const value = resolveLeaf(node, id, undefined, index);
    const stack = value?.fontFamily;
    if (!Array.isArray(stack) || stack.length === 0) {
      fail(`${id}.fontFamily: expected a resolved font stack`);
    }
    const family = stack.join(' ').toLowerCase();
    const fontFamily = /mono|consolas|courier/.test(family) ? 'mono' : 'sans';
    const fontWeight = numberValue(value.fontWeight, `${id}.fontWeight`);
    if (![400, 500, 600, 700].includes(fontWeight)) {
      fail(`${id}.fontWeight: unsupported weight ${fontWeight}`);
    }
    const spec = {
      fontFamily,
      fontSize: pxToNumber(value.fontSize, `${id}.fontSize`),
      lineHeight: pxToNumber(value.lineHeight, `${id}.lineHeight`),
      fontWeight,
      letterSpacing: pxToNumber(value.letterSpacing, `${id}.letterSpacing`),
    };
    const numeric = node.$extensions?.hwpanel?.fontVariantNumeric;
    if (numeric !== undefined) {
      spec.fontVariant = [stringValue(numeric, `${id}.fontVariantNumeric`)];
    }
    output[key] = spec;
  }
  return output;
}

function buildDimensionGroup(tokens, group, index) {
  const source = tokens[group];
  if (!source || typeof source !== 'object') {
    fail(`missing ${group}`);
  }
  const output = {};
  for (const [key, node] of Object.entries(source)) {
    if (!node || typeof node !== 'object' || node.$type !== 'dimension') {
      fail(`${group}.${key}: expected a dimension token`);
    }
    output[key] = pxToNumber(
      resolveLeaf(node, `${group}.${key}`, undefined, index),
      `${group}.${key}`,
    );
  }
  return output;
}

function buildNumberGroup(tokens, group, index) {
  const source = tokens[group];
  if (!source || typeof source !== 'object') {
    fail(`missing ${group}`);
  }
  const output = {};
  for (const [key, node] of Object.entries(source)) {
    if (!node || typeof node !== 'object' || node.$type !== 'number') {
      fail(`${group}.${key}: expected a number token`);
    }
    output[key] = numberValue(
      resolveLeaf(node, `${group}.${key}`, undefined, index),
      `${group}.${key}`,
    );
  }
  return output;
}

function buildShadow(node, id) {
  if (!node || node.$type !== 'shadow') {
    fail(`${id}: expected a shadow token`);
  }
  const value = node.$value;
  const color = parseRgbColor(value?.color, `${id}.color`);
  const shadow = {
    shadowOffset: {
      width: pxToNumber(value.offsetX, `${id}.offsetX`),
      height: pxToNumber(value.offsetY, `${id}.offsetY`),
    },
    shadowRadius: pxToNumber(value.blur, `${id}.blur`),
    shadowColor: `rgb(${color.r}, ${color.g}, ${color.b})`,
    shadowOpacity: color.a,
    elevation: numberValue(
      node.$extensions?.hwpanel?.androidElevation ?? 0,
      `${id}.androidElevation`,
    ),
  };
  const highlight = node.$extensions?.hwpanel?.topHighlightBorder;
  if (highlight !== undefined) {
    shadow.topHighlightBorder = stringValue(highlight, `${id}.topHighlightBorder`);
  }
  return shadow;
}

function buildElevation(tokens) {
  const source = tokens.elevation;
  if (!source || typeof source !== 'object') {
    fail('missing elevation');
  }
  const output = {};
  for (const mode of ['light', 'dark']) {
    const modeSource = source[mode];
    if (!modeSource || typeof modeSource !== 'object') {
      fail(`missing elevation.${mode}`);
    }
    const shadows = {};
    for (const [key, node] of Object.entries(modeSource)) {
      shadows[key] = buildShadow(node, `elevation.${mode}.${key}`);
    }
    output[mode] = shadows;
  }
  return output;
}

function buildMotion(tokens, index) {
  const source = tokens.motion;
  if (!source || typeof source !== 'object') {
    fail('missing motion');
  }
  const durations = {};
  for (const [key, node] of Object.entries(source.duration ?? {})) {
    if (!node || node.$type !== 'duration') {
      fail(`motion.duration.${key}: expected a duration token`);
    }
    durations[key] = msToNumber(
      resolveLeaf(node, `motion.duration.${key}`, undefined, index),
      `motion.duration.${key}`,
    );
  }
  const easingNode = source.easing?.standard;
  if (!easingNode || easingNode.$type !== 'cubicBezier') {
    fail('motion.easing.standard: expected a cubicBezier token');
  }
  const easing = resolveLeaf(easingNode, 'motion.easing.standard', undefined, index);
  if (!Array.isArray(easing) || easing.length !== 4) {
    fail('motion.easing.standard: expected four numbers');
  }
  return {
    duration: durations,
    easing: easing.map((entry, i) => numberValue(entry, `motion.easing.standard[${i}]`)),
    pressScale: numberValue(
      resolveLeaf(source.pressScale, 'motion.pressScale', undefined, index),
      'motion.pressScale',
    ),
  };
}

function buildLayoutConfig(tokens) {
  const layout = tokens.$extensions?.hwpanel?.layout;
  if (!layout || typeof layout !== 'object') {
    fail('missing $extensions.hwpanel.layout');
  }
  return structuredClone(layout);
}

function buildAppConfig(tokens) {
  const components = tokens.$extensions?.hwpanel?.components;
  if (!components || typeof components !== 'object') {
    fail('missing $extensions.hwpanel.components');
  }
  const tabBar = components.tabBar;
  if (!tabBar || typeof tabBar !== 'object') {
    fail('missing $extensions.hwpanel.components.tabBar');
  }
  const indicator = stringValue(tabBar.activeIndicator, 'components.tabBar.activeIndicator');
  const dotMatch = /(\d+)px/.exec(indicator);
  if (!dotMatch) {
    fail(`components.tabBar.activeIndicator: cannot derive size from ${JSON.stringify(indicator)}`);
  }
  const items = Array.isArray(tabBar.items)
    ? tabBar.items.map((item, index) => ({
        id: stringValue(item?.id, `components.tabBar.items[${index}].id`),
        icon: stringValue(item?.icon, `components.tabBar.items[${index}].icon`),
      }))
    : [];
  const fixedIds = Array.isArray(tabBar.fixedIds)
    ? tabBar.fixedIds.map((id, index) => stringValue(id, `components.tabBar.fixedIds[${index}]`))
    : [];

  return {
    tabBar: {
      activeDotSize: Number(dotMatch[1]),
      fixedIds,
      items,
      maxColumns: numberValue(tabBar.maxColumns, 'components.tabBar.maxColumns'),
      optionalLimit: numberValue(tabBar.optionalLimit, 'components.tabBar.optionalLimit'),
    },
    loadThresholds: components.loadThresholds ?? {},
  };
}

function quoteString(value) {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function formatKey(key) {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : quoteString(key);
}

function emitValue(value, depth) {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '[]';
    }
    if (value.every((entry) => entry === null || typeof entry !== 'object')) {
      return `[${value.map((entry) => emitValue(entry, 0)).join(', ')}]`;
    }
    const inner = value
      .map((entry) => `${'  '.repeat(depth + 1)}${emitValue(entry, depth + 1)},`)
      .join('\n');
    return `[\n${inner}\n${pad}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return '{}';
    }
    const inner = entries
      .map(
        ([key, entry]) =>
          `${'  '.repeat(depth + 1)}${formatKey(key)}: ${emitValue(entry, depth + 1)},`,
      )
      .join('\n');
    return `{\n${inner}\n${pad}}`;
  }
  if (typeof value === 'string') {
    return quoteString(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      fail(`cannot serialize non-finite number ${value}`);
    }
    return String(value);
  }
  if (typeof value === 'boolean') {
    return String(value);
  }
  fail(`cannot serialize value of type ${typeof value}`);
}

function renderModule(tokens) {
  for (const group of REQUIRED_GROUPS) {
    if (!Object.prototype.hasOwnProperty.call(tokens, group)) {
      fail(`missing required token group "${group}"`);
    }
  }

  const index = indexTokens(tokens);
  const light = buildSemantic(tokens, 'light', index);
  const dark = buildSemantic(tokens, 'dark', index);
  assertMatchingKeys(light.colors, dark.colors, 'color.semantic');
  assertMatchingKeys(light.gradients, dark.gradients, 'color.semantic gradient');

  const typography = buildTypography(tokens, index);
  const spacing = buildDimensionGroup(tokens, 'spacing', index);
  const radius = buildDimensionGroup(tokens, 'radius', index);
  const borderWidth = buildDimensionGroup(tokens, 'borderWidth', index);
  const iconSize = buildDimensionGroup(tokens, 'iconSize', index);
  const blurRadius = buildDimensionGroup(tokens, 'blur', index);
  const opacityTokens = buildNumberGroup(tokens, 'opacity', index);
  const zIndex = buildNumberGroup(tokens, 'zIndex', index);
  const elevation = buildElevation(tokens);
  const motion = buildMotion(tokens, index);
  const layoutConfig = buildLayoutConfig(tokens);
  const appConfig = buildAppConfig(tokens);
  const version = tokens.$extensions?.hwpanel?.meta?.version ?? 'unknown';

  const header = [
    '// AUTO-GENERATED FILE. DO NOT EDIT.',
    `// Source: docs/design/tokens.json (v${version})`,
    '// Regenerate with `npm run tokens:build`; CI verifies `npm run tokens:check`.',
    '',
  ].join('\n');

  const body = [
    `export const lightSemantic = ${emitValue(light.colors, 0)} as const;`,
    `export const darkSemantic = ${emitValue(dark.colors, 0)} as const;`,
    'export type SemanticKey = keyof typeof lightSemantic;',
    '',
    `export const lightGradients = ${emitValue(light.gradients, 0)} as const;`,
    `export const darkGradients = ${emitValue(dark.gradients, 0)} as const;`,
    'export type GradientKey = keyof typeof lightGradients;',
    '',
    'export interface GradientStop {',
    '  readonly color: string;',
    '  readonly position: number;',
    '}',
    '',
    'export interface TypeScaleSpec {',
    "  readonly fontFamily: 'sans' | 'mono';",
    '  readonly fontSize: number;',
    '  readonly lineHeight: number;',
    '  readonly fontWeight: 400 | 500 | 600 | 700;',
    '  readonly letterSpacing: number;',
    "  readonly fontVariant?: readonly 'tabular-nums'[];",
    '}',
    '',
    `export const typography = ${emitValue(typography, 0)} as const;`,
    'export type TypeScaleKey = keyof typeof typography;',
    '',
    `export const spacing = ${emitValue(spacing, 0)} as const;`,
    'export type SpacingKey = keyof typeof spacing;',
    '',
    `export const radius = ${emitValue(radius, 0)} as const;`,
    'export type RadiusKey = keyof typeof radius;',
    '',
    `export const borderWidth = ${emitValue(borderWidth, 0)} as const;`,
    'export type BorderWidthKey = keyof typeof borderWidth;',
    '',
    `export const iconSize = ${emitValue(iconSize, 0)} as const;`,
    'export type IconSizeKey = keyof typeof iconSize;',
    '',
    `export const blurRadius = ${emitValue(blurRadius, 0)} as const;`,
    'export type BlurKey = keyof typeof blurRadius;',
    '',
    `export const opacityTokens = ${emitValue(opacityTokens, 0)} as const;`,
    'export type OpacityKey = keyof typeof opacityTokens;',
    '',
    `export const zIndex = ${emitValue(zIndex, 0)} as const;`,
    'export type ZIndexKey = keyof typeof zIndex;',
    '',
    'export interface ShadowSpec {',
    '  readonly shadowOffset: { readonly width: number; readonly height: number };',
    '  readonly shadowRadius: number;',
    '  readonly shadowColor: string;',
    '  readonly shadowOpacity: number;',
    '  readonly elevation: number;',
    '  readonly topHighlightBorder?: string;',
    '}',
    '',
    `export const elevation = ${emitValue(elevation, 0)} as const;`,
    'export type ElevationKey = keyof typeof elevation.light;',
    '',
    `export const motion = ${emitValue(motion, 0)} as const;`,
    '',
    `export const layoutConfig = ${emitValue(layoutConfig, 0)} as const;`,
    '',
    `export const appConfig = ${emitValue(appConfig, 0)} as const;`,
    '',
  ].join('\n');

  return `${header}${body}`;
}

function rel(file) {
  return path.relative(ROOT, file) || file;
}

function main() {
  const positional = [];
  const options = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--tokens' || arg === '--out') {
      const value = argv[i + 1];
      if (!value) {
        fail(`${arg} requires a path`);
      }
      options[arg.slice(2)] = value;
      i += 1;
    } else if (arg.startsWith('-')) {
      fail(`unknown option ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  const mode = positional[0] ?? 'build';
  if (mode !== 'build' && mode !== 'check') {
    fail(`unknown mode "${mode}" (expected build or check)`);
  }
  if (positional.length > 1) {
    fail(`unexpected argument "${positional[1]}"`);
  }

  const tokensPath = path.resolve(ROOT, options.tokens ?? DEFAULT_TOKENS);
  const outPath = path.resolve(ROOT, options.out ?? DEFAULT_OUT);
  const source = readTokens(tokensPath);
  const generated = renderModule(source);

  if (mode === 'check') {
    let current;
    try {
      current = fs.readFileSync(outPath, 'utf8');
    } catch {
      fail(`${rel(outPath)} is missing; run npm run tokens:build`);
    }
    if (current !== generated) {
      fail(`${rel(outPath)} is out of date; run npm run tokens:build`);
    }
    console.log(`[tokens] check: ${rel(outPath)} is up to date`);
    return;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated);
  console.log(`[tokens] wrote ${rel(outPath)} from ${rel(tokensPath)}`);
}

try {
  main();
} catch (error) {
  if (error instanceof TokenError) {
    console.error(`[tokens] ${error.message}`);
  } else {
    console.error(`[tokens] unexpected error: ${error.stack ?? error.message}`);
  }
  process.exitCode = 1;
}
