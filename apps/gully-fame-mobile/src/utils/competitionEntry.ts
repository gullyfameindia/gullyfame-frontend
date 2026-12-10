import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  TALENT_CATEGORIES,
  type TalentCategory,
  type TalentSubCategory,
} from "@/constants/talentCategories";
import { listCompetitionsByCategory } from "@/api/services/competitionService";

/**
 * Joining a competition requires a Category and a Sub-category (both mandatory).
 *
 * - The pick is checked against the competition before joining:
 *   category: the competition's own `category` when the backend sends it, otherwise the server's
 *   category search (GET /search?type=competitions&category=<name>) must list the competition;
 *   sub-category: must equal the competition's `subCategory` when the backend sends it. Older
 *   competitions have none yet, and then any competition sub-category of the right category is
 *   accepted (product decision until the backend stores sub-categories).
 * - The pick is remembered per competition on this device, so the reel posted later (camera ->
 *   post screen) is linked to the same competition, category and sub-category automatically.
 */

export interface CompetitionEntrySelection {
  /** Category key, e.g. "music". */
  category: string;
  /** Sub-category key, e.g. "rap-hip-hop". */
  subCategory: string;
}

/** Category and sub-category as the backend reports them for a competition (when it does). */
export interface CompetitionClassification {
  category?: string;
  subCategory?: string;
}

export type EntryValidation = { ok: true } | { ok: false; message: string };

export const findEntryCategory = (value?: string | null): TalentCategory | undefined => {
  const v = String(value || "")
    .trim()
    .toLowerCase();
  if (!v) return undefined;
  return TALENT_CATEGORIES.find((c) => c.key === v || c.name.toLowerCase() === v);
};

/** Sub-categories a user can enter a competition under. */
export const entrySubCategories = (categoryKey?: string | null): TalentSubCategory[] =>
  findEntryCategory(categoryKey)?.subCategories.filter((s) => s.competition) ?? [];

export const findEntrySubCategory = (categoryKey: string, subKey?: string | null) =>
  entrySubCategories(categoryKey).find((s) => s.key === subKey);

/** Both chosen, and the sub-category belongs to the category and allows competitions. */
export const isCompleteSelection = (
  sel?: Partial<CompetitionEntrySelection> | null
): sel is CompetitionEntrySelection =>
  !!sel?.category && !!sel?.subCategory && !!findEntrySubCategory(sel.category, sel.subCategory);

/** "Music · Rap & Hip-Hop" */
export const selectionLabel = (sel: CompetitionEntrySelection) => {
  const cat = findEntryCategory(sel.category);
  const sub = findEntrySubCategory(sel.category, sel.subCategory);
  return [cat?.name, sub?.name].filter(Boolean).join(" · ");
};

/** Reads category / sub-category off a competition object, whatever the field names. */
export const classificationOf = (competition: any): CompetitionClassification => ({
  category: competition?.category || competition?.categoryName || undefined,
  subCategory: competition?.subCategory || competition?.sub_category || undefined,
});

/**
 * The competition's own category (and sub-category, when the backend sends it), so the entry sheet
 * can offer only those. The backend doesn't return the category yet, so it is found by asking each
 * category's search which one lists this competition. If no category, or more than one, lists it
 * (e.g. the server ignores the category filter), the category is left unknown.
 */
export async function resolveCompetitionClassification(
  competitionId: string,
  known: CompetitionClassification = {}
): Promise<CompetitionClassification> {
  if (known.category) return known;
  const lists = await Promise.all(
    TALENT_CATEGORIES.map(async (category) => ({
      category,
      list: await listCompetitionsByCategory(category.name),
    }))
  );
  const hits = lists.filter(({ list }) =>
    list.some((c) => String(c._id) === String(competitionId))
  );
  if (hits.length !== 1) return known;
  const row = hits[0].list.find((c) => String(c._id) === String(competitionId));
  return {
    category: hits[0].category.name,
    subCategory: known.subCategory || classificationOf(row).subCategory,
  };
}

const subCategoryName = (key: string) => {
  for (const c of TALENT_CATEGORIES) {
    const s = c.subCategories.find((x) => x.key === key);
    if (s) return s.name;
  }
  return key;
};

/**
 * Checks that the competition belongs to the chosen category and sub-category.
 * Network errors are thrown (the caller shows them); a mismatch returns a readable message.
 */
export async function validateCompetitionEntry(
  competitionId: string,
  selection: Partial<CompetitionEntrySelection> | null | undefined,
  classification: CompetitionClassification = {}
): Promise<EntryValidation> {
  if (!isCompleteSelection(selection)) {
    return { ok: false, message: "Choose a category and a sub-category to join." };
  }
  const chosen = findEntryCategory(selection.category)!;

  if (classification.category) {
    const actual = findEntryCategory(classification.category);
    if (!actual || actual.key !== chosen.key) {
      return {
        ok: false,
        message: `This competition is in ${actual?.name || classification.category}, not ${chosen.name}.`,
      };
    }
  } else {
    const inCategory = await listCompetitionsByCategory(chosen.name);
    if (!inCategory.some((c) => String(c._id) === String(competitionId))) {
      return {
        ok: false,
        message: `This competition isn't in ${chosen.name}. Choose the category it belongs to.`,
      };
    }
  }

  if (classification.subCategory && classification.subCategory !== selection.subCategory) {
    return {
      ok: false,
      message: `This competition is for ${subCategoryName(classification.subCategory)}. Choose that sub-category to join.`,
    };
  }
  return { ok: true };
}

const storageKey = (competitionId: string) => `competitionEntry:${competitionId}`;

export async function saveCompetitionEntry(
  competitionId: string,
  selection: CompetitionEntrySelection
) {
  await AsyncStorage.setItem(
    storageKey(competitionId),
    JSON.stringify({ category: selection.category, subCategory: selection.subCategory })
  );
}

/** The pick saved when the user joined this competition, or null. */
export async function getCompetitionEntry(
  competitionId: string
): Promise<CompetitionEntrySelection | null> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(competitionId));
    const parsed = raw ? JSON.parse(raw) : null;
    return isCompleteSelection(parsed)
      ? { category: parsed.category, subCategory: parsed.subCategory }
      : null;
  } catch {
    return null;
  }
}
