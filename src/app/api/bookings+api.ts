// GET /api/bookings. The signed-in guest's live bookings, newest check-in first: `{ bookings }`.

import type { BookingSummary, BookingsResponse } from "@/lib/booking/api";
import { requireSession } from "@/server/auth";
import { sql, withRetry } from "@/server/booking/db";

export async function GET(request: Request) {
  const userId = await requireSession(request);
  try {
    const rows = await withRetry(
      () => sql()`
        select id, stay_slug as stay, stay_title as "stayTitle",
          to_char(check_in, 'YYYY-MM-DD') as "checkIn", to_char(check_out, 'YYYY-MM-DD') as "checkOut",
          guests, total_cents as "totalCents", currency, status
        from bookings
        where user_id = ${userId} and status in ('capturing', 'confirmed')
        order by check_in desc
        limit 200`,
    );
    const body: BookingsResponse = { bookings: rows as BookingSummary[] };
    return Response.json(body, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error("[booking] bookings read failed", (error as Error).message);
    return Response.json({ error: "Trips are unavailable" }, { status: 502 });
  }
}
