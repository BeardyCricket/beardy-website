/* =========================================================
   Mailchimp sign-up (no page reload).
   Uses Mailchimp's embedded-form JSONP endpoint, so no server
   or API key is needed. Any <form data-mailchimp> on the page
   is handled. Field names used:
     EMAIL, FNAME, and the merge tags set in config.mailchimp.
   When you move to Brevo (Stage 2), swap only this file.
   ========================================================= */
(function () {
  const mc = window.BEARDY_CONFIG.mailchimp;

  function jsonp(url) {
    return new Promise((resolve, reject) => {
      const cb = `bc_mc_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
      const s = document.createElement('script');
      const timer = setTimeout(() => { cleanup(); reject(new Error('timeout')); }, 10000);
      function cleanup() { clearTimeout(timer); delete window[cb]; s.remove(); }
      window[cb] = (data) => { cleanup(); resolve(data); };
      s.src = `${url}&c=${cb}`;
      s.onerror = () => { cleanup(); reject(new Error('network')); };
      document.body.appendChild(s);
    });
  }

  function clean(msg) {
    const div = document.createElement('div');
    div.innerHTML = String(msg || '').replace(/^\d+\s*-\s*/, '');
    return div.textContent;
  }

  async function submit(form) {
    const out = form.querySelector('.form__msg');
    const say = (t) => { if (out) out.textContent = t; };
    if (!mc.action) { say('Sign-up isn’t connected yet (Mailchimp action URL missing in config.js).'); return; }

    const data = new FormData(form);
    const params = new URLSearchParams();
    params.set('EMAIL', (data.get('EMAIL') || '').trim());
    if (data.get('FNAME')) params.set('FNAME', data.get('FNAME').trim());
    if (data.get('LOCATION') && mc.locationField) params.set(mc.locationField, data.get('LOCATION'));
    if (mc.captainField && form.querySelector('[name="CAPTAIN"]')) params.set(mc.captainField, data.get('CAPTAIN') ? 'Yes' : 'No');
    // Optional Mailchimp tag per form, e.g. data-signup="new_area" → config.mailchimp.tags.new_area
    const tag = form.dataset.signup && mc.tags && mc.tags[form.dataset.signup];
    if (tag) params.set('tags', tag);
    if (mc.honeypot) params.set(mc.honeypot, '');

    const endpoint = mc.action.replace('/subscribe/post?', '/subscribe/post-json?');
    const btn = form.querySelector('button[type="submit"]');
    btn && (btn.disabled = true);
    say('Sending…');
    try {
      const res = await jsonp(`${endpoint}&${params.toString()}`);
      if (res.result === 'success') {
        form.reset();
        say('Nice one! Check your inbox to confirm.');
      } else {
        say(clean(res.msg) || 'Something went wrong. Please try again.');
      }
    } catch (e) {
      say('Couldn’t reach the sign-up service. Please try again in a moment.');
    } finally {
      btn && (btn.disabled = false);
    }
  }

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-mailchimp]');
    if (!form) return;
    e.preventDefault();
    submit(form);
  });
})();
