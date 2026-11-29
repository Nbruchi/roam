import type { SanityPhoto } from "./types";

const fraction = (n: number) => Math.min(1, Math.max(0, n)).toFixed(3);

/**
 * A sized, cropped Sanity image URL (WebP/AVIF where supported). When an editor set a hotspot in
 * Studio the crop centers on it; a crop rectangle isn't applied, only the focal point.
 */
export function photoUrl(photo: SanityPhoto, width: number, height: number): string {
  const focal = photo.hotspot
    ? `&crop=focalpoint&fp-x=${fraction(photo.hotspot.x)}&fp-y=${fraction(photo.hotspot.y)}`
    : "";
  return `${photo.asset.url}?w=${width}&h=${height}&fit=crop${focal}&auto=format&q=80`;
}
