import type { FontFamilyDef } from "../../fonts/fontTypes";

export type FontFilter = "all" | "mine" | "hindi" | "sans" | "serif" | "display" | "handwriting" | "mono";

export const FONT_FILTERS: { id: FontFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "mine", label: "Downloaded" },
  { id: "hindi", label: "हिंदी" },
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
  { id: "display", label: "Display" },
  { id: "handwriting", label: "Handwriting" },
  { id: "mono", label: "Mono" },
];

/** isDownloaded: the family came from Google Fonts (not bundled). */
export function matchesFilter(f: FontFamilyDef, filter: FontFilter, isDownloaded: boolean) {
  if (filter === "all") return true;
  if (filter === "mine") return isDownloaded;
  if (filter === "hindi") return !!f.hindi;
  return f.category === filter;
}
