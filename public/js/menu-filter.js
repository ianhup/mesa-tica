// Search and tag matching (research R11). DOM-free, so node --test and the page both import it.
// "Contains nuts" (Dish.containsNuts) is a warning, never a filter (FR-A4-08).

export const FILTER_TAGS = ['vegan', 'vegetarian', 'gluten free', 'spicy', 'nut free'];

// Case, accents and outer spaces ignored: ' PIÑA ' → 'pina'.
export const normalize = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

// The dishes whose name or any ingredient holds the query, and that have every picked tag.
export function filterMenu(dishes, query, pickedTags) {
  const q = normalize(query);
  return dishes.filter((d) =>
    (!q || [d.name, ...d.ingredients].some((text) => normalize(text).includes(q))) &&
    pickedTags.every((t) => d.tags.includes(t)));
}
