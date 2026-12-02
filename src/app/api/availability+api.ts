// GET /api/availability?stay=<slug>. Checks the Clerk session, then lists the stay's taken nights
// (live bookings and other guests' holds) as `{ unavailable: { start, end }[] }`, check-out exclusive.
// Dates only: no guest data leaves the server.

import type { AvailabilityResponse } from "@/lib/booking/api";
import { requireSession } from "@/server/auth";
import { unavailableRanges } from "@/server/booking/availability";
import { fail, parseSlug } from "@/server/booking/stay";

export async function GET(request: Request) {
  const userId = await requireSession(request);
  const slug = parseSlug(new URL(request.url).searchParams.get("stay"));
  if (!slug) fail(400, "invalid_body");
  try {
    const body: AvailabilityResponse = { unavailable: await unavailableRanges(slug, userId) };
    return Response.json(body, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error("[booking] availability failed", (error as Error).message);
    return Response.json({ error: "Availability is unavailable" }, { status: 502 });
  }
}
