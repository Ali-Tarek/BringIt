export const PROHIBITED_CATEGORIES = [
  "medicines",
  "liquids",
  "weapons",
  "alcohol",
] as const;

export type ProhibitedCategory = (typeof PROHIBITED_CATEGORIES)[number];

const KEYWORDS: Record<ProhibitedCategory, readonly string[]> = {
  medicines: [
    "medicine",
    "medication",
    "pharmaceutical",
    "prescription drug",
    "دواء",
    "أدوية",
    "ادوية",
  ],
  liquids: ["liquid", "liquids", "سائل", "سوائل"],
  weapons: [
    "weapon",
    "firearm",
    "ammunition",
    "handgun",
    "rifle",
    "pistol",
    "سلاح",
    "أسلحة",
    "اسلحة",
  ],
  alcohol: [
    "alcohol",
    "alcoholic",
    "whiskey",
    "whisky",
    "vodka",
    "wine bottle",
    "beer can",
    "كحول",
    "خمر",
    "نبيذ",
    "بيرة",
  ],
};

function normalizeHaystack(value: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    decoded = value;
  }
  return decoded.toLowerCase().replace(/[_./?&=#+-]+/g, " ");
}

function containsKeyword(haystack: string, keyword: string): boolean {
  const needle = keyword.toLowerCase();
  if (/^[a-z0-9 ]+$/.test(needle)) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(haystack);
  }
  return haystack.includes(needle);
}

export function findProhibitedCategory(
  title: string,
  productUrl: string,
): ProhibitedCategory | null {
  const haystack = `${normalizeHaystack(title)} ${normalizeHaystack(productUrl)}`;
  for (const category of PROHIBITED_CATEGORIES) {
    if (KEYWORDS[category].some((keyword) => containsKeyword(haystack, keyword))) {
      return category;
    }
  }
  return null;
}
