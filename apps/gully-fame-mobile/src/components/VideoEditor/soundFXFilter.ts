import type { SoundEffect } from "@/api/services/soundFXService";

/** Category chips and search for the Sound FX panel (kept out of the component so it can be tested). */

export const ALL = "All";

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const formatSeconds = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : `${s.toFixed(1)}s`);

/** Category chips from the sounds themselves, so every chip has sounds in it. */
export function soundCategories(sounds: Pick<SoundEffect, "category">[]): string[] {
  const seen = new Map<string, string>();
  for (const s of sounds) {
    const key = s.category.trim().toLowerCase();
    if (key && !seen.has(key)) seen.set(key, capitalize(s.category.trim()));
  }
  return [ALL, ...[...seen.values()].sort((a, b) => a.localeCompare(b))];
}

/** Sounds in the chosen category whose name or category matches the search. */
export function filterSounds<T extends Pick<SoundEffect, "name" | "category">>(sounds: T[], category: string, query: string): T[] {
  const q = query.trim().toLowerCase();
  return sounds.filter(
    (s) =>
      (category === ALL || s.category.toLowerCase() === category.toLowerCase()) &&
      (!q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q))
  );
}
