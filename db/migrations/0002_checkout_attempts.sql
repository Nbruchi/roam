-- 0002 · Checkout attempts (plan 15, step 9). One Pay tap = one attempt id from the app, so a
-- retried request after a lost response finds the same checkout instead of making a second hold.

alter table checkouts add column attempt_id uuid;

create unique index checkouts_user_attempt_idx on checkouts (user_id, attempt_id) where attempt_id is not null;
