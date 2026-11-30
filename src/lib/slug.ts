/**
 * Converts a display string into an URL-safe lowercase kebab-case slug.
 * Uses Unicode NFKD decomposition to strip Latin diacritics (e.g. "Pâtisserie & Crème" -> "patisserie-creme").
 */
export function toSlug(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
