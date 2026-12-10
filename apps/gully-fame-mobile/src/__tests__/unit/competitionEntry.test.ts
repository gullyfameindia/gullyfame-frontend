/** Joining a competition: Category + Sub-category are mandatory and must match the competition. */
const mockStorage = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockStorage.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => void mockStorage.set(k, v)),
  },
}));
const mockListByCategory = jest.fn();
jest.mock("../../api/services/competitionService", () => ({
  listCompetitionsByCategory: (...args: unknown[]) => mockListByCategory(...args),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const entry = require("../../utils/competitionEntry") as typeof import("../../utils/competitionEntry");

const rap = { category: "music", subCategory: "rap-hip-hop" };

beforeEach(() => {
  mockStorage.clear();
  mockListByCategory.mockReset();
});

it("refuses to join until both category and sub-category are chosen", async () => {
  for (const sel of [null, {}, { category: "music" }, { subCategory: "rap-hip-hop" }]) {
    expect(await entry.validateCompetitionEntry("c1", sel as any)).toEqual({
      ok: false,
      message: "Choose a category and a sub-category to join.",
    });
  }
  expect(mockListByCategory).not.toHaveBeenCalled();
});

it("rejects a sub-category from another category or one without competitions", () => {
  expect(entry.isCompleteSelection({ category: "dance", subCategory: "rap-hip-hop" })).toBe(false);
  expect(entry.isCompleteSelection({ category: "comedy", subCategory: "pranks" })).toBe(false);
  expect(entry.isCompleteSelection(rap)).toBe(true);
});

it("uses the competition's own category and sub-category when the backend sends them", async () => {
  const ok = await entry.validateCompetitionEntry("c1", rap, { category: "Music", subCategory: "rap-hip-hop" });
  expect(ok).toEqual({ ok: true });
  expect(mockListByCategory).not.toHaveBeenCalled();

  const wrongCat = await entry.validateCompetitionEntry("c1", rap, { category: "Dance" });
  expect(wrongCat).toEqual({ ok: false, message: "This competition is in Dance, not Music." });

  const wrongSub = await entry.validateCompetitionEntry("c1", rap, { category: "Music", subCategory: "beatboxing" });
  expect(wrongSub).toEqual({
    ok: false,
    message: "This competition is for Beatboxing. Choose that sub-category to join.",
  });
});

it("checks the category with the server when the competition doesn't say, and accepts any sub-category", async () => {
  mockListByCategory.mockResolvedValue([{ _id: "c1" }, { _id: "c2" }]);
  expect(await entry.validateCompetitionEntry("c1", rap)).toEqual({ ok: true });
  expect(mockListByCategory).toHaveBeenCalledWith("Music");

  expect(await entry.validateCompetitionEntry("c9", rap)).toEqual({
    ok: false,
    message: "This competition isn't in Music. Choose the category it belongs to.",
  });
});

it("remembers the pick per competition so the reel is linked later", async () => {
  expect(await entry.getCompetitionEntry("c1")).toBeNull();
  await entry.saveCompetitionEntry("c1", rap);
  expect(await entry.getCompetitionEntry("c1")).toEqual(rap);
  expect(await entry.getCompetitionEntry("c2")).toBeNull();
  expect(entry.selectionLabel(rap)).toBe("Music · Rap & Hip-Hop");
});

describe("resolveCompetitionClassification (sheet shows only the competition's own category)", () => {
  it("keeps what the backend sends without searching", async () => {
    const known = { category: "Music", subCategory: "rap-hip-hop" };
    expect(await entry.resolveCompetitionClassification("c1", known)).toEqual(known);
    expect(mockListByCategory).not.toHaveBeenCalled();
  });

  it("finds the one category whose search lists the competition", async () => {
    mockListByCategory.mockImplementation(async (name: string) => (name === "Music" ? [{ _id: "c1" }] : [{ _id: "x" }]));
    expect(await entry.resolveCompetitionClassification("c1")).toEqual({ category: "Music", subCategory: undefined });
    expect(mockListByCategory).toHaveBeenCalledTimes(5);
  });

  it("leaves the category unknown when no category, or every category, lists it", async () => {
    mockListByCategory.mockResolvedValue([{ _id: "x" }]);
    expect(await entry.resolveCompetitionClassification("c1")).toEqual({});
    // A server that ignores the category filter returns the same list for every category.
    mockListByCategory.mockResolvedValue([{ _id: "c1" }]);
    expect(await entry.resolveCompetitionClassification("c1")).toEqual({});
  });
});
