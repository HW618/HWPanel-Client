'use strict';

/**
 * Release size settings for the generated Android project.
 *
 * The android/ tree is prebuild output and gitignored, so Gradle edits made
 * there directly would vanish on the next prebuild. This plugin carries the
 * measured release-size configuration instead:
 *
 * - R8 minify on release (dex 7.6MB -> 3.2MB compressed).
 * - Hermes bundle compression inside the APK (4.0MB -> 1.9MB).
 * - gif/webp image support off (no gif/webp assets or remote image paths in
 *   the app; launcher .webp resources do not go through fresco).
 * - Legacy packaging on: .so files are compressed in the APK and extracted
 *   at install time. Runtime loads the extracted libraries the same way;
 *   only install does extra work. Without it the arm64 APK measured
 *   26.5MB, just over the 1/5-of-baseline target (26.1MB); with it, 13.9MB.
 * - ABI splits (arm64-v8a, armeabi-v7a, x86_64, plus universal) so each
 *   delivered APK carries one architecture's native libraries.
 *
 * shrinkResources stays off: enabling it together with ABI splits makes
 * AGP reject bundleRelease (issuetracker 402800800), and its measured
 * saving was only ~265KB on the arm64 APK.
 *
 * The plugin is idempotent: running `expo prebuild` twice is safe.
 */

const {
  createRunOncePlugin,
  withAppBuildGradle,
  withGradleProperties,
} = require('@expo/config-plugins');

const RELEASE_SIZE_PROPERTIES = {
  'android.enableBundleCompression': 'true',
  'android.enableMinifyInReleaseBuilds': 'true',
  // Deliberately off with ABI splits; see header comment.
  'android.enableShrinkResourcesInReleaseBuilds': 'false',
  'expo.gif.enabled': 'false',
  'expo.useLegacyPackaging': 'true',
  'expo.webp.enabled': 'false',
};

function applyGradleProperties(properties) {
  const result = properties.map((entry) =>
    entry.type === 'property' && entry.key in RELEASE_SIZE_PROPERTIES
      ? { ...entry, value: RELEASE_SIZE_PROPERTIES[entry.key] }
      : entry,
  );
  for (const [key, value] of Object.entries(RELEASE_SIZE_PROPERTIES)) {
    if (!result.some((entry) => entry.type === 'property' && entry.key === key)) {
      result.push({ type: 'property', key, value });
    }
  }
  return result;
}

const SPLITS_BLOCK = `    splits {
        abi {
            enable true
            reset()
            include 'arm64-v8a', 'armeabi-v7a', 'x86_64'
            universalApk true
        }
    }
    bundle {
        abi {
            enableSplit true
        }
    }
`;

const ANDROID_BLOCK_END = '\n}\n\n// Apply static values from `gradle.properties`';

function applyAppBuildGradle(contents) {
  if (contents.includes("include 'arm64-v8a', 'armeabi-v7a', 'x86_64'")) {
    return contents;
  }
  if (!contents.includes(ANDROID_BLOCK_END)) {
    throw new Error(
      'with-android-release-size: generated app/build.gradle has no recognised android block end. ' +
        'Update the plugin before running expo prebuild.',
    );
  }
  return contents.replace(
    ANDROID_BLOCK_END,
    `\n${SPLITS_BLOCK}}\n\n// Apply static values from \`gradle.properties\``,
  );
}

function withAndroidReleaseSize(config) {
  config = withGradleProperties(config, (mod) => {
    mod.modResults = applyGradleProperties(mod.modResults);
    return mod;
  });
  return withAppBuildGradle(config, (mod) => {
    mod.modResults = {
      ...mod.modResults,
      contents: applyAppBuildGradle(mod.modResults.contents),
    };
    return mod;
  });
}

module.exports = createRunOncePlugin(withAndroidReleaseSize, 'with-android-release-size', '1.0.0');
module.exports.applyAppBuildGradle = applyAppBuildGradle;
module.exports.applyGradleProperties = applyGradleProperties;
