// Booking data hooks on top of `useCachedQuery` (session cache in an external store).

import { useAuth } from "@clerk/expo";

import { useCachedQuery } from "@/lib/sanity/use-sanity-query";

import type { AvailabilityResponse, BookingsResponse } from "./api";
import { fetchAvailability, fetchBookings } from "./client";

export const availabilityKey = (stay: string) => `booking:availability:${stay}`;
export const BOOKINGS_KEY = "booking:trips";

/** The stay's taken nights. Refresh after a conflict. */
export function useAvailability(stay: string | undefined) {
  const { getToken } = useAuth();
  return useCachedQuery<AvailabilityResponse>(
    availabilityKey(stay ?? ""),
    (signal) => fetchAvailability(stay ?? "", getToken, signal),
    { enabled: !!stay },
  );
}

/** The guest's live bookings, newest check-in first. */
export function useBookings() {
  const { getToken } = useAuth();
  return useCachedQuery<BookingsResponse>(BOOKINGS_KEY, (signal) => fetchBookings(getToken, signal));
}
