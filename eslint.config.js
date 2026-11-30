// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const noBareCjk = require('./tooling/eslint-rules/no-bare-cjk');
const noHexColor = require('./tooling/eslint-rules/no-hex-color');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/**', 'coverage/**', 'ios/**', 'android/**', '.expo/**', 'tooling/**'],
  },
  {
    files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}', 'modules/**/*.{ts,tsx}'],
    plugins: {
      hwp: {
        rules: {
          'no-bare-cjk': noBareCjk,
          'no-hex-color': noHexColor,
        },
      },
    },
    rules: {
      'hwp/no-bare-cjk': 'error',
      'hwp/no-hex-color': 'error',
    },
  },
  {
    // The generated token module is the one place hex literals are expected.
    files: ['src/core/theme/tokens.generated.ts'],
    rules: {
      'hwp/no-hex-color': 'off',
    },
  },
]);
