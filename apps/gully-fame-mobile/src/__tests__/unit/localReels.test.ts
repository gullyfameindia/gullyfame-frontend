/** "Just posted" reels are kept per account: one account's post never shows on another's profile. */
jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

/* eslint-disable @typescript-eslint/no-require-imports */
const AsyncStorage = require("@react-native-async-storage/async-storage") as typeof import("@react-native-async-storage/async-storage").default;
const { clearAllLocalReels, localReelsKey, readLocalReels, removeLocalReel, saveLocalReel } =
  require("@/utils/localReels") as typeof import("@/utils/localReels");
/* eslint-enable @typescript-eslint/no-require-imports */

const A = "6b241851f7f49e3c837e9391";
const B = "6b23b17b7d6beec85ef2d6b4";

beforeEach(async () => {
  await AsyncStorage.clear();
});

it("a reel posted by account A shows only on A, never on B", async () => {
  await saveLocalReel({ _id: "r1", author: A, video_url: "v1" }, A);
  expect((await readLocalReels(A)).map((r) => r._id)).toEqual(["r1"]);
  expect(await readLocalReels(B)).toEqual([]);
});

it("refuses to save a reel under an account that is not its author", async () => {
  await saveLocalReel({ _id: "r1", author: { _id: A } }, B);
  expect(await readLocalReels(B)).toEqual([]);
  expect(await readLocalReels(A)).toEqual([]);
});

it("a reel with no author is saved under the posting account and tagged with it", async () => {
  await saveLocalReel({ id: "reel-1", video_url: "v" }, A);
  const [entry] = await readLocalReels(A);
  expect(entry.ownerId).toBe(A);
  expect(await readLocalReels(B)).toEqual([]);
});

it("drops a wrong entry even if one got into an account's list", async () => {
  await AsyncStorage.setItem(localReelsKey(B), JSON.stringify([{ _id: "x", author: A }, { _id: "y", author: B }]));
  expect((await readLocalReels(B)).map((r) => r._id)).toEqual(["y"]);
});

it("deletes the old phone-wide list (the cause of the wrong-profile bug)", async () => {
  await AsyncStorage.setItem("@gullyfame_local_published_reels", JSON.stringify([{ _id: "old", author: A }]));
  expect(await readLocalReels(B)).toEqual([]);
  await new Promise((r) => setTimeout(r, 0));
  expect(await AsyncStorage.getItem("@gullyfame_local_published_reels")).toBeNull();
});

it("removing a deleted post and logging out clear the lists", async () => {
  await saveLocalReel({ _id: "r1", author: A }, A);
  await saveLocalReel({ _id: "r2", author: A }, A);
  await removeLocalReel(A, "r1");
  expect((await readLocalReels(A)).map((r) => r._id)).toEqual(["r2"]);

  await saveLocalReel({ _id: "r3", author: B }, B);
  await AsyncStorage.setItem("@gullyfame_local_published_reels", "[]");
  await AsyncStorage.setItem("userId", B);
  await clearAllLocalReels();
  expect(await readLocalReels(A)).toEqual([]);
  expect(await readLocalReels(B)).toEqual([]);
  expect(await AsyncStorage.getItem("userId")).toBe(B); // other keys untouched
});
