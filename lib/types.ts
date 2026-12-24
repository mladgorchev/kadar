import type { BrandFont } from "./fonts";
import type { VideoStyle } from "./style";

export type Lang = "bg" | "en";

export interface Property {
  title: string;
  type: string; // апартамент, къща, ...
  city: string;
  neighbourhood: string; // квартал
  priceEur: number | null;
  sizeM2: number | null;
  rooms: string; // "2-стаен", "3", ...
  floor: string; // "3 от 6"
  construction: string; // тухла, панел, ЕПК, ...
  description: string;
}

export interface Agency {
  name: string;
  phone: string;
  brandColor: string; // #rrggbb
  /** Second brand colour for the facts band and end-card details; "" = none. Optional for jobs saved before it existed. */
  accentColor?: string;
  /** Heading font for the price and agency name. */
  font?: BrandFont;
  /** Colours of each part of the video and the font for the facts; empty = automatic. */
  style?: VideoStyle;
  /** The agent handling the property, when the agency shows the agent's contact: their name, and `phone` is theirs. */
  agent?: string;
}

/** One spoken word with its start/end time in seconds, from the TTS (exact or estimated). */
export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export type VoiceGender = "female" | "male";

export interface VoiceResult {
  audioPath: string | null; // null = no voiceover (silent)
  duration: number; // seconds
  words: WordTiming[];
  provider: string;
  exactTimings: boolean;
  /** Set when the chosen voice wasn't available and another was used. */
  note?: string;
}

export interface RenderRequest {
  property: Property;
  agency: Agency;
  script: string;
  lang: Lang;
  photoPaths: string[]; // in display order, first is the cover
  logoPath: string | null;
  showTag: boolean; // "Създадено с …" on the end card (free videos)
}
