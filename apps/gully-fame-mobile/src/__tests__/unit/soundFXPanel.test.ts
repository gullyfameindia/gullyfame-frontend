// Sound FX panel: category chips come from the sounds, and search + category filter on the phone.

import { filterSounds, soundCategories } from "@/components/VideoEditor/soundFXFilter";

const sounds = [
  { name: "Whoosh", category: "transitions" },
  { name: "Boom", category: "Impact" },
  { name: "Ding", category: "notifications" },
  { name: "Swoosh", category: "Transitions" },
];

describe("Sound FX panel", () => {
  it("builds chips from the sounds' own categories (no empty chips)", () => {
    expect(soundCategories(sounds)).toEqual(["All", "Impact", "Notifications", "Transitions"]);
    expect(soundCategories([])).toEqual(["All"]);
  });

  it("filters by category and search; clearing the search shows everything again", () => {
    expect(filterSounds(sounds, "Transitions", "").map((s) => s.name)).toEqual(["Whoosh", "Swoosh"]);
    expect(filterSounds(sounds, "All", "oosh").map((s) => s.name)).toEqual(["Whoosh", "Swoosh"]);
    expect(filterSounds(sounds, "All", "impact").map((s) => s.name)).toEqual(["Boom"]);
    expect(filterSounds(sounds, "All", "  ")).toHaveLength(4);
  });
});
