import { joinedLabel } from "@/utils/joinedLabel";

// jest.mock calls are hoisted above the imports (env reads Expo config).
jest.mock("@/config/env", () => ({ API_ORIGIN: "https://api.test" }));

describe("joinedLabel", () => {
  it("never shows a count when nobody joined", () => {
    expect(joinedLabel(0)).toBe("Be the first to join");
    expect(joinedLabel(undefined)).toBe("Be the first to join");
    expect(joinedLabel(-3)).toBe("Be the first to join");
  });

  it("says when the only one counted is the viewer", () => {
    expect(joinedLabel(1, { joinedByMe: true })).toBe("Only you so far");
    expect(joinedLabel(5, { joinedByMe: true })).toBe("You + 4 joined");
  });

  it("formats other counts and ended competitions", () => {
    expect(joinedLabel(1)).toBe("1 joined");
    expect(joinedLabel(1500)).toBe("1.5K joined");
    expect(joinedLabel(0, { ended: true })).toBe("No one took part");
    expect(joinedLabel(12, { ended: true })).toBe("12 took part");
  });
});
