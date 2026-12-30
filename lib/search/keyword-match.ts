export type KeywordMatchFields = {
  title: string;
  category: string;
  tags: string[];
};

/** Title, category, or tags — not description-only mentions (e.g. milk “for iced coffee”). */
export function isStrongKeywordMatch(
  product: KeywordMatchFields,
  rawQuery: string,
): boolean {
  const needle = rawQuery.trim().toLowerCase();
  if (!needle) return false;

  const title = product.title.toLowerCase();
  const category = product.category.toLowerCase();
  const tags = product.tags.map((t) => t.toLowerCase());
  const tokens = needle.split(/\W+/).filter(Boolean);

  const inPrimary =
    title.includes(needle) ||
    category.includes(needle) ||
    tags.some((t) => t.includes(needle));

  if (inPrimary) return true;

  return tokens.some(
    (t) =>
      title.includes(t) ||
      category.includes(t) ||
      tags.some((tag) => tag.includes(t)),
  );
}