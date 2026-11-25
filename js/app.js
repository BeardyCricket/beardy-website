/* =========================================================
   Beardy Cricket – page rendering
   All dynamic text is set with textContent (no innerHTML from
   the database), so player names can't inject markup.
   ========================================================= */
(function () {
  const cfg = window.BEARDY_CONFIG;
  const $ = (s, root = document) => root.querySelector(s);

  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(String(c))));
    return n;
  }

  /* ---------- formatting ---------- */
  const TZ = 'Europe/London';
  const fmtDay = (d) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }).format(d);
  const fmtTime = (d) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ })
    .format(d).replace(/\s/g, '').toLowerCase();
  const fmtPrice = (p) => (p == null ? '' : `£${(p / 100).toFixed(2)}`);
  const venueOf = (s) => cfg.venues[s.venue_key] || { name: s.venue_key, venue: '', kind: '' };
  /* Book links, in order of preference:
     1. sumup_url stored on the session row (manual override)
     2. derived from the SumUp product name – SumUp builds product URLs by
        slugifying the name, e.g. "TD004 - Friday 9th October 5:50-7pm (Esher college - Thames Ditton)"
        → /product/td004-friday-9th-october-5-50-7pm-esher-college-thames-ditton
     3. the venue's SumUp category page */
  const slugify = (t) => String(t).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const storeBase = cfg.links.store.replace(/\/products.*$/, '');
  const bookUrl = (s) => s.sumup_url
    || (s.sumup_product_name ? `${storeBase}/product/${slugify(s.sumup_product_name)}` : null)
    || (cfg.venues[s.venue_key] || {}).storeUrl || cfg.links.store;
  const isFull = (s) => s.status === 'full' || (s.spaces_left != null && s.spaces_left <= 0);

  function spacesBadge(s) {
    if (isFull(s)) return el('span', { class: 'badge badge--full', text: 'Full' });
    if (s.spaces_left == null || s.spaces_left > cfg.showSpacesThreshold) return null;
    const low = s.spaces_left <= cfg.lowSpacesThreshold;
    return el('span', { class: `badge${low ? ' badge--low' : ''}`, text: `${s.spaces_left} space${s.spaces_left === 1 ? '' : 's'} left` });
  }

  /* ---------- sessions ---------- */
  let SESSIONS = [];
  let activeTab = 'all';

  function nextFor(key) {
    return SESSIONS.find((s) => s.venue_key === key && !isFull(s)) || SESSIONS.find((s) => s.venue_key === key);
  }

  function renderNextGames() {
    const box = $('#next-games');
    box.replaceChildren();
    ['wimbledon', 'thames_ditton'].forEach((key) => {
      const s = nextFor(key);
      const v = cfg.venues[key];
      if (!s) return;
      const start = new Date(s.starts_at);
      const left = isFull(s) ? 'Full, try the next one' : (s.spaces_left != null && s.spaces_left <= cfg.showSpacesThreshold ? `${s.spaces_left} left` : '');
      box.append(el('a', { class: 'next-card', href: bookUrl(s), rel: 'noopener' },
        el('span', {},
          el('span', { class: 'next-card__label', text: `Next game · ${v.name}` }), el('br'),
          el('span', { class: 'next-card__title', text: `${fmtDay(start)} · ${fmtTime(start)}` }), el('br'),
          el('span', { class: 'next-card__meta', text: [v.venue, fmtPrice(s.price_pence), left].filter(Boolean).join(' · ') })),
        el('span', { class: 'next-card__go', 'aria-hidden': 'true', text: '→' })));
    });

    // Mobile sticky bar: soonest bookable game
    const soonest = SESSIONS.find((s) => !isFull(s));
    const bar = $('#book-bar-text');
    if (soonest && bar) {
      const d = new Date(soonest.starts_at);
      bar.replaceChildren(el('strong', { text: `${fmtDay(d)} · ${venueOf(soonest).name}` }),
        el('span', { text: `${fmtTime(d)} · ${fmtPrice(soonest.price_pence)} · no kit needed` }));
    }
  }

  function renderTabs() {
    const tabs = $('#session-tabs');
    tabs.replaceChildren();
    const defs = [{ key: 'all', label: 'All dates' }].concat(cfg.venueOrder.map((k) => ({
      key: k, label: `${cfg.venues[k].day.replace(/s$/, '')} · ${cfg.venues[k].name}` })));
    defs.forEach((t) => {
      const b = el('button', { class: 'tab', type: 'button', role: 'tab', 'aria-selected': String(t.key === activeTab), text: t.label });
      b.addEventListener('click', () => { activeTab = t.key; renderTabs(); renderSessions(); });
      tabs.append(b);
    });
  }

  function renderSessions() {
    const list = $('#sessions');
    list.replaceChildren();
    const rows = (activeTab === 'all' ? SESSIONS : SESSIONS.filter((s) => s.venue_key === activeTab)).slice(0, 6);

    if (!rows.length) {
      const v = cfg.venues[activeTab];
      if (v && v.kind === 'Outdoors') {
        list.append(notifyCard(v));
      } else {
        list.append(el('div', { class: 'empty' },
          el('p', { text: 'New dates are on their way. ' }),
          el('a', { href: '#join', text: 'Get them by email →' })));
      }
      list.classList.remove('sessions');
      return;
    }
    list.classList.add('sessions');
    rows.forEach((s) => {
      const v = venueOf(s);
      const d = new Date(s.starts_at);
      const end = s.ends_at ? `-${fmtTime(new Date(s.ends_at))}` : '';
      const full = isFull(s);
      list.append(el('article', { class: 'session' },
        el('div', { class: 'session__top' }, el('span', { class: 'session__kind', text: v.kind }), spacesBadge(s)),
        el('div', { class: 'session__date', text: fmtDay(d) }),
        el('div', { class: 'session__where' }, `${v.venue}, ${v.name}`, el('br'), `${fmtTime(d)}${end}`),
        el('div', { class: 'session__foot' },
          el('span', { class: 'session__price', text: fmtPrice(s.price_pence) }),
          el('a', { class: 'btn btn--primary btn--sm', href: bookUrl(s), rel: 'noopener',
            'aria-disabled': full ? 'true' : null, 'aria-label': `Book ${fmtDay(d)} at ${v.name}`,
            text: full ? 'Full' : 'Book' }))));
    });
  }

  function notifyCard(v) {
    return el('div', { class: 'notify-card' },
      el('div', {},
        el('h3', { text: `Outdoor ${v.name} is ${v.season ? v.season.toLowerCase() : 'coming back'}` }),
        el('p', { text: `${v.day} at ${v.venue}. Get first dibs when dates go live, or play indoors this winter.` })),
      (() => {
        const f = el('form', { class: 'form', 'data-mailchimp': '' },
          el('input', { type: 'hidden', name: 'LOCATION', value: v.name }),
          el('div', { class: 'notify-form' },
            el('label', { class: 'visually-hidden', for: 'notify-email', text: 'Email' }),
            el('input', { id: 'notify-email', type: 'email', name: 'EMAIL', placeholder: 'Your email', required: true, autocomplete: 'email' }),
            el('button', { class: 'btn btn--primary', type: 'submit', text: 'Notify me' })),
          el('p', { class: 'form__msg', 'aria-live': 'polite' }));
        return f;
      })());
  }

  /* ---------- stats ---------- */
  function board(rows, rankFn, valFn, subFn) {
    return el('ol', { class: 'board' }, rows.map((r, i) => el('li', {},
      el('span', { class: 'rank', text: rankFn ? rankFn(r, i) : String(i + 1) }),
      el('span', {}, r.player_name, subFn ? el('br') : null, subFn ? el('span', { class: 'sub', text: subFn(r) }) : null),
      el('span', { class: 'val', text: valFn(r) }))));
  }

  function renderStats(data) {
    $('#gb-board').replaceChildren(board(data.goldenBeards, null,
      (r) => String(r.first_places),
      (r) => [
        r.second_places ? `2nd×${r.second_places}` : '',
        r.third_places  ? `3rd×${r.third_places}`  : '',
        `${r.matches_played} game${r.matches_played === 1 ? '' : 's'}`
      ].filter(Boolean).join(' · ')));

    // Top 3 pairs, grouped by match (latest 5 matches)
    const byMatch = new Map();
    data.topPairs.forEach((r) => {
      if (!byMatch.has(r.match_id)) byMatch.set(r.match_id, { date: r.match_date, venue_key: r.venue_key, pairs: [] });
      byMatch.get(r.match_id).pairs.push(r);
    });
    const medals = ['1st', '2nd', '3rd'];
    $('#pairs').replaceChildren(...[...byMatch.values()].slice(0, 5).map((m) => el('div', { class: 'match' },
      el('div', { class: 'match__head' },
        el('span', { text: fmtDay(new Date(`${m.date}T12:00:00`)) }),
        el('span', { text: (cfg.venues[m.venue_key] || {}).name || '' })),
      el('ol', {}, m.pairs.sort((a, b) => a.position - b.position).slice(0, 3).map((p) => el('li', {},
        el('span', {}, el('span', { class: 'medal', text: medals[p.position - 1] || p.position }), p.pair_name),
        el('strong', { text: `${p.net_score > 0 ? '+' : ''}${p.net_score}` })))))));

    if (data.sample) document.querySelectorAll('[data-sample-flag]').forEach((n) => { n.hidden = false; });
  }

  /* ---------- static bits wired from config ---------- */
  function wireLinks() {
    document.querySelectorAll('[data-link]').forEach((a) => {
      const url = cfg.links[a.dataset.link];
      if (!url) {
        if (a.dataset.fallback) a.href = a.dataset.fallback; else a.remove();
        return;
      }
      a.href = a.dataset.link === 'email' ? `mailto:${url}` : url;
    });
    document.querySelectorAll('[data-price="statsForBalls"]').forEach((n) => { n.textContent = cfg.statsForBallsPrice; });
    const y = $('#year'); if (y) y.textContent = new Date().getFullYear();
  }

  function wireNav() {
    const btn = $('.nav-toggle'), nav = $('#site-nav');
    btn.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); } });
  }

  function wireVenueTabs() {
    document.querySelectorAll('[data-venue-tab]').forEach((a) => a.addEventListener('click', () => {
      activeTab = a.dataset.venueTab; renderTabs(); renderSessions();
    }));
  }

  function wireVideo() {
    const holder = $('#explainer');
    const btn = holder && holder.querySelector('button');
    if (!btn) return;
    btn.style.backgroundImage = `url(https://i.ytimg.com/vi/${cfg.explainerVideoId}/hqdefault.jpg)`;
    btn.addEventListener('click', () => {
      window.open(`https://www.youtube.com/watch?v=${cfg.explainerVideoId}`, '_blank', 'noopener');
    });
  }

  /* ---------- sign-up popup ---------- */
  function wirePopup() {
    const overlay = document.getElementById('mc-popup');
    const tab     = document.getElementById('mc-popup-tab');
    if (!overlay) return;
    if (localStorage.getItem('bc_popup_done')) return; // signed up — hide everything

    function dismiss() {
      overlay.hidden = true;
      if (tab) tab.hidden = false; // minimise to tab
    }

    function done() {
      localStorage.setItem('bc_popup_done', '1');
      overlay.hidden = true;
      if (tab) tab.hidden = true;
    }

    function open() {
      if (tab) tab.hidden = true;
      overlay.hidden = false;
    }

    document.getElementById('mc-popup-close').addEventListener('click', dismiss);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) dismiss(); });
    if (tab) tab.addEventListener('click', open);

    // Auto-close 2 s after successful Mailchimp submission
    const msg = overlay.querySelector('.form__msg');
    if (msg) new MutationObserver(() => {
      if (msg.textContent.includes('Nice one')) setTimeout(done, 2000);
    }).observe(msg, { childList: true, subtree: true, characterData: true });

    setTimeout(() => { overlay.hidden = false; }, 12000); // 12 s delay
  }

  /* ---------- boot ---------- */
  async function init() {
    wireLinks(); wireNav(); wireVideo(); wireVenueTabs(); wirePopup();
    renderTabs();

    try {
      const { rows } = await window.BeardyData.getSessions();
      SESSIONS = rows.filter((s) => new Date(s.starts_at) > new Date());
    } catch (e) {
      console.warn('Sessions unavailable – falling back to SumUp links', e);
      SESSIONS = [];
    }
    renderNextGames();
    renderSessions();
    const freshEl = $('#spaces-freshness');
    if (freshEl) {
      // Make runs every 2 hours; display slots are 9am, 11am, 1pm … 11pm London time.
      // Find the last slot that has already passed.
      const slots = [9, 11, 13, 15, 17, 19, 21, 23];
      const londonH = parseInt(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: TZ }).format(new Date()), 10);
      let last = slots[slots.length - 1]; // default: 11pm (yesterday's last run)
      for (const s of slots) { if (s <= londonH) last = s; }
      const h12 = last > 12 ? last - 12 : last;
      const label = `${h12}${last >= 12 ? 'pm' : 'am'}`;
      freshEl.textContent = `Availability at each session was last updated at ${label} · refreshes every 2 hours`;
    }

    try {
      renderStats(await window.BeardyData.getStats());
    } catch (e) {
      console.warn('Stats unavailable – hiding section', e);
      const s = $('#leaderboards'); if (s) s.hidden = true;
    }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
