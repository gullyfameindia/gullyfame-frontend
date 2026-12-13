/**
 * The app's talent categories.
 *
 * Must match apps/gully-fame-mobile/src/constants/talentCategories.ts. Competitions store the
 * category by its display `name` (the app searches by that name).
 */

export interface TalentCategory {
  key: string;
  name: string;
  tagline: string;
}

export const TALENT_CATEGORIES: TalentCategory[] = [
  {
    key: 'music',
    name: 'Music',
    tagline: 'Mic-Drop',
  },
  {
    key: 'dance',
    name: 'Dance',
    tagline: 'Dance-Off',
  },
  {
    key: 'comedy',
    name: 'Comedy',
    tagline: 'Open Mic',
  },
  {
    key: 'food',
    name: 'Food',
    tagline: 'Foodie Mode',
  },
  {
    key: 'fashion',
    name: 'Fashion & Beauty',
    tagline: 'Fit Check',
  },
];

/** The category for a stored competition value ("Food", "food"), or undefined for old values like "Cooking". */
export const findTalentCategory = (value?: string | null): TalentCategory | undefined => {
  const v = String(value || '').trim().toLowerCase();
  if (!v) return undefined;
  return TALENT_CATEGORIES.find((c) => c.key === v || c.name.toLowerCase() === v);
};

