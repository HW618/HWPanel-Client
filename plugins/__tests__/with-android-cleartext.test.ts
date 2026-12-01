// eslint-disable-next-line @typescript-eslint/no-require-imports -- the plugin is CommonJS.
const { enableCleartext } = require('../with-android-cleartext');

function manifestWith(applicationAttributes: Record<string, string> = {}) {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      application: [{ $: applicationAttributes }],
    },
  };
}

describe('with-android-cleartext manifest patch', () => {
  it('opts the release application into cleartext HTTP', () => {
    const output = enableCleartext(manifestWith());

    expect(output.manifest.application![0].$['android:usesCleartextTraffic']).toBe('true');
    expect(output.manifest.$['xmlns:android']).toBe('http://schemas.android.com/apk/res/android');
  });

  it('overrides an explicit opt-out and keeps other attributes', () => {
    const output = enableCleartext(
      manifestWith({
        'android:name': '.MainApplication',
        'android:usesCleartextTraffic': 'false',
      }),
    );

    expect(output.manifest.application![0].$).toEqual({
      'android:name': '.MainApplication',
      'android:usesCleartextTraffic': 'true',
    });
  });

  it('is idempotent', () => {
    const once = enableCleartext(manifestWith());
    expect(enableCleartext(once)).toEqual(once);
  });

  it('refuses a manifest without an application element', () => {
    expect(() => enableCleartext({ manifest: {} })).toThrow(/no <application> element/);
  });
});
