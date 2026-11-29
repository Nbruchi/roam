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
  cleaningFee: number;
  photos: SanityPhoto[];
  /** Null when the reference is missing. */
  host: StayHost | null;
  houseRules: HouseRules | null;
  cancellation: CancellationPolicy | null;
};

export type StayHost = {
  name: string;
  isSuperhost?: boolean;
  joinedYear?: number;
  bio?: string;
  photo: SanityPhoto | null;
};

/** Times are "HH:mm" strings as stored. */
export type HouseRules = {
  checkInTime?: string;
  checkOutTime?: string;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  smokingAllowed?: boolean;
  partiesAllowed?: boolean;
  additionalRules?: string[];
};

export type CancellationPolicy = {
  headline: string;
  summary: string;
  fullRefundDaysBefore: number;
  terms: string;
};

export type BookingSettings = { serviceFeePercent: number };

/** A Roam-wide policy, body shown word for word. */
export type RoamPolicy = { title: string; slug: string; body: string };

export type ProfileContent = {
  cancellation: { headline: string; summary: string } | null;
  policies: RoamPolicy[];
};
