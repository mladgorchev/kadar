/**
 * Renders a sample video without the web UI, to check the FFmpeg pipeline.
 * Usage: npm run test:render -- [photo1.jpg photo2.jpg ...]
 * With no photos it uses data/sample/p*.jpg (create your own, or see README).
 */
import { promises as fs } from "fs";
import path from "path";
import { renderVideo } from "../lib/render";
import { templateScript } from "../lib/script";
import { synthesize } from "../lib/tts";
import type { Agency, Property } from "../lib/types";

async function main() {
  const sampleDir = path.join(process.cwd(), "data", "sample");
  let photos = process.argv.slice(2).map((p) => path.resolve(p));
  if (!photos.length) {
    photos = (await fs.readdir(sampleDir)).filter((f) => /^p.*\.jpe?g$/i.test(f)).sort().map((f) => path.join(sampleDir, f));
  }
  const logo = path.join(sampleDir, "logo.png");
  const property: Property = {
    title: "Тристаен апартамент до морската градина",
    type: "тристаен апартамент",
    city: "Бургас",
    neighbourhood: "Лазур",
    priceEur: 168000,
    sizeM2: 92,
    rooms: "3-стаен",
    floor: "4 от 8",
    construction: "тухла",
    description: "Светъл апартамент с южно изложение и две тераси. Обзаведен, готов за живеене.",
  };
  const agency: Agency = { name: "Примерни Имоти", phone: "0888 123 456", brandColor: "#1e5aa8" };
  const script = templateScript(property, agency, "bg");
  console.log("Script:", script);

  const workDir = path.join(process.cwd(), "data", "test-render");
  await fs.rm(workDir, { recursive: true, force: true });
  await fs.mkdir(workDir, { recursive: true });
  const t0 = Date.now();
  const voice = await synthesize(script, "bg", workDir);
  console.log(`Voice: ${voice.provider}, ${voice.duration.toFixed(1)} s, exact timings: ${voice.exactTimings}`);
  const out = path.join(workDir, "video.mp4");
  const res = await renderVideo(
    { property, agency, script, lang: "bg", photoPaths: photos, logoPath: (await exists(logo)) ? logo : null, showTag: true },
    voice,
    workDir,
    out,
  );
  console.log(`Rendered ${out} (${res.duration.toFixed(1)} s) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const w of res.warnings) console.log("Warning:", w);
}

async function exists(p: string) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
