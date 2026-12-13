/**
 * The product's name. In Cyrillic, so Bulgarians read "оглед" (a viewing) and English speakers don't read
 * "ogle". Latin letters only where they're required: the domain, email addresses, card statements.
 */
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Огледом";

/** The site's domain (e.g. ogledom.bg): the tag on English videos shows it instead of the name. */
export const APP_DOMAIN = (process.env.NEXT_PUBLIC_APP_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");

/** The tag at the end of free videos. */
export const madeWith = (lang: "bg" | "en") => (lang === "bg" ? `Създадено с ${APP_NAME}` : APP_DOMAIN || `Made with ${APP_NAME}`);
