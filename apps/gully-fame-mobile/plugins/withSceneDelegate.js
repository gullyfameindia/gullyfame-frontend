const fs = require("fs");
const path = require("path");
const {
  withAppDelegate,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
  IOSConfig,
} = require("@expo/config-plugins");

/**
 * iOS: adopt the UIScene life cycle.
 *
 * Apps built with the iOS 27 SDK (Xcode 27) stop at launch with "UIScene life cycle is required for
 * apps built with this SDK" unless they use a scene delegate. Expo 57 ships `ExpoAppSceneDelegate`,
 * but the SDK 57 prebuild template still creates the window in AppDelegate. This plugin applies the
 * same setup as Expo's SDK 58 template, so it survives `expo prebuild --clean` and EAS builds:
 *   - AppDelegate conforms to ExpoReactNativeFactoryProvider and no longer creates the window.
 *   - SceneDelegate.swift (subclass of ExpoAppSceneDelegate) creates the window and starts React Native.
 *   - Info.plist gets UIApplicationSceneManifest pointing at SceneDelegate.
 * Remove this plugin after upgrading to Expo SDK 58 (its template already does all of this).
 */

const SCENE_DELEGATE_SWIFT = `internal import Expo

@objc(SceneDelegate)
class SceneDelegate: ExpoAppSceneDelegate {
  // Extension point for config plugins.
}
`;

// The window + startReactNative block from the SDK 57 template.
const WINDOW_BLOCK =
  /#if os\(iOS\) \|\| os\(tvOS\)\s*\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\s*\n\s*factory\.startReactNative\([\s\S]*?\)\s*\n#endif\s*\n/;

function withSceneAppDelegate(config) {
  return withAppDelegate(config, (cfg) => {
    if (cfg.modResults.language !== "swift") {
      throw new Error("withSceneDelegate: expected a Swift AppDelegate");
    }
    let src = cfg.modResults.contents;
    if (!src.includes("ExpoReactNativeFactoryProvider")) {
      src = src.replace(
        /class AppDelegate: ExpoAppDelegate\s*\{/,
        "class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {"
      );
    }
    if (WINDOW_BLOCK.test(src)) {
      src = src.replace(
        WINDOW_BLOCK,
        "    // The window is created and React Native is started by SceneDelegate under the\n" +
          "    // scene-based life cycle (required by the iOS 27 SDK).\n"
      );
    }
    if (!src.includes("ExpoReactNativeFactoryProvider") || src.includes("UIWindow(frame: UIScreen.main.bounds)")) {
      throw new Error("withSceneDelegate: AppDelegate.swift did not match the expected template; update the plugin.");
    }
    cfg.modResults.contents = src;
    return cfg;
  });
}

function withSceneDelegateFile(config) {
  config = withDangerousMod(config, [
    "ios",
    async (cfg) => {
      const projectName = IOSConfig.XcodeUtils.getProjectName(cfg.modRequest.projectRoot);
      const file = path.join(cfg.modRequest.platformProjectRoot, projectName, "SceneDelegate.swift");
      fs.writeFileSync(file, SCENE_DELEGATE_SWIFT);
      return cfg;
    },
  ]);
  return withXcodeProject(config, (cfg) => {
    const projectName = IOSConfig.XcodeUtils.getProjectName(cfg.modRequest.projectRoot);
    const filepath = `${projectName}/SceneDelegate.swift`;
    if (!cfg.modResults.hasFile(filepath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath,
        groupName: projectName,
        project: cfg.modResults,
      });
    }
    return cfg;
  });
}

function withSceneManifest(config) {
  return withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: "Default Configuration",
            UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
          },
        ],
      },
    };
    return cfg;
  });
}

module.exports = function withSceneDelegate(config) {
  return withSceneManifest(withSceneDelegateFile(withSceneAppDelegate(config)));
};
