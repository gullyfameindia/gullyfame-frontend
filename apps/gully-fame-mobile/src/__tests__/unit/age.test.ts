import { ageOn, dobProblem, latestDobFor, parseDob } from "@/utils/age";
import { parseRemoteConfig } from "@/config/remoteConfig";

const today = new Date(2026, 11, 18); // 18 Dec 2026

describe("date of birth checks (B2)", () => {
  it("counts birthdays exactly", () => {
    expect(ageOn(parseDob("18/12/2008")!, today)).toBe(18);
    expect(ageOn(parseDob("19/12/2008")!, today)).toBe(17);
  });

  it("refuses bad, future and under-age dates", () => {
    expect(parseDob("31/02/2000")).toBeNull();
    expect(dobProblem("", 18, today)).toMatch(/DD\/MM\/YYYY/);
    expect(dobProblem("01/01/2099", 18, today)).toMatch(/real date/);
    expect(dobProblem("01/01/2015", 18, today)).toBe("You must be 18 or older to use Gully Fame.");
    expect(dobProblem("19/12/2008", 18, today)).not.toBeNull();
    expect(dobProblem("18/12/2008", 18, today)).toBeNull();
  });

  it("latest pickable date is exactly minAge years ago (leap day safe)", () => {
    const d = latestDobFor(18, today);
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2008, 11, 18]);
    const leap = latestDobFor(18, new Date(2028, 1, 29));
    expect([leap.getFullYear(), leap.getMonth(), leap.getDate()]).toEqual([2010, 1, 28]);
  });

  it("minimum age from the server is never below 18", () => {
    expect(parseRemoteConfig({}).rules.minUserAge).toBe(18);
    expect(parseRemoteConfig({ minUserAge: 21 }).rules.minUserAge).toBe(21);
    expect(parseRemoteConfig({ minUserAge: 13 }).rules.minUserAge).toBe(18);
  });
});
