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
- Get booking requests instantly and accept, decline or **send a counter-offer**
- See upcoming work, total earnings, rating and reviews

**After a booking is confirmed**
- Both sides get **Call** and **WhatsApp** buttons (phone numbers stay private until then)
- The customer marks the job done and can optionally give a **1–5 star rating and review**, which updates the worker's rating

**Map and live tracking**
- A map shows nearby workers; the customer sets the job location by **typing an address or landmark** (e.g. "Flat 302, Sai Residency, near Cyber Towers"), using their **current location**, or tapping the map
- If the customer never places the pin, the written address is looked up before booking and shown for a quick check (Esri geocoding, with Photon and OpenStreetMap Nominatim as fallbacks)
- Workers get one-tap Google Maps directions to the job
- The worker taps "Start trip" and the customer watches them approach live along the real road route (OSRM), with road distance and arrival time

**Installable:** add NearHire to your phone's home screen like a normal app.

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
2. In Supabase → SQL Editor, run `app/setup.sql`, then `app/fix-permissions.sql`, then `app/upgrade-1.sql` and `app/upgrade-2.sql`.
3. In Authentication → Sign In / Providers → Email, turn off "Confirm email".
4. Put your Project URL and publishable (anon) key in `app/config.js`.
5. Open `app/index.html` in a browser, or drag the `app` folder onto https://app.netlify.com/drop.

Leave `config.js` empty to run in **demo mode** (data stays in your browser, with ready-made demo logins).

## Roadmap
- Telugu / Hindi interface
- Worker availability calendar
- Payments held until the job is done, and worker ID verification
