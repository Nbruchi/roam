import type { AmenityKey, HighlightKey } from "@/data/amenities";
import type { PropertyType } from "@/data/stay-types";

/** A Sanity image as the queries project it. `photoUrl` (image.ts) turns it into a sized URL. */
export type SanityPhoto = {
  alt?: string;
  asset: { url: string; metadata?: { lqip?: string } };
  /** Set by editors in Studio. Only the focal point is applied; a crop rectangle isn't. */
  hotspot?: { x: number; y: number; height: number; width: number };
};

/** What cards and result rows need. `id` is the slug, so routes and saved stays use it. */
export type StayCard = {
  id: string;
  title: string;
  type: PropertyType;
  city: string;
  state: string;
  pricePerNight: number;
  rating: number;
  reviewCount: number;
  highlights: HighlightKey[];
  photo: SanityPhoto | null;
};

export type StayDetail = StayCard & {
  maxGuests: number;
  petsAllowed: boolean;
  amenities: AmenityKey[];
  description: string;
  photos: SanityPhoto[];
};
