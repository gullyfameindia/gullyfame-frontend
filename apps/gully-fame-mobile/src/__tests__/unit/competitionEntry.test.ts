/** Joining a competition: Category is mandatory and must match the competition. */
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

const music = { category: "music" };

beforeEach(() => {
  mockStorage.clear();
  mockListByCategory.mockReset();
});

it("refuses to join until a category is chosen", async () => {
  for (const sel of [null, {}, { category: "" }, { category: "knitting" }]) {
    expect(await entry.validateCompetitionEntry("c1", sel as any)).toEqual({
      ok: false,
      message: "Choose a category to join.",
    });
  }
  expect(mockListByCategory).not.toHaveBeenCalled();
});

it("accepts a category by key or by name", () => {
  expect(entry.isCompleteSelection(music)).toBe(true);
  expect(entry.isCompleteSelection({ category: "Fashion & Beauty" })).toBe(true);
});

it("uses the competition's own category when the backend sends it", async () => {
  expect(await entry.validateCompetitionEntry("c1", music, { category: "Music" })).toEqual({ ok: true });
  expect(mockListByCategory).not.toHaveBeenCalled();

  const wrongCat = await entry.validateCompetitionEntry("c1", music, { category: "Dance" });
  expect(wrongCat).toEqual({ ok: false, message: "This competition is in Dance, not Music." });
});

it("checks the category with the server when the competition doesn't say", async () => {
  mockListByCategory.mockResolvedValue([{ _id: "c1" }, { _id: "c2" }]);
  expect(await entry.validateCompetitionEntry("c1", music)).toEqual({ ok: true });
  expect(mockListByCategory).toHaveBeenCalledWith("Music");

  expect(await entry.validateCompetitionEntry("c9", music)).toEqual({
    ok: false,
    message: "This competition isn't in Music. Choose the category it belongs to.",
  });
});

it("remembers the pick per competition so the reel is linked later", async () => {
  expect(await entry.getCompetitionEntry("c1")).toBeNull();
  await entry.saveCompetitionEntry("c1", music);
  expect(await entry.getCompetitionEntry("c1")).toEqual(music);
  expect(await entry.getCompetitionEntry("c2")).toBeNull();
  expect(entry.selectionLabel(music)).toBe("Music");
});

it("still reads picks saved before sub-categories were removed", async () => {
  mockStorage.set("competitionEntry:c1", JSON.stringify({ category: "music", subCategory: "rap-hip-hop" }));
  expect(await entry.getCompetitionEntry("c1")).toEqual(music);
});

describe("resolveCompetitionClassification (sheet shows only the competition's own category)", () => {
  it("keeps what the backend sends without searching", async () => {
    const known = { category: "Music" };
    expect(await entry.resolveCompetitionClassification("c1", known)).toEqual(known);
    expect(mockListByCategory).not.toHaveBeenCalled();
  });

  it("finds the one category whose search lists the competition", async () => {
    mockListByCategory.mockImplementation(async (name: string) => (name === "Music" ? [{ _id: "c1" }] : [{ _id: "x" }]));
    expect(await entry.resolveCompetitionClassification("c1")).toEqual({ category: "Music" });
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
