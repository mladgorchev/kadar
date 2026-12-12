/**
 * Heading fonts an agency can pick for the price and its name on the video.
 * All are free (SIL Open Font License, from Google Fonts), have Cyrillic, and are bundled in fonts/.
 * scale evens out how big each font looks at the same size.
 */
export const BRAND_FONTS = {
  default: { label: "Стандартен (DejaVu Sans)", family: "DejaVu Sans", bold: true, scale: 1, file: "DejaVuSans-Bold.ttf", note: "стандартен" },
  yeseva: { label: "Yeseva One (класически, с характер)", family: "Yeseva One", bold: false, scale: 1.12, file: "YesevaOne-Regular.ttf", note: "класически, с характер" },
  playfair: { label: "Playfair Display (елегантен)", family: "Playfair Display", bold: true, scale: 1.08, file: "PlayfairDisplay-Bold.ttf", note: "елегантен" },
  cormorant: { label: "Cormorant Garamond (изящен)", family: "Cormorant Garamond", bold: true, scale: 1.18, file: "CormorantGaramond-Bold.ttf", note: "изящен" },
  montserrat: { label: "Montserrat (модерен)", family: "Montserrat", bold: true, scale: 1, file: "Montserrat-Bold.ttf", note: "модерен" },
} as const;

export type BrandFont = keyof typeof BRAND_FONTS;

export const isBrandFont = (v: unknown): v is BrandFont => typeof v === "string" && Object.hasOwn(BRAND_FONTS, v);
