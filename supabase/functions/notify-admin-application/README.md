## `notify-admin-application` Edge Function

Sends an HTML email notification via **Resend** from and to `admin@lumbinitechnologies.com` whenever a user submits a job or internship application.

### 1) Run the SQL migration
Run `supabase/jobs-schema.sql` in the Supabase SQL Editor.

### 2) Configure secrets
In Supabase Dashboard → Edge Functions → Secrets (or via CLI):
- `RESEND_API_KEY` — API key from [resend.com](https://resend.com)
- `FROM_EMAIL` *(optional)* — defaults to `Lumbini Technologies <admin@lumbinitechnologies.com>`
- `ADMIN_NOTIFY_EMAIL` *(optional)* — defaults to `admin@lumbinitechnologies.com` (supports comma-separated addresses)
- `SITE_URL` *(optional)* — defaults to `https://www.lumbinitechnologies.com`

### 3) Deploy
```bash
supabase secrets set RESEND_API_KEY=re_your_key_here
supabase functions deploy notify-admin-application
supabase functions deploy send-contact-email
supabase functions deploy send-letter
```
