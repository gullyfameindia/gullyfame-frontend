import { convertToFormattedPrize, formatCoins } from "@/utils/convertToFormattedPrize";

describe("prizes are shown in coins", () => {
  it("writes the full amount with Indian commas", () => {
    expect(formatCoins(5000)).toBe("5,000 coins");
    expect(formatCoins(150000)).toBe("1,50,000 coins");
    expect(formatCoins(1)).toBe("1 coin");
    expect(formatCoins(undefined)).toBe("0 coins");
  });

  it("shortens large amounts on badges", () => {
    expect(convertToFormattedPrize(5000)).toBe("5,000 coins");
    expect(convertToFormattedPrize(150000)).toBe("1.5L coins");
    expect(convertToFormattedPrize(20000000)).toBe("2Cr coins");
  });

  it("never shows a rupee sign", () => {
    for (const n of [0, 1, 999, 100000, 10000000]) {
      expect(`${formatCoins(n)}${convertToFormattedPrize(n)}`).not.toContain("₹");
    }
  });
});
