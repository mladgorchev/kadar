/**
 * A person's photo for public pages (Профил → Снимка): Storage people/<userId>/photo.jpg, resized in the browser.
 * Their user metadata `photo` holds its version, so a new photo gets a new link. Shown on the agency page, the
 * agent's page and the property pages where they are the agent.
 */
export const photoPath = (userId: string) => `people/${userId}/photo.jpg`;
export const hasPhoto = (meta: Record<string, unknown> | null | undefined) => typeof meta?.photo === "string" && meta.photo.length > 0;
export const photoUrl = (userId: string, version = "") => `/api/people/${userId}/photo${version ? `?v=${version}` : ""}`;
/** The largest upload accepted (the browser sends a 600 px JPEG, usually 40–90 KB). */
export const PHOTO_MAX = 400_000;
