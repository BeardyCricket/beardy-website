/* =========================================================
   Beardy Cricket – site configuration
   Everything you might need to change lives here.
   Items marked TODO need filling in before go-live.
   ========================================================= */
window.BEARDY_CONFIG = {
  /* --- Supabase (read-only, public anon key) ---------------
     Leave url/anonKey empty and the site shows SAMPLE data so
     the design can be previewed. The anon key is safe to ship
     ONLY if the web_* views below are the only things the anon
     role can read (see HANDOFF.md → Security). */
  supabase: {
    url: 'https://gdhqqcqzshvomnyfhsya.supabase.co',
    anonKey: 'sb_publishable_tYpM6ALOCT5Y39VjoKpSOw_QdL-K4Kv',
    views: {
      sessions: 'web_upcoming_sessions',
      goldenBeards: 'web_golden_beards_last10',
      topPairs: 'web_top_pairs_last5'
    }
  },

  /* --- Mailchimp ------------------------------------------
     Paste the form "action" URL from Mailchimp → Audience →
     Signup forms → Embedded forms. It looks like:
     https://beardycricket.us21.list-manage.com/subscribe/post?u=XXXX&id=YYYY
     The site converts it to the JSONP endpoint so people stay on the page. */
  mailchimp: {
    action: 'https://beardycricket.us1.list-manage.com/subscribe/post?u=a6569cdbc755f33b9eace28dc&id=11bfd4e8ec&f_id=00c0c4e0f0',
    honeypot: 'b_a6569cdbc755f33b9eace28dc_11bfd4e8ec',
    locationField: 'LOCATION',
    captainField: 'CAPTAIN',
    // Optional: Mailchimp tag IDs (numbers) so new-area sign-ups are easy to filter.
    // Find the ID in the embedded form code for a tag, or leave empty.
    tags: { new_area: '' }
  },

  /* --- Links ----------------------------------------------- */
  links: {
    store: 'https://beardy-cricket.sumupstore.com/products',
    statsLogin: 'https://scorer.beardycricket.com/stats.html',
    statsForBalls: 'https://beardy-cricket.sumupstore.com/product/stats-for-balls',
    instagram: '',   // TODO leave empty to hide
    email: ''        // TODO e.g. 'hello@beardycricket.com' – leave empty to hide
  },

  /* Price shown for Stats for Balls – keep in step with SumUp. */
  statsForBallsPrice: '£6', // TODO confirm (£6 in SumUp at time of draft)

  /* --- Venues ----------------------------------------------
     key must match sessions.venue_key in Supabase.
     storeUrl = fallback SumUp category used if a session has no sumup_url. */
  venues: {
    wimbledon: {
      name: 'Wimbledon',
      venue: 'Wimbledon College',
      day: 'Wednesdays',
      kind: 'Indoors',
      startsFrom: '7:05pm',
      priceFrom: '£10.50',
      travel: 'Free parking on site. Walkable from Wimbledon and Raynes Park stations.',
      mapsUrl: 'https://maps.google.com/?q=Wimbledon+College+Edge+Hill+SW19',
      storeUrl: 'https://beardy-cricket.sumupstore.com/products?category=7e0901f6-bc38-4ed2-bbad-ff9ebb6fbbfb'
    },
    thames_ditton: {
      name: 'Thames Ditton',
      venue: 'Esher College',
      day: 'Fridays',
      kind: 'Indoors',
      startsFrom: '5:50pm',
      priceFrom: '£9.75',
      travel: 'Free parking on site. 5 minutes’ walk from Thames Ditton station.',
      mapsUrl: 'https://maps.google.com/?q=Esher+College+Thames+Ditton',
      storeUrl: 'https://beardy-cricket.sumupstore.com/products?category=ff7f2ec6-96c3-4818-8316-e0c7ceee5a8e'
    },
    kingston: {
      name: 'Kingston',
      venue: 'Fairfield Recreation Ground',
      day: 'Thursdays',
      kind: 'Outdoors',
      startsFrom: 'summer evenings',
      priceFrom: '',
      season: 'Back in April',
      travel: 'Right in the centre of Kingston. On-street parking.',
      mapsUrl: 'https://maps.google.com/?q=Fairfield+Recreation+Ground+Kingston',
      storeUrl: 'https://beardy-cricket.sumupstore.com/products?category=93e03520-16a1-4b71-bf0e-c22b0fa09c56'
    }
  },

  /* Order venues appear in "Next game" cards and tabs */
  venueOrder: ['wimbledon', 'thames_ditton', 'kingston'],

  /* Spaces-left badge only shown at or below this number (avoids "12 left" discouraging urgency) */
  showSpacesThreshold: 4,
  /* Badge turns red at or below this number */
  lowSpacesThreshold: 2,

  /* YouTube explainer (loaded only on click, via youtube-nocookie) */
  explainerVideoId: 'qXQxmbVf1Qs'
};
