# Beardy Cricket website – handoff for Claude Code

This is a **first-draft static site** (plain HTML/CSS/JS, no build step) for beardycricket.com.
It already works as a page. It shows **sample data** until Supabase is connected, and a
"Sample data" tag appears on the leaderboards until then.

Put this folder next to the scorer app, then ask Claude Code to work through the tasks
below. Paste this prompt to start:

> Read HANDOFF.md in beardy-website/. Then look at the scorer app's Supabase schema and
> code in this repo. Work through the tasks in order, and ask me before changing any
> existing tables or anything in the scorer app.

---

## What's here

```
beardy-website/
  index.html            the homepage
  css/styles.css        brand styles (colours sampled from the logo)
  js/config.js          ALL settings: Supabase, Mailchimp, links, venues  ← start here
  js/data.js            reads 5 public Supabase views; sample data if not configured
  js/app.js             renders next games, booking list, leaderboards
  js/mailchimp.js       Mailchimp sign-up with no page reload (JSONP)
  supabase/web_views.sql  sessions table + the 5 views (stats parts use ASSUMED names)
  assets/               official logo files (colour + white)
```

## Tasks for Claude Code

### 1. Map the stats views to the real scorer schema
`supabase/web_views.sql` guesses the table names (`matches`, `pair_results`, `pairs`,
`players`, `batting`, `bowling`). Rewrite those parts against the real schema, but
**keep each view's output columns exactly as they are now**.
- **Golden Beard table:** count golden beards, which go to the **winning pair** of each match, over the
  last 10 matches, across all venues.
- **Top pairs:** the top 3 pairs for each of the last 5 matches, with their net score.
- Reuse the scorer's existing seeding and name corrections (Domi→Dom etc.), and leave
  out matches already marked as unreliable (30 April).
- **Privacy:** players' names will be public. Use first name plus initial, and add a
  `show_on_website` opt-out on players.

### 2. Sessions and spaces left
- Create the `sessions` table (in the SQL).
- Build a small **"add a term"** tool in the scorer admin. It takes a venue, weekday,
  start time, date range and dates to skip (school half term), then creates the rows
  and their codes (TD012…).
- It also produces the **SumUp product name** for each session in a fixed format. Tom
  copies those names into SumUp when he creates the products. The site turns that name
  into the product link itself (see task 3).
- **Spaces left** = capacity − paid bookings. This depends on the SumUp → Supabase sync
  (roadmap Stage 1).
  - Point `web_upcoming_sessions` at the real bookings table.
  - Match each booking to a session by product name or session code.
  - Leave refunds out of the count.
  - Until the sync exists, return nulls; the badges just hide.
- Past sessions drop off the site automatically, because the view only returns future
  dates.

### 3. Book buttons go to the exact match
Each Book link uses the first of these that exists:
1. `sessions.sumup_url`, a manual override.
2. A link built from `sessions.sumup_product_name`. SumUp makes product URLs by
   slugifying the name. This was checked against a live product:
   `TD004 - Friday 9th October 5:50-7pm (Esher college - Thames Ditton)` becomes
   `/product/td004-friday-9th-october-5-50-7pm-esher-college-thames-ditton`.
3. The venue's SumUp category page.

**Test:** create two new products and confirm the links the site builds open the right
pages. Two products with identical names may get suffixed URLs, so keep names unique;
the session code at the start does that.

### 4. Mailchimp
- In Mailchimp, go to Audience → Signup forms → Embedded forms. Copy the form `action`
  URL and the `b_…` honeypot field name into `config.js`.
- Create merge fields `LOCATION` (text, since the new-area form lets people type any
  place) and `CAPTAIN` (text), or change the tags in `config.js` to match existing ones.
- There are two forms on one list: "keep up to date" (venue dropdown) and "Bring Beardy
  to your area" (free-text place plus a captain tick box). To filter new-area sign-ups
  easily, create a Mailchimp tag and put its ID in `config.mailchimp.tags.new_area`.
  Check that the embedded form endpoint accepts the `tags` field; if it doesn't, filter
  on LOCATION instead.
- Test with a real address. Mailchimp sends its own confirmation email if double opt-in
  is on.
- When the move to Brevo happens (Stage 2), only `js/mailchimp.js` needs replacing.

### 5. Supabase keys and security
- Put the project URL and **anon** key into `config.js`. Never use the service key.
- Confirm the anon role can only read the five `web_*` views. It must not be able to
  read any base table, especially anything holding emails or payment data.
- If the scorer app already uses the anon role, review its RLS policies first.

### 6. Hosting
The scorer is on GitHub Pages, and this site can be too: same account, a new repo or a
`/site` folder. Then move the beardycricket.com DNS from the current site builder.

Before switching, keep the old URLs working with redirects or matching pages:
- `/faqs/`, `/how-it-works/`, `/contact/`, `/honours-board/` → the matching sections
  on the new homepage
- `/playing-stats/` → the stats login
- `/bring-beardy-to-your-town/` → `#new-area`

### 7. Nice-to-haves (after go-live)
- Add `SportsEvent` structured data (JSON-LD) built from the upcoming sessions, so the
  dates can show up in Google.
- Make the hero photo responsive (WebP), and compress the logo PNGs, which are about
  100–500 KB each.
- Add simple analytics, e.g. Plausible or GA4, with events for clicks on Book,
  newsletter sign-ups and stats log-ins.

## Content Tom needs to supply before go-live
- [ ] A real hero photo (`assets/hero.jpg`), and replace the placeholder in index.html
- [ ] Contact email and Instagram link (`config.js`; they stay hidden while empty)
- [ ] Confirm the Stats for Balls price (`config.js`; it's £6 in SumUp at the time of
      drafting)
- [ ] Confirm the venue start times and prices shown on the static venue cards and FAQ
- [ ] Optional: two or three short player quotes for a testimonials row

## Brand
- Colours: green `#184D38`, ball red `#B8322A`, beard brown `#8B4A1C`, cream `#F4E5CA`,
  olive `#A8B36A`
- Fonts: Baloo Chettan 2 for headings, Montserrat for body text (Google Fonts)
- Logos: `assets/mark-colour.png` and `assets/wordmark-colour.png` for light
  backgrounds; `assets/*-white.png` for dark backgrounds; `assets/logo-full.png` for
  social sharing
