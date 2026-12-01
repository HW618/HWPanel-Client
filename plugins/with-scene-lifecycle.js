'use strict';

/**
 * Adds UIKit scene lifecycle adoption to the generated iOS project.
 *
 * Xcode 27 / iOS 27 SDKs require apps to adopt the scene lifecycle; without it
 * the app traps on launch inside
 * `_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`.
 * React Native 0.81 (Expo SDK 54) still starts React from the app delegate, so
 * this plugin opts into scenes and starts React from the scene delegate instead.
 *
 * The plugin is idempotent: running `expo prebuild` twice is safe.
 */

const { createRunOncePlugin, withAppDelegate, withInfoPlist } = require('@expo/config-plugins');

const SCENE_MANIFEST = {
  UIApplicationSupportsMultipleScenes: false,
  UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [
      {
        UISceneConfigurationName: 'Default',
        UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).AppDelegate',
      },
    ],
  },
};

const SHARED_FACTORY = `  /// UIKit creates a separate instance of this class for the scene delegate,
  /// so the React Native factory has to be shared through static storage.
  private static var sharedReactNativeDelegate: ExpoReactNativeFactoryDelegate?
  private static var sharedReactNativeFactory: RCTReactNativeFactory?

  @discardableResult
  private static func reactNativeFactory() -> RCTReactNativeFactory {
    if let factory = sharedReactNativeFactory {
      return factory
    }
    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    sharedReactNativeDelegate = delegate
    sharedReactNativeFactory = factory
    return factory
  }
`;

const SCENE_METHODS = `  // MARK: - UIScene lifecycle (required by iOS 26+ / Xcode 27 SDKs)

  public func application(
    _ application: UIApplication,
    configurationForConnecting connectingSceneSession: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let configuration = UISceneConfiguration(
      name: "Default",
      sessionRole: connectingSceneSession.role)
    configuration.delegateClass = AppDelegate.self
    return configuration
  }

  public func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else {
      return
    }
    let window = UIWindow(windowScene: windowScene)
    self.window = window

    var launchOptions: [UIApplication.LaunchOptionsKey: Any] = [:]
    if let url = connectionOptions.urlContexts.first?.url {
      launchOptions[.url] = url
    }
    Self.reactNativeFactory().startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
  }

  public func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let url = URLContexts.first?.url else {
      return
    }
    RCTLinkingManager.application(UIApplication.shared, open: url, options: [:])
  }

`;

const FACTORY_START = `    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory
    bindReactNativeFactory(factory)
`;

const WINDOW_START = `#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif

`;

function patchAppDelegate(contents) {
  if (contents.includes('UIWindowSceneDelegate')) {
    return contents;
  }

  const anchors = {
    classDeclaration: 'public class AppDelegate: ExpoAppDelegate {',
    windowProperty: '  var window: UIWindow?',
    factoryProperties:
      '  var reactNativeDelegate: ExpoReactNativeFactoryDelegate?\n  var reactNativeFactory: RCTReactNativeFactory?\n\n',
    factoryStart: FACTORY_START,
    windowStart: WINDOW_START,
    linkingComment: '  // Linking API\n',
  };

  const missing = Object.entries(anchors)
    .filter(([, anchor]) => !contents.includes(anchor))
    .map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(
      `with-scene-lifecycle: iOS AppDelegate template changed (missing: ${missing.join(
        ', ',
      )}). Update the plugin before running expo prebuild.`,
    );
  }

  let output = contents;
  output = output.replace(
    anchors.classDeclaration,
    'public class AppDelegate: ExpoAppDelegate, UIWindowSceneDelegate {',
  );
  output = output.replace(anchors.factoryProperties, '');
  output = output.replace(
    anchors.windowProperty,
    '  public var window: UIWindow?\n\n' + SHARED_FACTORY,
  );
  output = output.replace(
    anchors.factoryStart,
    '    bindReactNativeFactory(Self.reactNativeFactory())\n',
  );
  output = output.replace(anchors.windowStart, '');
  output = output.replace(anchors.linkingComment, SCENE_METHODS + anchors.linkingComment);
  return output;
}

function withSceneLifecycle(config) {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.UIApplicationSceneManifest = SCENE_MANIFEST;
    return mod;
  });

  config = withAppDelegate(config, (mod) => {
    if (mod.modResults.language !== 'swift') {
      throw new Error('with-scene-lifecycle: only Swift AppDelegate projects are supported.');
    }
    mod.modResults.contents = patchAppDelegate(mod.modResults.contents);
    return mod;
  });

  return config;
}

module.exports = createRunOncePlugin(withSceneLifecycle, 'with-scene-lifecycle', '1.0.0');
module.exports.patchAppDelegate = patchAppDelegate;
