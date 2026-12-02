// POST /api/quote. Checks the Clerk session, then prices `{ stay, checkIn, checkOut, guests }` from
// Sanity's live API and checks the nights are free. No writes. Response: `{ quote }`, or
// `{ error, reason }` with 400/404/409 (unavailable)/422 (a booking rule).

import type { QuoteResponse } from "@/lib/booking/api";
import { requireSession } from "@/server/auth";
import { failIfTaken, takenBy } from "@/server/booking/availability";
import { buildQuote, readJson, readStayRequest } from "@/server/booking/stay";

export async function POST(request: Request) {
  const userId = await requireSession(request);
  const { stay, request: stayRequest } = await readStayRequest(await readJson(request));
  failIfTaken(await takenBy(stay.slug, stayRequest.checkIn, stayRequest.checkOut, userId));
  const body: QuoteResponse = { quote: buildQuote(stay, stayRequest) };
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}
