// Server only (reads CLERK_SECRET_KEY). Import only from `+api` files.
// Every API route calls this before doing any work.

import { verifyToken } from "@clerk/backend";

const unauthorized = (reason: string) => Response.json({ error: "Unauthorized", reason }, { status: 401 });

/** The signed-in user's id, or throws a 401 Response (Expo returns a thrown Response as is). */
export async function requireSession(request: Request): Promise<string> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw unauthorized("missing token");
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    console.error("[auth] CLERK_SECRET_KEY isn't set");
    throw Response.json({ error: "Server misconfigured" }, { status: 500 });
  }
  try {
    const payload = await verifyToken(token, { secretKey });
    if (!payload.sub) throw new Error("no subject");
    return payload.sub;
  } catch (error) {
    if (process.env.NODE_ENV !== "production") console.warn("[auth] token rejected", (error as Error).message);
    throw unauthorized("invalid token");
  }
}
