// Shared, DOM-free formatting for every page.

// Whole colones: ₡4,500 (FR-A1-02).
export const formatColones = (n) => '₡' + Math.round(n).toLocaleString('en-US');

// "Only 3 left" for 1 to 5 left; more than 5 (or none) shows no count (FR-A5-10).
export const stockLabel = (stock) => (stock >= 1 && stock <= 5 ? `Only ${stock} left` : '');
