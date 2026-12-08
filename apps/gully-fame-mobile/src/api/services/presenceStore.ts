import { useSyncExternalStore } from "react";

/**
 * Who is online, and when others were last seen.
 *
 * Filled from two places:
 *  - the chat list (`is_online`, `last_seen_at` on each chat), when the server sends them;
 *  - the socket's `presence_update` events, for live changes.
 *
 * Until the server sends presence, nothing is stored and the UI shows no dot or "last seen".
 */

export interface Presence {
  online: boolean;
  /** ISO time the person was last connected. Null when unknown or hidden by their privacy setting. */
  lastSeenAt: string | null;
}

/** One presence report as the server sends it (socket event or chat-list fields). */
export interface PresencePayload {
  userId: string;
  online: boolean;
  lastSeenAt?: string | null;
}

const store = new Map<string, Presence>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Records one or more presence reports. Reports without a userId are ignored. */
export function applyPresence(reports: PresencePayload | PresencePayload[]): void {
  const list = Array.isArray(reports) ? reports : [reports];
  let changed = false;
  for (const r of list) {
    if (!r || !r.userId || typeof r.online !== "boolean") continue;
    const id = String(r.userId);
    const prev = store.get(id);
    const next: Presence = {
      online: r.online,
      // Keep a known last-seen time if this report doesn't carry one.
      lastSeenAt: r.lastSeenAt !== undefined ? r.lastSeenAt : (prev?.lastSeenAt ?? null),
    };
    if (prev && prev.online === next.online && prev.lastSeenAt === next.lastSeenAt) continue;
    store.set(id, next);
    changed = true;
  }
  if (changed) notify();
}

export function getPresence(userId: string | null | undefined): Presence | null {
  return userId ? (store.get(String(userId)) ?? null) : null;
}

/** Clears everything (on logout). */
export function resetPresence(): void {
  if (store.size === 0) return;
  store.clear();
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Live presence for one person; null until the server has reported it. */
export function usePresence(userId: string | null | undefined): Presence | null {
  return useSyncExternalStore(subscribe, () => getPresence(userId));
}

/**
 * "Online", "Last seen just now", "Last seen 5m ago", "Last seen today at 7:42 PM",
 * "Last seen yesterday at 7:42 PM", "Last seen Nov 23". Null when there is nothing to show.
 */
export function presenceLabel(presence: Presence | null, now: Date = new Date()): string | null {
  if (!presence) return null;
  if (presence.online) return "Online";
  if (!presence.lastSeenAt) return null;
  const seen = new Date(presence.lastSeenAt);
  if (Number.isNaN(seen.getTime())) return null;

  const diffMin = Math.floor((now.getTime() - seen.getTime()) / 60000);
  if (diffMin < 1) return "Last seen just now";
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;

  const time = seen.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  if (seen.getTime() >= startOfToday) return `Last seen today at ${time}`;
  if (seen.getTime() >= startOfToday - dayMs) return `Last seen yesterday at ${time}`;

  const sameYear = seen.getFullYear() === now.getFullYear();
  const date = seen.toLocaleDateString([], sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
  return `Last seen ${date}`;
}
