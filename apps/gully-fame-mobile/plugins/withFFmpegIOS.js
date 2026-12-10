const { withPodfile } = require("@expo/config-plugins");

/**
 * iOS: use the locally built FFmpegKit in vendor/ffmpeg-kit-ios-https.
 *
 * ffmpeg-kit was retired and its prebuilt iOS pods were removed, so `pod install` can no longer
 * download `ffmpeg-kit-ios-https`. EAS builds ignore the committed ios/ folder (.easignore) and
 * generate a fresh Podfile, so the line that points CocoaPods at the local copy has to be added
 * here, or every EAS iOS build fails.
 *
 * The vendor folder is ignored by git but uploaded by EAS (.easignore does not list it), so the
 * xcframeworks must exist on the machine that starts the build. See root-files/REMINDER_APP_UPDATE.md
 * ("iOS FFmpeg") for how to build them.
 */
const LINE = "  pod 'ffmpeg-kit-ios-https', :path => '../vendor/ffmpeg-kit-ios-https'";
const ANCHOR = /^\s*config = use_native_modules!\(.*\)\s*$/m;

module.exports = function withFFmpegIOS(config) {
  return withPodfile(config, (cfg) => {
    let podfile = cfg.modResults.contents;
    if (!podfile.includes("ffmpeg-kit-ios-https")) {
      podfile = ANCHOR.test(podfile)
        ? podfile.replace(ANCHOR, (match) => `${match}\n\n  # Locally built FFmpegKit (the official pod was removed).\n${LINE}`)
        : podfile.replace(/use_react_native!\(/, `${LINE}\n\n  use_react_native!(`);
    }
    cfg.modResults.contents = podfile;
    return cfg;
  });
};
