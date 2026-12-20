-- Read paths that missed their index (scale test 2026-12-07, mixed read load).
--
-- 1. Customer search under RLS. `withTenant` runs as tmbilling_app, and Postgres will not use a
-- non-leakproof operator (ILIKE) as an index condition ahead of the row-security qual, so
-- 0582's business-scoped trigram index served only `business_id`: every search read the whole
-- business (11 s under load). This function runs the same match as the table owner, scoped to
-- the caller's organization by `app.org_id`, so the trigram index applies. EXECUTE gives every
-- call a plan for its own pattern. The expression must match 0582 and `customerSearchText()`.
create or replace function public.app_customer_search_ids(p_business uuid, p_pattern text, p_limit int)
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query execute
    'select c.id from public.customers c
      where c.organization_id = nullif(current_setting(''app.org_id'', true), '''')::uuid
        and c.business_id = $1
        and (coalesce(c.public_id, '''') || E''\x1f'' || coalesce(c.email, '''') || E''\x1f''
          || coalesce(c.first_name, '''') || E''\x1f'' || coalesce(c.last_name, '''') || E''\x1f''
          || coalesce(c.company, '''') || E''\x1f'' || coalesce(c.phone, '''')) ilike $2
      limit $3'
    using p_business, p_pattern, p_limit;
end
$$;
--> statement-breakpoint
revoke all on function public.app_customer_search_ids(uuid, text, int) from public;
--> statement-breakpoint
grant execute on function public.app_customer_search_ids(uuid, text, int) to tmbilling_app;
--> statement-breakpoint
-- 2. The plan of every subscription in a business (Business Home, nightly metrics): subscription_items
-- had no business_id index, so it read every organization's items. Ordered like the query
-- (`distinct on (subscription_id) … order by subscription_id, …, id`); price_id included.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS subscription_items_business_sub_idx
  ON subscription_items (business_id, subscription_id, id) INCLUDE (price_id);
--> statement-breakpoint
SET LOCAL lock_timeout TO DEFAULT;
