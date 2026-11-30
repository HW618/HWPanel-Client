#!/usr/bin/env node
/**
 * Contrast regression gate (contracts/local/tokens.md §7).
 *
 * Checks the 4 text tokens against bg.surface / bg.canvas in both light and
 * dark modes (16 pairs). Every pair must be >= 4.5:1 (WCAG AA, normal text).
 *
 * Usage: node scripts/check-contrast.mjs [--tokens path]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_TOKENS = path.join(ROOT, 'docs/design/tokens.json');
const THRESHOLD = 4.5;

const TEXT_KEYS = ['text.primary', 'text.secondary', 'text.muted', 'text.subtle'];
const BACKGROUND_KEYS = ['bg.surface', 'bg.canvas'];
const MODES = ['light', 'dark'];

class ContrastError extends Error {}

function fail(message) {
  throw new ContrastError(message);
}

function parseArgs(argv) {
  let tokensPath = DEFAULT_TOKENS;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--tokens') {
      if (!argv[i + 1]) {
        fail('--tokens requires a path');
      }
      tokensPath = path.resolve(ROOT, argv[i + 1]);
      i += 1;
    } else {
      fail(`unknown argument ${argv[i]}`);
    }
  }
  return tokensPath;
}

function parseHex(value, id) {
  if (typeof value !== 'string') {
    fail(`${id}: expected a color string, got ${JSON.stringify(value)}`);
  }
  const long = /^#([0-9a-fA-F]{6})$/.exec(value);
  if (long) {
    const int = Number.parseInt(long[1], 16);
    return [(int >> 16) & 0xff, (int >> 8) & 0xff, int & 0xff];
  }
  const short = /^#([0-9a-fA-F]{3})$/.exec(value);
  if (short) {
    return short[1].split('').map((digit) => Number.parseInt(`${digit}${digit}`, 16));
  }
  fail(`${id}: contrast gate needs an opaque hex color, got ${JSON.stringify(value)}`);
}

function channelLuminance(channel) {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance([red, green, blue]) {
  return (
    0.2126 * channelLuminance(red) +
    0.7152 * channelLuminance(green) +
    0.0722 * channelLuminance(blue)
  );
}

function contrastRatio(foreground, background) {
  const lighter = Math.max(foreground, background);
  const darker = Math.min(foreground, background);
  return (lighter + 0.05) / (darker + 0.05);
}

function readTokens(tokensPath) {
  try {
    return JSON.parse(fs.readFileSync(tokensPath, 'utf8'));
  } catch (error) {
    fail(`cannot read tokens file ${tokensPath}: ${error.message}`);
  }
}

function colorValue(semantic, mode, key) {
  const id = `color.semantic.${mode}.${key}`;
  const node = semantic?.[mode]?.[key];
  if (!node || typeof node !== 'object' || typeof node.$value !== 'string') {
    fail(`${id}: missing or not a color token`);
  }
  return parseHex(node.$value, id);
}

function pad(value, width) {
  return String(value).padEnd(width);
}

function main() {
  const tokensPath = parseArgs(process.argv.slice(2));
  const tokens = readTokens(tokensPath);
  const semantic = tokens.color?.semantic;
  if (!semantic || typeof semantic !== 'object') {
    fail('missing color.semantic');
  }

  const rows = [];
  let failures = 0;
  let lowest = { ratio: Number.POSITIVE_INFINITY, label: '' };

  for (const mode of MODES) {
    for (const textKey of TEXT_KEYS) {
      for (const backgroundKey of BACKGROUND_KEYS) {
        const foreground = relativeLuminance(colorValue(semantic, mode, textKey));
        const background = relativeLuminance(colorValue(semantic, mode, backgroundKey));
        const ratio = contrastRatio(foreground, background);
        const passed = ratio >= THRESHOLD;
        if (!passed) {
          failures += 1;
        }
        if (ratio < lowest.ratio) {
          lowest = { ratio, label: `${textKey} on ${mode} ${backgroundKey}` };
        }
        rows.push({ mode, textKey, backgroundKey, ratio, passed });
      }
    }
  }

  console.log(
    `${pad('mode', 6)}${pad('text', 16)}${pad('background', 13)}${pad('ratio', 8)}min    result`,
  );
  for (const row of rows) {
    console.log(
      `${pad(row.mode, 6)}${pad(row.textKey, 16)}${pad(row.backgroundKey, 13)}${pad(
        row.ratio.toFixed(2),
        8,
      )}${pad(THRESHOLD.toFixed(2), 7)}${row.passed ? 'ok' : 'FAIL'}`,
    );
  }

  const total = rows.length;
  if (failures > 0) {
    console.log(
      `FAIL ${failures}/${total} pairs below ${THRESHOLD.toFixed(2)}:1 (lowest ${lowest.ratio.toFixed(
        2,
      )}: ${lowest.label})`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    `${total}/${total} pairs >= ${THRESHOLD.toFixed(2)}:1 (lowest ${lowest.ratio.toFixed(2)}: ${
      lowest.label
    })`,
  );
}

try {
  main();
} catch (error) {
  if (error instanceof ContrastError) {
    console.error(`[contrast] ${error.message}`);
  } else {
    console.error(`[contrast] unexpected error: ${error.stack ?? error.message}`);
  }
  process.exitCode = 1;
}
