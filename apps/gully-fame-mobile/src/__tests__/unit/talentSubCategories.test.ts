import { COMPETITION_SUB_CATEGORIES, TALENT_CATEGORIES } from "../../constants/talentCategories";

const allSubs = TALENT_CATEGORIES.flatMap((c) => c.subCategories);

it("gives every category eight sub-categories", () => {
  TALENT_CATEGORIES.forEach((c) => expect(c.subCategories).toHaveLength(8));
});

it("uses unique, stable sub-category keys", () => {
  const keys = allSubs.map((s) => s.key);
  expect(new Set(keys).size).toBe(keys.length);
  keys.forEach((k) => expect(k).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
});

it("lists the 23 competition sub-categories with their parent category", () => {
  expect(COMPETITION_SUB_CATEGORIES).toHaveLength(23);
  expect(COMPETITION_SUB_CATEGORIES.find((s) => s.key === "bollywood-dance")?.category).toBe("dance");
  expect(COMPETITION_SUB_CATEGORIES.some((s) => s.key === "pranks")).toBe(false);
});

it("matches the admin panel's list (apps/gully-fame-admin/lib/talentCategories.ts)", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const admin = require("../../../../gully-fame-admin/lib/talentCategories") as typeof import("../../../../gully-fame-admin/lib/talentCategories");
  const shape = (list: { key: string; name: string; subCategories: { key: string; name: string; examples: string; competition: boolean }[] }[]) =>
    list.map((c) => ({
      key: c.key,
      name: c.name,
      subs: c.subCategories.map((s) => [s.key, s.name, s.examples, s.competition]),
    }));
  expect(shape(admin.TALENT_CATEGORIES)).toEqual(shape(TALENT_CATEGORIES));
});
