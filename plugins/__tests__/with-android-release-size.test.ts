// eslint-disable-next-line @typescript-eslint/no-require-imports -- the plugin is CommonJS.
const { applyAppBuildGradle, applyGradleProperties } = require('../with-android-release-size');

type GradleEntry =
  | { type: 'property'; key: string; value: string }
  | { type: 'comment'; value: string }
  | { type: 'empty' };

function propertyOf(entries: GradleEntry[], key: string): string | undefined {
  const found = entries.find(
    (entry): entry is Extract<GradleEntry, { type: 'property' }> =>
      entry.type === 'property' && entry.key === key,
  );
  return found?.value;
}

describe('with-android-release-size gradle properties', () => {
  it('sets minify, bundle compression and legacy packaging on release', () => {
    const output = applyGradleProperties([]);
    expect(propertyOf(output, 'android.enableMinifyInReleaseBuilds')).toBe('true');
    expect(propertyOf(output, 'android.enableBundleCompression')).toBe('true');
    expect(propertyOf(output, 'expo.useLegacyPackaging')).toBe('true');
  });

  it('turns gif/webp support off and keeps shrinkResources off', () => {
    const output = applyGradleProperties([
      { type: 'property', key: 'expo.gif.enabled', value: 'true' },
      { type: 'property', key: 'expo.webp.enabled', value: 'true' },
    ]);
    expect(propertyOf(output, 'expo.gif.enabled')).toBe('false');
    expect(propertyOf(output, 'expo.webp.enabled')).toBe('false');
    expect(propertyOf(output, 'android.enableShrinkResourcesInReleaseBuilds')).toBe('false');
  });

  it('preserves unrelated entries and is idempotent', () => {
    const input: GradleEntry[] = [
      { type: 'comment', value: 'keep me' },
      { type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx2048m' },
    ];
    const once = applyGradleProperties(input);
    expect(once[0]).toEqual({ type: 'comment', value: 'keep me' });
    expect(propertyOf(once, 'org.gradle.jvmargs')).toBe('-Xmx2048m');
    expect(applyGradleProperties(once)).toEqual(once);
  });
});

const GENERATED_TAIL = [
  '    }',
  '}',
  '',
  '// Apply static values from `gradle.properties` to the `android.packagingOptions`',
  '',
].join('\n');

describe('with-android-release-size app build.gradle', () => {
  it('adds ABI splits and bundle abi splitting inside the android block', () => {
    const output = applyAppBuildGradle(GENERATED_TAIL);
    expect(output).toContain("include 'arm64-v8a', 'armeabi-v7a', 'x86_64'");
    expect(output).toContain('universalApk true');
    expect(output).toContain('enableSplit true');
    // The inserted block sits before the android block closing brace.
    expect(output.indexOf('splits {')).toBeLessThan(
      output.indexOf('\n}\n\n// Apply static values'),
    );
  });

  it('is idempotent', () => {
    const once = applyAppBuildGradle(GENERATED_TAIL);
    expect(applyAppBuildGradle(once)).toEqual(once);
  });

  it('refuses a build.gradle without the recognised android block end', () => {
    expect(() => applyAppBuildGradle('android {}\n')).toThrow(/no recognised android block end/);
  });
});
