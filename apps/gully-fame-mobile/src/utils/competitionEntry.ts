import AsyncStorage from "@react-native-async-storage/async-storage";
import { TALENT_CATEGORIES, type TalentCategory } from "@/constants/talentCategories";
import { listCompetitionsByCategory } from "@/api/services/competitionService";

/**
 * Joining a competition requires a Category (mandatory).
 *
 * - The pick is checked against the competition before joining: the competition's own `category`
 *   when the backend sends it, otherwise the server's category search
 *   (GET /search?type=competitions&category=<name>) must list the competition.
 * - The pick is remembered per competition on this device, so the reel posted later (camera ->
 *   post screen) is linked to the same competition and category automatically.
 */

export interface CompetitionEntrySelection {
  /** Category key, e.g. "music". */
  category: string;
}

/** Category as the backend reports it for a competition (when it does). */
export interface CompetitionClassification {
  category?: string;
}

export type EntryValidation = { ok: true } | { ok: false; message: string };

export const findEntryCategory = (value?: string | null): TalentCategory | undefined => {
  const v = String(value || "")
    .trim()
    .toLowerCase();
  if (!v) return undefined;
  return TALENT_CATEGORIES.find((c) => c.key === v || c.name.toLowerCase() === v);
};

/** A known category is chosen. */
export const isCompleteSelection = (
  sel?: Partial<CompetitionEntrySelection> | null
): sel is CompetitionEntrySelection => !!findEntryCategory(sel?.category);

/** "Music" */
export const selectionLabel = (sel: CompetitionEntrySelection) =>
  findEntryCategory(sel.category)?.name ?? "";

/** Reads the category off a competition object, whatever the field name. */
export const classificationOf = (competition: any): CompetitionClassification => ({
  category: competition?.category || competition?.categoryName || undefined,
});

/**
 * The competition's own category, so the entry sheet can offer only that one. The backend doesn't return the category yet, so it is found by asking each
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
  return { category: hits[0].category.name };
}

/**
 * Checks that the competition belongs to the chosen category.
 * Network errors are thrown (the caller shows them); a mismatch returns a readable message.
 */
export async function validateCompetitionEntry(
  competitionId: string,
  selection: Partial<CompetitionEntrySelection> | null | undefined,
  classification: CompetitionClassification = {}
): Promise<EntryValidation> {
  if (!isCompleteSelection(selection)) {
    return { ok: false, message: "Choose a category to join." };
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

  return { ok: true };
}

const storageKey = (competitionId: string) => `competitionEntry:${competitionId}`;

export async function saveCompetitionEntry(
  competitionId: string,
  selection: CompetitionEntrySelection
) {
  await AsyncStorage.setItem(
    storageKey(competitionId),
    JSON.stringify({ category: selection.category })
  );
}

/** The pick saved when the user joined this competition, or null. */
export async function getCompetitionEntry(
  competitionId: string
): Promise<CompetitionEntrySelection | null> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(competitionId));
    const parsed = raw ? JSON.parse(raw) : null;
    return isCompleteSelection(parsed) ? { category: parsed.category } : null;
  } catch {
    return null;
  }
}
