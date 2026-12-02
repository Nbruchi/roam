// GET /api/checkout/<id>. The owner's checkout state for the app's poll after payment:
// `{ state: "pending" | "confirmed" | "conflict" | "failed", bookingId? }`. Reconciles with Stripe,
// so a late or missed webhook can't strand a paid guest.

import { requireSession } from "@/server/auth";
import { checkoutState } from "@/server/booking/checkout";
import { fail } from "@/server/booking/stay";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(request: Request, { id }: Record<string, string>) {
  const userId = await requireSession(request);
  if (!UUID.test(id ?? "")) fail(404, "not_found");
  return Response.json(await checkoutState(id, userId), { headers: { "cache-control": "no-store" } });
}
