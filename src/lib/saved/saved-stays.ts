// Plain TS (no React Native). Saved stays live in Clerk `unsafeMetadata.savedStays`: stay slugs,
// newest first. The client can write that field, so every read treats it as untrusted input.

/** Clerk caps metadata at 8 KB; 200 slugs (longest today is 33 characters) stay well under it. */
export const MAX_SAVED = 200;

/** Stay ids are Sanity slugs. */
export const SLUG_PATTERN = /^[a-z0-9-]{1,96}$/;

export const SAVED_FULL_MESSAGE = `You can save up to ${MAX_SAVED} stays. Remove one to save another.`;

/** Valid, unique slugs from metadata, newest first, at most MAX_SAVED. Anything else is dropped. */
export function parseSavedStays(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === "string" && SLUG_PATTERN.test(item)) seen.add(item);
    if (seen.size === MAX_SAVED) break;
  }
  return [...seen];
}

/** The signed-in guest's saved stays from their Clerk user. */
export function readSavedStays(user: { unsafeMetadata?: unknown } | null | undefined): string[] {
  const metadata = user?.unsafeMetadata as { savedStays?: unknown } | undefined;
  return parseSavedStays(metadata?.savedStays);
}

/** Adds `id` at the front or removes it. `refused` when saving would pass MAX_SAVED. */
export function toggleId(list: string[], id: string): { list: string[]; saved: boolean; refused?: true } {
  if (list.includes(id)) return { list: list.filter((x) => x !== id), saved: false };
  if (list.length >= MAX_SAVED) return { list, saved: false, refused: true };
  return { list: [id, ...list], saved: true };
}

/** `items` (keyed by `id`) in the order of `ids`; ids with no item are skipped. */
export function inSavedOrder<T extends { id: string }>(ids: string[], items: T[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}
