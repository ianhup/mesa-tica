// Shared, DOM-free formatting for every page.

// Whole colones: ₡4,500 (FR-A1-02).
export const formatColones = (n) => '₡' + Math.round(n).toLocaleString('en-US');
