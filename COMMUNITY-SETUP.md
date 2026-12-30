# EZ Crosshairs community gallery setup

The website is hosted on GitHub Pages. Supabase stores only submitted design codes, player aliases, optional historical weapon IDs, timestamps, moderation state, anonymous guest identities, and votes. The browser builds the previews and downloadable sprites.

## One-time Supabase configuration

1. Open your EZ-Crosshairs project dashboard. Go to **SQL Editor → New query**.
2. Paste the complete contents of `supabase/001_community_gallery.sql` and run it. This creates a private schema and three explicitly permissioned API functions. Run `supabase/003_extended_builder.sql` as well when updating an existing project; it enables new TFC2 designs without altering previous submissions. Run `supabase/004_restore_presets.sql` and then `supabase/005_multicolor.sql` to enable all restored presets and TFC3 multicolor codes. Then run `supabase/006_preset_paint.sql` to enable TFC4 painted presets, and `supabase/007_custom_paint.sql` for TFC5 painted builder designs. Finally run `supabase/008_universal_community.sql` to make new community designs universal (no weapon tag).
3. In **Authentication → Sign In / Providers**, enable **Anonymous sign-ins**. No visible account registration is required for the player. If the dashboard labels change, search its settings for Anonymous.
4. Ensure the Data API is enabled and `public` is an exposed schema. Keep automatic grants to new tables disabled. The setup script grants only the intended functions. Do not expose the `ez_private` schema.
5. In **Authentication → Rate Limits**, review the anonymous-user signup limit; a lower limit than the default is appropriate for this small community. Enable CAPTCHA before a heavily publicized launch (CAPTCHA requires a separate site key/secret and an integration in the client; it is not configured in this release).
6. Deploy the release files to GitHub Pages. The supplied project URL and publishable key are already set in `community.js`. Never add the database password, a secret API key, or service-role credentials to GitHub.

## Review submissions

The public gallery only shows approved designs. Player names are self-reported, not verified identities. New valid submissions are approved automatically. If you installed the earlier version, run `supabase/002_auto_publish.sql` to switch the existing project's default to automatic approval. Old pending submissions remain pending until you approve or reject them.

In the Supabase SQL Editor, find pending submissions using:

```sql
select id, nickname, weapon, share_code, created_at
from ez_private.crosshairs
where status = 'pending'
order by created_at;
```

Copy a share code into the EZ Crosshairs editor to inspect the design. Then approve a single reviewed entry using its UUID:

```sql
update ez_private.crosshairs
set status = 'approved'
where id = 'REPLACE-WITH-UUID' and status = 'pending';
```

Or reject an entry:

```sql
update ez_private.crosshairs
set status = 'rejected'
where id = 'REPLACE-WITH-UUID';
```

Approved entries appear after the gallery is refreshed. There is no public moderation endpoint. You can also use the dashboard's Table Editor, select the `ez_private` schema, and manually change the `status` field.

## Abuse controls and limitations

- The public API receives only approved designs; private submitter/voter IDs are not returned.
- The database validates TFC1–TFC5 share codes, nickname length and duplicate submissions. New submissions are universal; the same player cannot submit the same design again for a different weapon.
- Submitted names and designs appear immediately. The owner may remove inappropriate entries by marking them rejected. Each anonymous identity may submit at most three designs per hour and ten per day. Global limits help bound abuse.
- Voters can add or undo one vote per design. Clearing browser storage or using another anonymous identity can defeat browser-identity limits, so votes are informal and not verified unique people.
- Supabase's anonymous sign-in IP rate limits complement the database limits, but cannot stop all automated abuse. For stronger protection, add CAPTCHA before announcing the site publicly.
- The gallery requires an internet connection. The crosshair editor and local ZIP creation work without Supabase.
- The front end was tested using simulated API responses. A live database acceptance test should be performed after the SQL and anonymous sign-ins have been configured.
