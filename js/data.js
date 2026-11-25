/* =========================================================
   Data layer – reads public views from Supabase over REST.
   Falls back to clearly-flagged SAMPLE data when Supabase
   isn't configured, so the page can be previewed.

   Expected view shapes (see supabase/web_views.sql):

   web_upcoming_sessions
     id, code, venue_key, starts_at (timestamptz), ends_at,
     price_pence, capacity, booked, spaces_left, sumup_url,
     sumup_product_name,
     status ('open' | 'full' | 'cancelled')

   web_golden_beards_last10
     player_name, first_places, second_places, third_places, matches_played

   web_top_pairs_last5
     match_id, match_date, venue_key, position (1-3),
     pair_name, net_score, overs
   ========================================================= */
(function () {
  const cfg = window.BEARDY_CONFIG;
  const live = Boolean(cfg.supabase.url && cfg.supabase.anonKey);

  async function query(view, params) {
    const url = `${cfg.supabase.url.replace(/\/$/, '')}/rest/v1/${view}?${params}`;
    const res = await fetch(url, {
      headers: { apikey: cfg.supabase.anonKey, Authorization: `Bearer ${cfg.supabase.anonKey}` }
    });
    if (!res.ok) throw new Error(`${view}: ${res.status}`);
    return res.json();
  }

  /* ---------- sample data (preview only) ---------- */
  function nextWeekday(from, weekday, weeksAhead, h, m) {
    const d = new Date(from);
    d.setHours(h, m, 0, 0);
    const add = (weekday - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + add + 7 * weeksAhead);
    return d;
  }
  function sampleSessions() {
    const now = new Date();
    const out = [];
    for (let w = 0; w < 4; w++) {
      const wed = nextWeekday(now, 3, w, 19, 5);
      const fri = nextWeekday(now, 5, w, 17, 50);
      out.push({ id: `wm${w}`, code: `WM-S${w}`, venue_key: 'wimbledon', starts_at: wed.toISOString(),
        ends_at: new Date(wed.getTime() + 70 * 60000).toISOString(), price_pence: 1050, capacity: 12,
        booked: [9, 4, 2, 0][w], spaces_left: [3, 8, 10, 12][w], sumup_url: null, status: 'open' });
      out.push({ id: `td${w}`, code: `TD-S${w}`, venue_key: 'thames_ditton', starts_at: fri.toISOString(),
        ends_at: new Date(fri.getTime() + 70 * 60000).toISOString(), price_pence: 975, capacity: 12,
        booked: [12, 7, 3, 1][w], spaces_left: [0, 5, 9, 11][w], sumup_url: null, status: w === 0 ? 'full' : 'open' });
    }
    return out.sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  }
  const SAMPLE = {
    goldenBeards: [
      { player_name: 'Sam P',    first_places: 4, second_places: 2, third_places: 1, matches_played: 8 },
      { player_name: 'Priya K',  first_places: 3, second_places: 3, third_places: 0, matches_played: 7 },
      { player_name: 'Tom R',    first_places: 3, second_places: 1, third_places: 2, matches_played: 9 },
      { player_name: 'Jules B',  first_places: 2, second_places: 2, third_places: 1, matches_played: 6 },
      { player_name: 'Marcus D', first_places: 2, second_places: 1, third_places: 2, matches_played: 5 },
      { player_name: 'Ollie W',  first_places: 2, second_places: 0, third_places: 3, matches_played: 8 }
    ],
    topPairs: (function () {
      const pairs = [['Sam P & Jules B', 52], ['Priya K & Ollie W', 47], ['Tom R & Marcus D', 41]];
      const rows = [];
      for (let m = 0; m < 5; m++) {
        const d = new Date(); d.setDate(d.getDate() - (m * 3 + 2));
        pairs.forEach((p, i) => rows.push({
          match_id: `m${m}`, match_date: d.toISOString().slice(0, 10),
          venue_key: m % 2 ? 'wimbledon' : 'thames_ditton', position: i + 1,
          pair_name: p[0], net_score: p[1] - m * 2 - i, overs: 4 }));
      }
      return rows;
    })(),
  };

  async function getSessions() {
    if (!live) return { rows: sampleSessions(), sample: true };
    const nowIso = new Date().toISOString();
    const rows = await query(cfg.supabase.views.sessions,
      `select=*&starts_at=gte.${encodeURIComponent(nowIso)}&status=neq.cancelled&order=starts_at.asc&limit=40`);
    return { rows, sample: false };
  }

  async function getStats() {
    if (!live) return { ...SAMPLE, sample: true };
    const v = cfg.supabase.views;
    const [goldenBeards, topPairs] = await Promise.all([
      query(v.goldenBeards, 'select=*&order=first_places.desc,second_places.desc,third_places.desc&limit=5'),
      query(v.topPairs, 'select=*&order=match_date.desc,position.asc&limit=15')
    ]);
    return { goldenBeards, topPairs, sample: false };
  }

  window.BeardyData = { live, getSessions, getStats };
})();
