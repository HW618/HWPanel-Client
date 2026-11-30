#!/usr/bin/env node
/**
 * Pre-release gate (docs/tasks.md T13).
 *
 * Static checks always run:
 *   1. no signing/credential artifacts in the tree;
 *   2. no hard-coded credential literals in production source;
 *   3. scripts/check-scope.mjs (route + copy + identifier whitelist).
 *
 * Unless `--static-only` is passed it then runs the full gate:
 *   tokens:check, typecheck, lint, format:check, test.
 *
 * Usage: node scripts/release-check.mjs [--root path] [--static-only]
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(SCRIPT_DIR, '..');

const FORBIDDEN_ARTIFACT = /(?:\.jks|\.keystore|\.mobileprovision|\.p12|\.key)$|^\.env(?:\.|$)/i;

const SKIP_DIRS = new Set([
  '.git',
  '.expo',
  '.planning',
  'android',
  'coverage',
  'dist',
  'ios',
  'node_modules',
]);

const CREDENTIAL_LITERAL =
  /\b(?:api[-_]?key|apikey|password|passwd|secret|token|sessionid)\b\s*[:=]\s*['"`]([^'"`]{12,})['"`]/i;

function walk(dir, predicate, output = []) {
  if (!fs.existsSync(dir)) {
    return output;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(target, predicate, output);
    } else if (predicate(target)) {
      output.push(target);
    }
  }
  return output;
}

function walkDist(dir, output = []) {
  if (!fs.existsSync(dir)) {
    return output;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') {
      continue;
    }
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDist(target, output);
    } else if (/\.(?:js|hbc|json)$/.test(target)) {
      output.push(target);
    }
  }
  return output;
}

export function staticChecks(root = DEFAULT_ROOT) {
  const violations = [];

  const allFiles = walk(root, () => true);
  for (const file of allFiles) {
    const name = path.basename(file);
    if (name === '.env.example') {
      continue;
    }
    if (FORBIDDEN_ARTIFACT.test(name)) {
      violations.push(
        `${path.relative(root, file)}: signing/credential artifact must not be committed`,
      );
    }
  }

  const codeRoots = ['app', 'src', 'modules', 'scripts']
    .map((directory) => path.join(root, directory))
    .filter((directory) => fs.existsSync(directory));
  const codeFiles = codeRoots.flatMap((directory) =>
    walk(directory, (file) => /\.(?:ts|tsx|js|jsx|mjs)$/.test(file)),
  );
  for (const file of codeFiles) {
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (relative.includes('__tests__')) {
      continue;
    }
    const content = fs.readFileSync(file, 'utf8');
    if (CREDENTIAL_LITERAL.test(content)) {
      violations.push(`${relative}: hard-coded credential literal`);
    }
  }

  for (const file of walkDist(path.join(root, 'dist'))) {
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (CREDENTIAL_LITERAL.test(fs.readFileSync(file, 'utf8'))) {
      violations.push(`${relative}: build output contains a credential literal`);
    }
  }

  const scope = spawnSync(
    process.execPath,
    [path.join(SCRIPT_DIR, 'check-scope.mjs'), '--root', root],
    {
      encoding: 'utf8',
    },
  );
  if (scope.status !== 0) {
    violations.push(
      ...scope.stderr
        .trim()
        .split('\n')
        .filter((line) => line.startsWith('  - ')),
    );
  }

  return violations;
}

function runCommand(command, args, root) {
  console.log(`\n$ ${command} ${args.join(' ')}`.trim());
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  return result.status === 0;
}

const isMain =
  process.argv[1] != null && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const rootIndex = process.argv.indexOf('--root');
  const root = rootIndex === -1 ? DEFAULT_ROOT : path.resolve(process.argv[rootIndex + 1]);
  const staticOnly = process.argv.includes('--static-only');

  console.log('release check: static scan');
  const violations = staticChecks(root);
  if (violations.length > 0) {
    console.error('release check failed:');
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }
  console.log('release check: static scan passed');

  if (staticOnly) {
    process.exit(0);
  }

  const steps = [
    ['npm', ['run', 'tokens:check']],
    ['npm', ['run', 'typecheck']],
    ['npm', ['run', 'lint']],
    ['npm', ['run', 'format:check']],
    ['npm', ['run', 'test']],
  ];
  for (const [command, args] of steps) {
    if (!runCommand(command, args, root)) {
      console.error(`release check failed at: ${command} ${args.join(' ')}`);
      process.exit(1);
    }
  }
  console.log('\nrelease check passed');
}
