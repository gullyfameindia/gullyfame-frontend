/**
 * remoteConfig: what the admin panel's Settings can do to the app (maintenance, forced update,
 * pausing features). Bad or missing server values must never lock users out.
 */
import {
  DEFAULT_REMOTE_CONFIG,
  compareVersions,
  enterMaintenance,
  getRemoteConfig,
  parseRemoteConfig,
  remoteFeatureOn,
  setRemoteConfig,
  subscribeRemoteConfig,
  updateStatus,
} from "../../config/remoteConfig";

afterEach(() => setRemoteConfig(DEFAULT_REMOTE_CONFIG));

describe("parseRemoteConfig", () => {
  it("keeps defaults for a missing or broken answer", () => {
    expect(parseRemoteConfig(null)).toEqual(DEFAULT_REMOTE_CONFIG);
    expect(parseRemoteConfig("oops")).toEqual(DEFAULT_REMOTE_CONFIG);
  });

  it("only turns maintenance on for a real true", () => {
    expect(parseRemoteConfig({ maintenanceMode: "true" }).maintenanceMode).toBe(false);
    expect(parseRemoteConfig({ maintenanceMode: true }).maintenanceMode).toBe(true);
  });

  it("drops bad versions and non-https store links", () => {
    const cfg = parseRemoteConfig({
      minAppVersion: "v2",
      latestAppVersion: "1.4.0",
      androidStoreUrl: "http://play.google.com/x",
      iosStoreUrl: "https://apps.apple.com/app/id1",
    });
    expect(cfg.minAppVersion).toBe("");
    expect(cfg.latestAppVersion).toBe("1.4.0");
    expect(cfg.androidStoreUrl).toBe("");
    expect(cfg.iosStoreUrl).toBe("https://apps.apple.com/app/id1");
  });

  it("reads only boolean feature switches", () => {
    const cfg = parseRemoteConfig({ tippingEnabled: false, withdrawalsEnabled: "no", referralsEnabled: true });
    expect(cfg.features).toEqual({ tippingEnabled: false, referralsEnabled: true });
  });

  it("caps long messages", () => {
    expect(parseRemoteConfig({ maintenanceMessage: "x".repeat(500) }).maintenanceMessage).toHaveLength(300);
  });
});

describe("versions", () => {
  it("compares numerically, with missing parts as 0", () => {
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
    expect(compareVersions("1.0.0", "1.0.1")).toBe(-1);
  });

  it("forces an update below the minimum, suggests one below the latest", () => {
    const cfg = { ...DEFAULT_REMOTE_CONFIG, minAppVersion: "1.2.0", latestAppVersion: "1.5.0" };
    expect(updateStatus("1.1.9", cfg)).toBe("force");
    expect(updateStatus("1.3.0", cfg)).toBe("optional");
    expect(updateStatus("1.5.0", cfg)).toBe("none");
  });

  it("never blocks when the app version is unknown or nothing is set", () => {
    expect(updateStatus("", { ...DEFAULT_REMOTE_CONFIG, minAppVersion: "9.0.0" })).toBe("none");
    expect(updateStatus("1.0.0", DEFAULT_REMOTE_CONFIG)).toBe("none");
  });
});

describe("store", () => {
  it("features are on unless the admin turned them off", () => {
    expect(remoteFeatureOn("tippingEnabled")).toBe(true);
    setRemoteConfig(parseRemoteConfig({ tippingEnabled: false }));
    expect(remoteFeatureOn("tippingEnabled")).toBe(false);
    expect(remoteFeatureOn("withdrawalsEnabled")).toBe(true);
  });

  it("a 503 maintenance answer switches maintenance on and notifies listeners", () => {
    const seen: boolean[] = [];
    const stop = subscribeRemoteConfig((c) => seen.push(c.maintenanceMode));
    enterMaintenance("Back at 6 pm");
    stop();
    expect(getRemoteConfig().maintenanceMode).toBe(true);
    expect(getRemoteConfig().maintenanceMessage).toBe("Back at 6 pm");
    expect(seen).toEqual([true]);
  });
});
