import { promises as fs } from "fs";
import path from "path";
import { probeDuration, run, which } from "./proc";
import { speakableBg } from "./format";
import type { Lang, VoiceGender, VoiceResult, WordTiming } from "./types";

/**
 * Text-to-speech with word timings.
 *
 * Providers, picked by TTS_PROVIDER or the first one configured:
 *  - google      exact word timings (SSML marks, v1beta1)      GOOGLE_TTS_API_KEY
 *  - elevenlabs  exact timings (character alignment)           ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID
 *  - azure       neural bg-BG voices, timings estimated        AZURE_SPEECH_KEY + AZURE_SPEECH_REGION
 *  - espeak      local robotic voice for testing, estimated    espeak-ng installed
 *  - silent      no voice, timings estimated at reading pace
 *
 * Female is the default voice; a male one is used when asked for and configured
 * (ELEVENLABS_VOICE_ID_MALE, AZURE_TTS_VOICE_BG_MALE / _EN_MALE, GOOGLE_TTS_VOICE_BG_MALE / _EN_MALE).
 */
export async function synthesize(text: string, lang: Lang, outDir: string, gender: VoiceGender = "female"): Promise<VoiceResult> {
  const provider = pickProvider();
  if (lang === "bg") text = speakableBg(text);
  const words = tokenize(text);
  switch (provider) {
    case "google":
      return google(text, words, lang, outDir, gender);
    case "elevenlabs":
      return elevenlabs(text, lang, outDir, gender);
    case "azure":
      return azure(text, words, lang, outDir, gender);
    case "espeak":
      return espeak(text, words, lang, outDir, gender);
    default:
      return silent(words);
  }
}

export function pickProvider(): string {
  const forced = process.env.TTS_PROVIDER?.trim().toLowerCase();
  if (forced) return forced;
  if (process.env.GOOGLE_TTS_API_KEY) return "google";
  if (process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID) return "elevenlabs";
  if (process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) return "azure";
  if (which("espeak-ng")) return "espeak";
  return "silent";
}

export function tokenize(text: string): string[] {
  return text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}

const MALE_MISSING = "Мъжкият глас не е настроен: използван е женският.";

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ---------- Google Cloud TTS (exact timings via <mark>) ----------

async function google(text: string, words: string[], lang: Lang, outDir: string, gender: VoiceGender): Promise<VoiceResult> {
  const ssml = `<speak>${words.map((w, i) => `<mark name="w${i}"/>${xmlEscape(w)}`).join(" ")}<mark name="end"/></speak>`;
  const languageCode = lang === "bg" ? "bg-BG" : "en-GB";
  const male = gender === "male" ? (lang === "bg" ? process.env.GOOGLE_TTS_VOICE_BG_MALE : process.env.GOOGLE_TTS_VOICE_EN_MALE) : undefined;
  const name = male || (lang === "bg" ? process.env.GOOGLE_TTS_VOICE_BG : process.env.GOOGLE_TTS_VOICE_EN);
  const note = gender === "male" && !male ? MALE_MISSING : undefined;
  const res = await fetch(
    `https://texttospeech.googleapis.com/v1beta1/text:synthesize?key=${encodeURIComponent(process.env.GOOGLE_TTS_API_KEY!)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { ssml },
        voice: { languageCode, ...(name ? { name } : {}) },
        audioConfig: { audioEncoding: "MP3", speakingRate: Number(process.env.TTS_RATE || 1) },
        enableTimePointing: ["SSML_MARK"],
      }),
    },
  );
  if (!res.ok) throw new Error(`Google TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { audioContent: string; timepoints?: { markName: string; timeSeconds: number }[] };
  const audioPath = path.join(outDir, "voice.mp3");
  await fs.writeFile(audioPath, Buffer.from(data.audioContent, "base64"));
  const duration = await probeDuration(audioPath);
  const marks = new Map((data.timepoints ?? []).map((t) => [t.markName, t.timeSeconds]));
  if (marks.size < words.length) {
    return { audioPath, duration, words: estimateTimings(words, duration), provider: "google", exactTimings: false, note };
  }
  const timings: WordTiming[] = words.map((w, i) => {
    const start = marks.get(`w${i}`) ?? 0;
    const end = marks.get(`w${i + 1}`) ?? marks.get("end") ?? duration;
    return { word: w, start, end };
  });
  return { audioPath, duration, words: timings, provider: "google", exactTimings: true, note };
}

// ---------- ElevenLabs (exact timings via character alignment) ----------

async function elevenlabs(text: string, _lang: Lang, outDir: string, gender: VoiceGender): Promise<VoiceResult> {
  const male = gender === "male" ? process.env.ELEVENLABS_VOICE_ID_MALE?.trim() : undefined;
  const voice = male || process.env.ELEVENLABS_VOICE_ID!;
  const note = gender === "male" && !male ? MALE_MISSING : undefined;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": process.env.ELEVENLABS_API_KEY! },
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2" }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as {
    audio_base64: string;
    alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] };
  };
  const audioPath = path.join(outDir, "voice.mp3");
  await fs.writeFile(audioPath, Buffer.from(data.audio_base64, "base64"));
  const duration = await probeDuration(audioPath);

  // Rebuild words from the character stream.
  const a = data.alignment;
  const timings: WordTiming[] = [];
  let cur = "";
  let start = 0;
  let end = 0;
  for (let i = 0; i < a.characters.length; i++) {
    const ch = a.characters[i];
    if (/\s/.test(ch)) {
      if (cur) timings.push({ word: cur, start, end });
      cur = "";
      continue;
    }
    if (!cur) start = a.character_start_times_seconds[i];
    cur += ch;
    end = a.character_end_times_seconds[i];
  }
  if (cur) timings.push({ word: cur, start, end });
  return { audioPath, duration, words: timings, provider: "elevenlabs", exactTimings: true, note };
}

// ---------- Azure (REST; timings estimated) ----------

async function azure(text: string, words: string[], lang: Lang, outDir: string, gender: VoiceGender): Promise<VoiceResult> {
  // Azure has a male and a female neural voice in both languages, so both always work.
  const voice =
    gender === "male"
      ? lang === "bg"
        ? process.env.AZURE_TTS_VOICE_BG_MALE || "bg-BG-BorislavNeural"
        : process.env.AZURE_TTS_VOICE_EN_MALE || "en-GB-RyanNeural"
      : lang === "bg"
        ? process.env.AZURE_TTS_VOICE_BG || "bg-BG-KalinaNeural"
        : process.env.AZURE_TTS_VOICE_EN || "en-GB-SoniaNeural";
  const xmlLang = lang === "bg" ? "bg-BG" : "en-GB";
  const ssml = `<speak version="1.0" xml:lang="${xmlLang}"><voice name="${voice}">${xmlEscape(text)}</voice></speak>`;
  const res = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY!,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "property-video",
    },
    body: ssml,
  });
  if (!res.ok) throw new Error(`Azure TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const audioPath = path.join(outDir, "voice.mp3");
  await fs.writeFile(audioPath, Buffer.from(await res.arrayBuffer()));
  const duration = await probeDuration(audioPath);
  return { audioPath, duration, words: estimateTimings(words, duration), provider: "azure", exactTimings: false };
}

// ---------- espeak-ng (local, for testing the pipeline) ----------

async function espeak(text: string, words: string[], lang: Lang, outDir: string, gender: VoiceGender): Promise<VoiceResult> {
  const audioPath = path.join(outDir, "voice.wav");
  const v = (lang === "bg" ? "bg" : "en-gb") + (gender === "male" ? "+m3" : "+f3");
  await run("espeak-ng", ["-v", v, "-s", "155", "-w", audioPath, text]);
  const duration = await probeDuration(audioPath);
  return { audioPath, duration, words: estimateTimings(words, duration), provider: "espeak", exactTimings: false };
}

// ---------- No voice ----------

function silent(words: string[]): VoiceResult {
  const duration = Math.max(6, words.length / 2.6);
  return { audioPath: null, duration, words: estimateTimings(words, duration), provider: "silent", exactTimings: false };
}

/**
 * Spread words over the audio by length, with extra room after punctuation.
 * Good enough for phrase-level subtitles when a provider gives no timings.
 */
export function estimateTimings(words: string[], duration: number): WordTiming[] {
  const lead = Math.min(0.15, duration * 0.02);
  const usable = Math.max(0.5, duration - lead * 2);
  const weights = words.map((w) => {
    let wt = Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, "").length) + 1.5;
    if (/[.!?]$/.test(w)) wt += 5;
    else if (/[,;:—–-]$/.test(w)) wt += 2.5;
    return wt;
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let t = lead;
  return words.map((w, i) => {
    const span = (weights[i] / total) * usable;
    const start = t;
    t += span;
    return { word: w, start, end: t };
  });
}
