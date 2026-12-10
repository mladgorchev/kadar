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
}

/** One spoken word with its start/end time in seconds, from the TTS (exact or estimated). */
export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface VoiceResult {
  audioPath: string | null; // null = no voiceover (silent)
  duration: number; // seconds
  words: WordTiming[];
  provider: string;
  exactTimings: boolean;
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

export type JobStatus = "queued" | "voice" | "rendering" | "done" | "error";

export interface Job {
  id: string;
  status: JobStatus;
  createdAt: number;
  error?: string;
  videoPath?: string;
  durationSec?: number;
  voiceProvider?: string;
  warnings: string[];
}
