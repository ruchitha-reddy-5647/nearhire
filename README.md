# NearHire

Find nearby labourers and skilled workers and book them by time slot, at a wage you offer.

**Live demo:** https://nearhire-demo.netlify.app

## The problem
Daily-wage and skilled workers (electricians, plumbers, cooks, cleaners, masons…) mostly find work through middlemen and word of mouth. Customers can't easily see who is nearby, free at the time they need, and within their budget.

## What NearHire does
**For customers**
- Search workers near you by sector, skill, maximum hourly wage and distance
- Pick a date and time slot (morning / afternoon / evening) and see only workers who are free
- Send a booking request with your own wage offer and notes
- Track bookings live: waiting, confirmed, declined, cancelled

**For workers**
- Create a profile: sector, skills, expected wage, experience, languages, work location
- Get booking requests instantly and accept or decline them
- See upcoming confirmed jobs and confirmed earnings

## How it works
| Part | Technology |
|---|---|
| Front end | Plain HTML, CSS and JavaScript (no build step), mobile-friendly |
| Database and login | [Supabase](https://supabase.com) (PostgreSQL + email/password auth) |
| Live updates | Supabase Realtime: workers see new requests instantly |
| Hosting | Netlify |

Highlights:
- **No double booking:** a unique index in the database allows only one active booking per worker per slot.
- **Privacy:** row-level security means users only see their own bookings.
- **Nearby search:** distance from the customer's GPS location using the haversine formula.

## Project structure
```
app/
  index.html            page layout and styles
  app.js                all app logic (commented, in numbered sections)
  config.js             Supabase project URL and public key
  setup.sql             creates tables, security rules and sample workers
  fix-permissions.sql   table permissions for newer Supabase projects
prototype/              first clickable prototype (demo data only)
```

## Run it yourself
1. Create a free project at supabase.com.
2. In Supabase → SQL Editor, run `app/setup.sql`, then `app/fix-permissions.sql`.
3. In Authentication → Sign In / Providers → Email, turn off "Confirm email".
4. Put your Project URL and publishable (anon) key in `app/config.js`.
5. Open `app/index.html` in a browser, or drag the `app` folder onto https://app.netlify.com/drop.

Leave `config.js` empty to run in **demo mode** (data stays in your browser, with ready-made demo logins).

## Roadmap
- Wage negotiation (counter-offers)
- Job completion with ratings and reviews
- Telugu / Hindi interface
- Worker availability calendar
- Payments held until the job is done, and worker ID verification
