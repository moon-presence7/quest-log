# Notifications backend
- `functions/notify/index.ts`: Supabase Edge Function (verify JWT off). Called every minute by pg_cron with an `x-cron-secret` header; signed-in users can also invoke it for a test push.
- Secrets (set in the Supabase dashboard, never committed): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`.
- Table `push_subs` (RLS: users manage their own rows) stores each device's push subscription, timezone and notification preferences.
