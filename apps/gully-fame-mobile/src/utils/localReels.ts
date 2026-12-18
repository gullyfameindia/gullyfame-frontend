import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Posts this phone just published, shown on the poster's own profile before the server lists them.
 *
 * One list per account (`@gullyfame_local_published_reels_<userId>`): another account signed in
 * on the same phone never sees them. Each entry also records its owner, and reading drops any entry
 * owned by someone else. All lists are removed on logout (utils/logout.ts).
 *
 * The old single list for the whole phone (the key without a user id) showed one account's posts on
 * whichever account was signed in. It is deleted the first time it is seen.
 */
const PREFIX = "@gullyfame_local_published_reels";
const LEGACY_KEY = PREFIX;
const MAX_ENTRIES = 30;

export const localReelsKey = (userId: string) => `${PREFIX}_${userId}`;

type AnyReel = Record<string, any>;

/** The account that owns a reel: its `author` (id or object), else the `ownerId` stored with it. */
export function reelOwnerId(reel: AnyReel | null | undefined): string | null {
  if (!reel) return null;
  const author = reel.author;
  const id =
    (author && typeof author === "object" ? author._id || author.id : author) ||
    reel.userId ||
    reel.ownerId ||
    null;
  return id ? String(id) : null;
}

const reelId = (r: AnyReel) => r.id || r._id;

async function readList(key: string): Promise<AnyReel[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Saves a just-published reel for `ownerId` (the account that posted it). Without an owner, or
 * when the reel says it belongs to someone else, nothing is saved: a wrong copy is worse than none.
 */
export async function saveLocalReel(reel: AnyReel, ownerId: string | null | undefined): Promise<void> {
  const owner = ownerId ? String(ownerId) : reelOwnerId(reel);
  if (!owner) return;
  const author = reelOwnerId(reel);
  if (author && author !== owner) return;
  try {
    const key = localReelsKey(owner);
    const id = reelId(reel) || `local-${Date.now()}`;
    const entry = { ...reel, id, _id: id, ownerId: owner };
    const list = (await readList(key)).filter((r) => reelId(r) !== id);
    await AsyncStorage.setItem(key, JSON.stringify([entry, ...list].slice(0, MAX_ENTRIES)));
  } catch {
    // Only a display shortcut: the server list still shows the post.
  }
}

/** The signed-in account's just-published reels (never another account's). */
export async function readLocalReels(userId: string | null | undefined): Promise<AnyReel[]> {
  // The old phone-wide list mixed accounts: delete it.
  AsyncStorage.removeItem(LEGACY_KEY).catch(() => undefined);
  if (!userId) return [];
  const me = String(userId);
  return (await readList(localReelsKey(me))).filter((r) => (reelOwnerId(r) ?? me) === me);
}

/** Drops a deleted post from the signed-in account's list. */
export async function removeLocalReel(userId: string | null | undefined, postId: string): Promise<void> {
  if (!userId) return;
  try {
    const key = localReelsKey(String(userId));
    const list = await readList(key);
    await AsyncStorage.setItem(key, JSON.stringify(list.filter((r) => reelId(r) !== postId)));
  } catch {
    // Nothing cached.
  }
}

/** Every account's list, plus the old phone-wide one: removed on logout. */
export async function clearAllLocalReels(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const ours = keys.filter((k) => k === LEGACY_KEY || k.startsWith(`${PREFIX}_`));
    if (ours.length) await AsyncStorage.multiRemove(ours);
  } catch {
    // Best effort; reading still filters by owner.
  }
}
