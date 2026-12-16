import { formatCount } from "./mediaUrl";

/**
 * How many people joined a competition, in words. The count is the server's participant list:
 * anyone who tapped Enter / Register (even before posting) or posted an entry. When the only
 * one is the viewer, say so, so "1 joined" never looks like a stranger joined.
 *
 * `ended` words it in the past tense. `joinedByMe` is only known on detail screens.
 */
export function joinedLabel(count: unknown, opts: { joinedByMe?: boolean; ended?: boolean } = {}): string {
  const n = typeof count === "number" && Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (opts.ended) return n === 0 ? "No one took part" : `${formatCount(n)} took part`;
  if (n === 0) return "Be the first to join";
  if (opts.joinedByMe) return n === 1 ? "Only you so far" : `You + ${formatCount(n - 1)} joined`;
  return `${formatCount(n)} joined`;
}
