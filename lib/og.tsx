import { promises as fs } from "fs";
import path from "path";
import { ImageResponse } from "next/og";
import { APP_NAME } from "./brand";

/** Share images (Facebook, Viber, LinkedIn, X): 1200×630, the site's dark green with the mark and a title. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = `${APP_NAME}: AI асистент за обявите на имоти`;

const font = () => fs.readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "fonts", "Montserrat-Bold.ttf"));

/** A drawing from public/ (e.g. a blog post's /blog/art/<slug>.svg) as a data URL, for the right half of the image. */
async function artData(art?: string | null) {
  if (!art) return null;
  const svg = await fs.readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", art.replace(/^\//, ""))).catch(() => null);
  return svg ? `data:image/svg+xml;base64,${svg.toString("base64")}` : null;
}

export async function ogImage({ title, kicker, note, art }: { title: string; kicker?: string; note?: string; art?: string | null }) {
  const pic = await artData(art);
  const size = pic ? (title.length > 50 ? 42 : title.length > 30 ? 50 : 58) : title.length > 60 ? 54 : title.length > 36 ? 64 : 76;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0e3b2c", color: "#fff", fontFamily: "Montserrat", padding: "64px 72px" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <svg width="64" height="64" viewBox="0 0 32 32">
              <path d="M4 14.5 16 4l12 10.5V28H4z" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
              <path d="M13 12.5v9l7.5-4.5z" fill="#f08a24" />
            </svg>
            <div style={{ fontSize: 44, letterSpacing: -1 }}>{APP_NAME.toLowerCase()}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            {kicker && <div style={{ fontSize: 26, color: "#8fd6b0", textTransform: "uppercase", letterSpacing: 2 }}>{kicker}</div>}
            <div style={{ fontSize: size, lineHeight: 1.08, letterSpacing: -1.5, maxWidth: pic ? 520 : 1000 }}>{title}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            {note ? (
              <div style={{ display: "flex", background: "#f08a24", color: "#1d1205", borderRadius: 999, padding: "14px 28px", fontSize: 26 }}>{note}</div>
            ) : (
              <div style={{ display: "flex" }} />
            )}
            <div style={{ fontSize: 26, color: "#b9d8c9" }}>ogledom.bg</div>
          </div>
        </div>
        {pic && <img src={pic} width={512} height={320} alt="" style={{ alignSelf: "center", borderRadius: 24, marginLeft: 40 }} />}
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Montserrat", data: await font(), weight: 700, style: "normal" }] },
  );
}
