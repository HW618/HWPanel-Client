/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // `yaml` v2 ships ESM only, so Jest must transform it like the RN packages.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|yaml))',
    '/node_modules/react-native-reanimated/plugin/',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^expo-sqlite/kv-store$': '<rootDir>/jest/kvStoreMock.js',
  },
  setupFilesAfterEnv: ['<rootDir>/jest/setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/ios/', '/android/', '/.expo/'],
  testMatch: ['**/*.test.{ts,tsx,js,jsx}'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts'],
};
