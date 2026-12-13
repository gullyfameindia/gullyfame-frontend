'use client';

import { Tag } from 'lucide-react';
import { TALENT_CATEGORIES, findTalentCategory } from '@/lib/talentCategories';

interface Props {
  category: string;
  onChange: (next: { category: string }) => void;
  labelClassName: string;
  selectClassName: string;
  /** Show the tag icon inside the select (the create page's style). */
  withIcons?: boolean;
}

/**
 * Category select for a competition. Category values are the app's display
 * names, because the app finds competitions by that name. A competition saved with an older
 * name (e.g. "Cooking") keeps it as an option so editing it does not silently change it.
 */
export default function CompetitionCategoryFields({
  category,
  onChange,
  labelClassName,
  selectClassName,
  withIcons = false,
}: Props) {
  const known = findTalentCategory(category);
  const isLegacy = !!category && !known;
  const iconPad = withIcons ? ' pl-9' : '';

  return (
    <div>
      <label className={labelClassName}>
        Category <span className="text-red-500">*</span>
      </label>
      <div className="relative">
        {withIcons && <Tag className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />}
        <select
          value={known ? known.name : category}
          onChange={(e) => onChange({ category: e.target.value })}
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
  );
}
