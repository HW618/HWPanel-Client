// i18n-allow-cjk-file -- no user-facing copy, only a fixture of the native template.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- the plugin is CommonJS.
const { patchAppDelegate } = require('../with-scene-lifecycle');

const TEMPLATE = `import Expo
import React
import ReactAppDependencyProvider

@UIApplicationMain
public class AppDelegate: ExpoAppDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ExpoReactNativeFactoryDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory
    bindReactNativeFactory(factory)

#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  // Linking API
  public override func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    return super.application(app, open: url, options: options) || RCTLinkingManager.application(app, open: url, options: options)
  }
}
`;

describe('with-scene-lifecycle AppDelegate patch', () => {
  it('adopts the scene lifecycle and starts React from the scene delegate', () => {
    const output = patchAppDelegate(TEMPLATE);

    expect(output).toContain('public class AppDelegate: ExpoAppDelegate, UIWindowSceneDelegate {');
    expect(output).toContain('public var window: UIWindow?');
    expect(output).toContain('configurationForConnecting connectingSceneSession: UISceneSession');
    expect(output).toContain('willConnectTo session: UISceneSession');
    expect(output).toContain('UIWindow(windowScene: windowScene)');
    expect(output).toContain('openURLContexts URLContexts');
  });

  it('moves React startup out of didFinishLaunching', () => {
    const output = patchAppDelegate(TEMPLATE);

    expect(output).toContain('bindReactNativeFactory(Self.reactNativeFactory())');
    expect(output).not.toContain('UIWindow(frame: UIScreen.main.bounds)');
    expect(output).not.toContain('window = UIWindow(frame:');
    expect(output).not.toContain('var reactNativeFactory: RCTReactNativeFactory?');
  });

  it('is idempotent', () => {
    const once = patchAppDelegate(TEMPLATE);
    expect(patchAppDelegate(once)).toBe(once);
  });

  it('refuses an unknown template instead of producing a broken project', () => {
    expect(() => patchAppDelegate('import Expo\n')).toThrow(/AppDelegate template changed/);
  });
});
