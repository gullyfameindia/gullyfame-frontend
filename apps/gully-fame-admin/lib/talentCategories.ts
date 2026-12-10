/**
 * The app's talent categories and their sub-categories.
 *
 * Must match apps/gully-fame-mobile/src/constants/talentCategories.ts (a mobile unit test checks
 * this). Competitions store the category by its display `name` (the app searches by that name)
 * and the sub-category by its stable `key`.
 */

export interface TalentSubCategory {
  key: string;
  name: string;
  examples: string;
  /** True when competitions can be run in this sub-category. */
  competition: boolean;
}

export interface TalentCategory {
  key: string;
  name: string;
  tagline: string;
  subCategories: TalentSubCategory[];
}

const sub = (key: string, name: string, examples: string, competition: boolean): TalentSubCategory => ({
  key,
  name,
  examples,
  competition,
});

export const TALENT_CATEGORIES: TalentCategory[] = [
  {
    key: 'music',
    name: 'Music',
    tagline: 'Mic-Drop',
    subCategories: [
      sub('bollywood-singing', 'Bollywood Singing', 'Film song covers, unplugged versions', true),
      sub('rap-hip-hop', 'Rap & Hip-Hop', 'Desi rap, freestyle, cyphers', true),
      sub('folk-regional-music', 'Folk & Regional', 'Punjabi, Bhojpuri, Rajasthani, Bengali, Marathi, South Indian', true),
      sub('instruments', 'Instruments', 'Guitar, tabla, flute, keyboard, dhol, violin', true),
      sub('beatboxing', 'Beatboxing', 'Solo beatbox, beatbox battles', true),
      sub('classical-devotional', 'Classical & Devotional', 'Hindustani, Carnatic, bhajans, qawwali', false),
      sub('original-songs', 'Original Songs', 'Self-written music and lyrics', false),
      sub('lip-sync', 'Lip-Sync', 'Dialogue and song lip-sync', false),
    ],
  },
  {
    key: 'dance',
    name: 'Dance',
    tagline: 'Dance-Off',
    subCategories: [
      sub('bollywood-dance', 'Bollywood Dance', 'Film choreography, sangeet performances', true),
      sub('hip-hop-street', 'Hip-Hop & Street', 'Popping, locking, krumping, breaking', true),
      sub('folk-dance', 'Folk', 'Bhangra, Garba, Lavani, Ghoomar, Bihu', true),
      sub('classical-dance', 'Classical', 'Bharatanatyam, Kathak, Odissi, Kuchipudi', true),
      sub('duo-group', 'Duo & Group', 'Couple dances, crews', true),
      sub('freestyle', 'Freestyle', 'Solo improv, any style', false),
      sub('trending-challenges', 'Trending Challenges', 'Viral hook steps, reel trends', false),
      sub('dance-battles', 'Dance Battles', 'Head-to-head face-offs', false),
    ],
  },
  {
    key: 'comedy',
    name: 'Comedy',
    tagline: 'Open Mic',
    subCategories: [
      sub('stand-up', 'Stand-up', 'Short sets, crowd work', true),
      sub('skits-sketches', 'Skits & Sketches', 'Scripted short comedy', true),
      sub('relatable-pov', 'Relatable / POV', 'Desi family, school, office life', true),
      sub('regional-comedy', 'Regional Comedy', 'Haryanvi, Bhojpuri, Hyderabadi, Tamil and more', true),
      sub('mimicry', 'Mimicry', 'Celebrity impressions', false),
      sub('roasts', 'Roasts', 'Friendly roasts', false),
      sub('memes-parody', 'Memes & Parody', 'Spoofs, song parodies, dubbing', false),
      sub('pranks', 'Pranks', 'Harmless street and friend pranks', false),
    ],
  },
  {
    key: 'food',
    name: 'Food',
    tagline: 'Foodie Mode',
    subCategories: [
      sub('home-recipes', 'Home Recipes', 'Ghar ka khana, tiffin recipes', true),
      sub('quick-budget', 'Quick & Budget', '5-minute recipes, ₹100 meals, hostel cooking', true),
      sub('regional-cuisine', 'Regional Cuisine', 'Punjabi, South Indian, Bengali, Gujarati, Northeast', true),
      sub('desserts-baking', 'Desserts & Baking', 'Mithai, cakes, eggless baking', true),
      sub('street-food', 'Street Food', 'Gully stalls, chaat, momos, vada pav', false),
      sub('food-reviews', 'Food Reviews', 'Restaurant and stall reviews, taste tests', false),
      sub('healthy-food', 'Healthy Food', 'Diet meals, protein recipes', false),
      sub('cooking-challenges', 'Cooking Challenges', 'Mystery-box cooking, timed cook-offs', false),
    ],
  },
  {
    key: 'fashion',
    name: 'Fashion & Beauty',
    tagline: 'Fit Check',
    subCategories: [
      sub('outfit-transitions', 'Outfit Transitions', 'Snap and spin outfit changes', true),
      sub('ethnic-wear', 'Ethnic Wear', 'Saree draping, kurta styling, wedding looks', true),
      sub('budget-fashion', 'Budget Fashion', 'Under-₹500 looks, street-market hauls', true),
      sub('makeup', 'Makeup', 'Everyday, bridal, festive looks', true),
      sub('streetwear', 'Streetwear', 'Sneakers, oversized fits, thrift finds', true),
      sub('grwm', 'GRWM', 'Get Ready With Me routines', false),
      sub('hairstyling', 'Hairstyling', "Braids, men's cuts, quick hairstyles", false),
      sub('mens-grooming', "Men's Grooming", 'Beard styles, skincare, fits', false),
    ],
  },
];

/** The category for a stored competition value ("Food", "food"), or undefined for old values like "Cooking". */
export const findTalentCategory = (value?: string | null): TalentCategory | undefined => {
  const v = String(value || '').trim().toLowerCase();
  if (!v) return undefined;
  return TALENT_CATEGORIES.find((c) => c.key === v || c.name.toLowerCase() === v);
};

/** Sub-categories a competition in this category can use. */
export const competitionSubCategoriesFor = (category?: string | null): TalentSubCategory[] =>
  findTalentCategory(category)?.subCategories.filter((s) => s.competition) ?? [];

/** Display name for a stored sub-category key; unknown keys are shown as they are. */
export const subCategoryLabel = (key?: string | null): string => {
  if (!key) return '';
  for (const c of TALENT_CATEGORIES) {
    const s = c.subCategories.find((x) => x.key === key);
    if (s) return s.name;
  }
  return key;
};
