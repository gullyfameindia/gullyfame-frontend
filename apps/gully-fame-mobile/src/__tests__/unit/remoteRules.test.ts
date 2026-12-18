import { DEFAULT_RULES, accountAgeText, parseRemoteConfig, setRemoteConfig, DEFAULT_REMOTE_CONFIG } from "@/config/remoteConfig";
import { coinsForRupees, rechargeLimits } from "@/api/services/walletService";

jest.mock("@/api/services/razorpayCheckout", () => ({ __esModule: true, default: { open: jest.fn() } }));
jest.mock("@/api/client", () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  toResult: jest.fn(),
  ApiError: class ApiError extends Error {},
}));

describe("server rules in app config", () => {
  afterEach(() => setRemoteConfig(DEFAULT_REMOTE_CONFIG));

  it("defaults to ₹1 = 10 coins and the server's limits until the server answers", () => {
    expect(DEFAULT_RULES).toEqual({
      coinsPerRupee: 10,
      walletMinRecharge: 1,
      walletMaxRecharge: 100000,
      withdrawMinCoins: 1000,
      minAccountAgeHours: 72,
      minUserAge: 18,
    });
    expect(coinsForRupees(50)).toBe(500);
    expect(rechargeLimits()).toEqual({ min: 1, max: 100000 });
  });

  it("uses the admin's values", () => {
    setRemoteConfig(
      parseRemoteConfig({ coinsPerRupee: 20, walletMinRecharge: 10, walletMaxRecharge: 5000, withdrawMinCoins: 2000, minAccountAgeHours: 24 })
    );
    expect(coinsForRupees(50)).toBe(1000);
    expect(rechargeLimits()).toEqual({ min: 10, max: 5000 });
  });

  it("ignores bad values", () => {
    const { rules } = parseRemoteConfig({ coinsPerRupee: 0, walletMinRecharge: 900, walletMaxRecharge: 100, withdrawMinCoins: "5", minAccountAgeHours: -1 });
    expect(rules).toEqual(DEFAULT_RULES);
  });

  it("words the account age", () => {
    expect(accountAgeText(72)).toBe("3 days");
    expect(accountAgeText(24)).toBe("1 day");
    expect(accountAgeText(12)).toBe("12 hours");
    expect(accountAgeText(1)).toBe("1 hour");
  });
});
