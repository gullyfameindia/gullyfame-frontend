'use client';

import { Layers, Tag } from 'lucide-react';
import { TALENT_CATEGORIES, competitionSubCategoriesFor, findTalentCategory } from '@/lib/talentCategories';

interface Props {
  category: string;
  subCategory: string;
  /** Changing the category clears the sub-category, since sub-categories belong to one category. */
  onChange: (next: { category: string; subCategory: string }) => void;
  labelClassName: string;
  selectClassName: string;
  /** Show the tag/layers icons inside the selects (the create page's style). */
  withIcons?: boolean;
}

/**
 * Category and sub-category selects for a competition. Category values are the app's display
 * names, because the app finds competitions by that name. A competition saved with an older
 * name (e.g. "Cooking") keeps it as an option so editing it does not silently change it.
 */
export default function CompetitionCategoryFields({
  category,
  subCategory,
  onChange,
  labelClassName,
  selectClassName,
  withIcons = false,
}: Props) {
  const known = findTalentCategory(category);
  const isLegacy = !!category && !known;
  const subOptions = competitionSubCategoriesFor(category);
  const selectedSub = subOptions.find((s) => s.key === subCategory);
  const iconPad = withIcons ? ' pl-9' : '';

  return (
    <>
      <div>
        <label className={labelClassName}>
          Category <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          {withIcons && <Tag className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />}
          <select
            value={known ? known.name : category}
            onChange={(e) => onChange({ category: e.target.value, subCategory: '' })}
            className={selectClassName + iconPad}
            required
          >
            <option value="">Select category...</option>
            {TALENT_CATEGORIES.map((c) => (
              <option key={c.key} value={c.name}>
                {c.name}
              </option>
            ))}
            {isLegacy && <option value={category}>{category} (old name, not shown in the app)</option>}
          </select>
        </div>
        {isLegacy && (
          <p className="mt-1.5 text-xs text-amber-700">
            &quot;{category}&quot; is not one of the app&apos;s categories, so this competition won&apos;t appear on any
            category page. Pick one of the categories above.
          </p>
        )}
      </div>

      <div>
        <label className={labelClassName}>Sub-category</label>
        <div className="relative">
          {withIcons && <Layers className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />}
          <select
            value={subCategory}
            onChange={(e) => onChange({ category, subCategory: e.target.value })}
            className={selectClassName + iconPad + ' disabled:bg-gray-50 disabled:text-gray-400'}
            disabled={subOptions.length === 0}
          >
            <option value="">{subOptions.length ? 'Any (users choose their sub-category)' : 'Choose a category first'}</option>
            {subOptions.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
            {subCategory && !selectedSub && <option value={subCategory}>{subCategory} (not in this category)</option>}
          </select>
        </div>
        <p className="mt-1.5 text-xs text-gray-500">
          {selectedSub
            ? `${selectedSub.examples}. Pre-selected for users when they join.`
            : subOptions.length
              ? 'Any: users see all of this category’s sub-categories and pick one when they join.'
              : 'Only sub-categories approved for competitions are listed.'}
        </p>
      </div>
    </>
  );
}
