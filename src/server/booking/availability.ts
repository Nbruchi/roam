// Server only. Which nights of a stay are taken: live bookings plus other guests' unexpired holds.

import type { PoolClient } from "@neondatabase/serverless";

import type { DateRange } from "@/lib/booking/api";

import { sql, withRetry } from "./db";
import { fail } from "./stay";

/** Taken ranges from today on, check-out exclusive. The caller's own holds don't count. */
export async function unavailableRanges(slug: string, userId: string): Promise<DateRange[]> {
  const rows = await withRetry(
    () => sql()`
      select to_char(check_in, 'YYYY-MM-DD') as start, to_char(check_out, 'YYYY-MM-DD') as "end"
      from bookings
      where stay_slug = ${slug} and status in ('capturing', 'confirmed') and check_out > current_date
      union all
      select to_char(check_in, 'YYYY-MM-DD'), to_char(check_out, 'YYYY-MM-DD')
      from checkouts
      where stay_slug = ${slug} and status = 'open' and expires_at > now()
        and user_id <> ${userId} and check_out > current_date
      order by 1`,
  );
  return rows as DateRange[];
}

/**
 * Who holds any night of [checkIn, checkOut): "mine" (the guest's own live booking), "other" (someone
 * else's booking or live hold), or undefined when the nights are free. The guest's own holds don't count.
 */
export async function takenBy(
  slug: string,
  checkIn: string,
  checkOut: string,
  userId: string,
  client?: PoolClient,
): Promise<"mine" | "other" | undefined> {
  const text = `
    select case when user_id = $4 then 'mine' else 'other' end as owner from bookings
    where stay_slug = $1 and status in ('capturing', 'confirmed')
      and daterange(check_in, check_out, '[)') && daterange($2::date, $3::date, '[)')
    union all
    select 'other' from checkouts
    where stay_slug = $1 and status = 'open' and expires_at > now() and user_id <> $4
      and daterange(check_in, check_out, '[)') && daterange($2::date, $3::date, '[)')
    order by owner
    limit 1`;
  const params = [slug, checkIn, checkOut, userId];
  const rows = client ? (await client.query(text, params)).rows : await withRetry(() => sql().query(text, params));
  return (rows[0] as { owner?: "mine" | "other" } | undefined)?.owner;
}

/** 409 `already_booked` for the guest's own booking, 409 `unavailable` for anyone else's. */
export function failIfTaken(owner: "mine" | "other" | undefined) {
  if (owner === "mine") fail(409, "already_booked");
  if (owner === "other") fail(409, "unavailable");
}
