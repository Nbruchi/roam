import type { SessionActivity, UserResource } from "@clerk/expo/types";

/** Longest home city the profile accepts ("San Francisco, CA" is 17). */
export const MAX_CITY = 60;

/** Clerk's profile image limit. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** The guest's home city from `unsafeMetadata.homeCity`, or undefined when unset or malformed. */
export function homeCity(user: UserResource | null | undefined) {
  const value = (user?.unsafeMetadata as { homeCity?: unknown } | undefined)?.homeCity;
  if (typeof value !== "string") return undefined;
  const city = value.trim();
  return city && city.length <= MAX_CITY ? city : undefined;
}

/** Empty is allowed (clears the city). */
export const validateCity = (v: string) =>
  v.trim().length <= MAX_CITY ? undefined : `Keep your city under ${MAX_CITY} characters.`;

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Android · Chrome", "iPhone", or "Roam app" when Clerk knows nothing about the device. */
export function deviceLabel(activity: SessionActivity | undefined) {
  if (!activity) return "Roam app";
  const parts = [activity.deviceType, activity.browserName].filter((p): p is string => !!p?.trim()).map(titleCase);
  if (parts.length) return parts.join(" · ");
  return activity.isMobile ? "Mobile device" : "Roam app";
}

/** "San Francisco, US" or undefined. */
export function deviceLocation(activity: SessionActivity | undefined) {
  const parts = [activity?.city, activity?.country].filter((p): p is string => !!p?.trim());
  return parts.length ? parts.join(", ") : undefined;
}

/** "Active now", "Active 5 min ago", "Active 3 h ago", "Active 2 days ago". */
export function lastActiveLabel(date: Date, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - date.getTime()) / 60_000));
  if (minutes < 2) return "Active now";
  if (minutes < 60) return `Active ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Active ${hours} h ago`;
  const days = Math.round(hours / 24);
  return `Active ${days} ${days === 1 ? "day" : "days"} ago`;
}
