import { statusWord } from "@/lib/banner";
import { formatSize } from "@/lib/format";
import { photoUrl } from "@/lib/people";
import type { SiteCard } from "@/lib/sites";

/** Shared pieces of the public pages: the property page (/i), the agency page (/a) and the agent's page. */

const ICONS = {
  area: "M4 4h6M4 4v6M20 20h-6M20 20v-6M4 4l6.5 6.5M20 20l-6.5-6.5",
  rooms: "M3 21V10l9-6 9 6v11M9 21v-6h6v6",
  floor: "M4 20h4v-4h4v-4h4V8h4",
  build: "M4 21V7l8-4 8 4v14M9 21v-4h6v4M8 10h2M14 10h2M8 14h2M14 14h2",
  euro: "M17 6.5A6.5 6.5 0 0 0 7 12a6.5 6.5 0 0 0 10 5.5M5 10.5h8M5 13.5h8",
  pin: "M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  play: "M8 5.5v13l11-6.5z",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5",
  phone: "M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  share: "M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  photo: "M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const fill = name === "play";
  return (
    <svg
      className="pp-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={fill ? "currentColor" : "none"}
      stroke={fill ? "none" : "currentColor"}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** The agent's photo, or their initials in the agency's colour. */
export function Avatar({ id, name, photo, size = 56 }: { id: string; name: string; photo: boolean; size?: number }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="pp-avatar" src={photoUrl(id)} alt={name} width={size} height={size} style={{ width: size, height: size }} loading="lazy" />
  ) : (
    <span className="pp-avatar pp-initials" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** „Намалена цена“, „Продаден“… for a card or the gallery; "" while on sale. */
export function statusLabel(status: string, type: string): string {
  if (!status || status === "active") return "";
  return statusWord(status as Parameters<typeof statusWord>[0], type)
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
}

/** A property in a list: cover photo, badges, title, place, facts and price. Opens the property's own page. */
export function PropCard({ c, eager = false }: { c: SiteCard; eager?: boolean }) {
  const label = statusLabel(c.status, c.type);
  const facts = [formatSize(c.sizeM2), c.rooms, c.floor ? `ет. ${c.floor}` : ""].filter(Boolean);
  return (
    <a className="pc" href={`/i/${c.code}`}>
      <div className="pc-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/pages/${c.code}/photo/0`} alt={c.title} loading={eager ? "eager" : "lazy"} />
        <div className="pc-badges">{label && <span className={`pc-badge pp-${c.status}`}>{label}</span>}</div>
        <div className="pc-media">
          {c.video && (
            <span className="pc-chip">
              <Icon name="play" size={13} /> Видео
            </span>
          )}
          {c.tour && (
            <span className="pc-chip">
              <Icon name="cube" size={13} /> 3D
            </span>
          )}
          <span className="pc-chip">
            <Icon name="photo" size={13} /> {c.photos}
          </span>
        </div>
      </div>
      <div className="pc-body">
        <h3>{c.title}</h3>
        {c.place && <p className="pc-place">{c.place}</p>}
        {facts.length > 0 && <p className="pc-facts">{facts.join(" · ")}</p>}
        <p className="pc-price">
          {c.price ? <strong>{c.price}</strong> : <strong>Цена при запитване</strong>}
          {c.oldPrice && <s>{c.oldPrice}</s>}
        </p>
      </div>
    </a>
  );
}

/** The bottom of every public page. */
export function PublicFoot({ name, phone, site }: { name: string; phone: string; site: string | null }) {
  const tel = phone.replace(/[^\d+]/g, "");
  return (
    <footer className="pp-foot">
      <div className="pp-wrap pp-foot-in">
        <div>
          {name && <p className="pp-foot-name">{name}</p>}
          <p className="pp-foot-links">
            {site && <a href={site}>Всички имоти</a>}
            {tel && <a href={`tel:${tel}`}>{phone}</a>}
          </p>
        </div>
        <a className="pp-made" href="/?utm_source=agency_page&utm_medium=referral" rel="noopener">
          Създадено с Огледом
        </a>
      </div>
    </footer>
  );
}
