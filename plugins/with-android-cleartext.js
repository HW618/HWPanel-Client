'use strict';

/**
 * Allows cleartext HTTP in release builds.
 *
 * The app talks to user-provided 1Panel addresses, and panels are commonly
 * served over plain `http://`. Android blocks cleartext for targetSdk 28+
 * unless the application opts in; Expo's generated debug manifest opts in for
 * `expo run:android`, but the release manifest does not, so a release APK
 * fails with "CLEARTEXT communication ... not permitted by network security
 * policy". This plugin makes the release build behave like the debug build.
 *
 * Cleartext here is a transport choice, not a certificate relaxation: TLS and
 * the per-server self-signed trust policy are unaffected.
 *
 * The plugin is idempotent: running `expo prebuild` twice is safe.
 */

const { createRunOncePlugin, withAndroidManifest } = require('@expo/config-plugins');

const ANDROID_NAMESPACE = 'http://schemas.android.com/apk/res/android';

function enableCleartext(androidManifest) {
  const application = androidManifest.manifest.application?.[0];
  if (!application) {
    throw new Error(
      'with-android-cleartext: generated AndroidManifest has no <application> element. ' +
        'Update the plugin before running expo prebuild.',
    );
  }

  application.$ = {
    ...(application.$ || {}),
    'android:usesCleartextTraffic': 'true',
  };
  if (!androidManifest.manifest.$?.['xmlns:android']) {
    androidManifest.manifest.$ = {
      ...(androidManifest.manifest.$ || {}),
      'xmlns:android': ANDROID_NAMESPACE,
    };
  }
  return androidManifest;
}

function withAndroidCleartext(config) {
  return withAndroidManifest(config, (mod) => {
    mod.modResults = enableCleartext(mod.modResults);
    return mod;
  });
}

module.exports = createRunOncePlugin(withAndroidCleartext, 'with-android-cleartext', '1.0.0');
module.exports.enableCleartext = enableCleartext;
