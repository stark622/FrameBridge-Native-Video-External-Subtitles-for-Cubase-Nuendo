// FrameBridge anonymous visit statistics: no cookies, no IP, no persistent identifier.
// Opt out in this browser: open any page with ?fb-notrack=1 (undo with ?fb-notrack=0).
(function () {
  var END = '/api/e';
  var q = location.search;

  var source = { id: '', url: '', source: '', campaign: '', placement: '', legacy: '' };
  try {
    var navigation = performance.getEntriesByType('navigation')[0];
    var timings = navigation && navigation.serverTiming;
    var entry = timings && Array.prototype.find.call(timings, function (item) { return item.name === 'fb-source'; });
    if (entry && /^[a-f0-9]{32}$/.test(entry.description)) source.id = entry.description;
    var params = new URLSearchParams(q);
    source.source = params.get('utm_source') || '';
    source.campaign = params.get('utm_campaign') || '';
    source.placement = params.get('utm_content') || '';
    source.legacy = params.get('s') || '';
    if (document.referrer) {
      var incoming = new URL(document.referrer);
      if (incoming.host !== location.host) {
        var publicQuery = new URLSearchParams();
        if (/^(www\.)?(kvraudio\.com|gearspace\.com)$/.test(incoming.hostname)) {
          ['t', 'p'].forEach(function (key) {
            var value = incoming.searchParams.get(key);
            if (value && /^\d{1,15}$/.test(value)) publicQuery.set(key, value);
          });
        }
        source.url = incoming.origin + incoming.pathname + (publicQuery.toString() ? '?' + publicQuery : '');
      }
    }
  } catch (e) {}
  function discardSource() {
    if (!source.id) return;
    try {
      fetch(END, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ discard: source.id }), keepalive: true }).catch(function () {});
    } catch (e) {}
  }
  try {
    if (/[?&]fb-notrack=1/.test(q)) localStorage.setItem('fb-notrack', '1');
    if (/[?&]fb-notrack=0/.test(q)) localStorage.removeItem('fb-notrack');
    if (localStorage.getItem('fb-notrack') === '1') { discardSource(); return; }
  } catch (e) {}

  var sid;
  try {
    sid = sessionStorage.getItem('fb-sid');
    if (!sid) { sid = Math.random().toString(36).slice(2, 14); sessionStorage.setItem('fb-sid', sid); }
  } catch (e) { sid = Math.random().toString(36).slice(2, 14); }

  var lang = document.documentElement.lang || '';
  var path = location.pathname;
  var queue = [];
  var timer = null;

  function send(final) {
    while (queue.length) {
      var payload = { s: sid, p: path, l: lang, e: queue.splice(0, 20) };
      if (payload.e.some(function (item) { return item[0] === 'pv'; })) payload.source = source;
      var body = JSON.stringify(payload);
      if (final && navigator.sendBeacon && navigator.sendBeacon('/api/e', new Blob([body], { type: 'application/json' }))) continue;
      try { fetch('/api/e', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }); } catch (e) {}
    }
  }
  function ev(name, val) {
    queue.push([name, val == null ? '' : String(val).slice(0, 120)]);
    if (!timer) timer = setTimeout(function () { timer = null; send(false); }, 1500);
  }
  window.fbTrack = ev; // the file check reports the kind of file and the result (never its name or contents)
  import("/playback.js?v=1").then(({ monitorPlayback }) => monitorPlayback((name, value, final) => {
    ev(name, value);
    if (final) send(true);
  })).catch(() => {});

  var ref = '';
  try { if (document.referrer) { var r = new URL(document.referrer); if (r.host !== location.host) ref = r.host; } } catch (e) {}
  ev('pv', ref);

  // a person moves the mouse, touches the screen, presses keys or turns the wheel; page renderers of search engines and
  // scanners do not. One "hi" per page load: such a visit counts as a person even from a VPN / server network or when short.
  var hiSent = false;
  function hi(e) {
    if (hiSent || !e.isTrusted) return;
    if (e.type === 'pointermove' && (e.pointerType !== 'mouse' || !(e.movementX || e.movementY))) return;
    hiSent = true;
    ev('hi', e.type === 'pointermove' ? 'mouse' : e.type === 'touchstart' ? 'touch' : e.type === 'keydown' ? 'keys' : e.type === 'wheel' ? 'wheel' : 'press');
    ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(function (t) { document.removeEventListener(t, hi, true); });
  }
  ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(function (t) { document.addEventListener(t, hi, { capture: true, passive: true }); });

  // clicks
  // where a link sits: free Beta 3 line / press line under the price, mobile tab bar, footer, Legal Notice page
  function linkPlace(a) {
    if (/legal-notice|impressum/.test(location.pathname) && !a.closest('.site-footer') && !a.closest('.site-header')) return 'legal_page';
    if (a.closest('.tabbar')) return 'tabbar';
    if (a.closest('#author')) return a.closest('p') && a.closest('p').querySelector('a[href^="mailto:"]') ? 'free_beta_line' : 'press_line';
    if (a.closest('.site-footer')) return 'footer';
    if (a.closest('.site-header')) return 'header';
    return 'page';
  }
  function press(h) {
    return h.indexOf('kvraudio.com/news') >= 0 ? 'kvr_news' : h.indexOf('gearspace.com') >= 0 ? 'gearspace' : h.indexOf('multilingual.com') >= 0 ? 'multilingual'
      : h.indexOf('noizefield.com') >= 0 ? 'noizefield' : '';
  }
  function social(h) {
    return h.indexOf('github.com') >= 0 ? 'github' : h.indexOf('kvraudio.com/product') >= 0 ? 'kvr_product' : h.indexOf('youtube.com/@') >= 0 ? 'youtube_channel' : '';
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a, summary, button') : null;
    if (!a) return;
    if (a.tagName === 'BUTTON') {
      var clip = function (fig) { var v = fig && fig.querySelector('video'); return v ? (v.getAttribute('src') || '').replace(/^.*\/|\.mp4.*$/g, '') : ''; };
      if (a.classList.contains('mt-btn')) { if (a.getAttribute('aria-expanded') !== 'true') ev('guide'); }
      else if (a.classList.contains('dt')) {
        var tabs = Array.prototype.slice.call(document.querySelectorAll('.dt')), figs = document.querySelectorAll('.demo');
        ev('clip', clip(figs[tabs.indexOf(a)]));
      }
      else if (a.classList.contains('demo-zoom')) ev('zoom', clip(a.parentNode));
      else if (a.classList.contains('fmt-toggle')) { if (a.getAttribute('aria-expanded') !== 'true') ev('formats_all'); }
      else if (a.classList.contains('more-btn')) { if (a.getAttribute('aria-expanded') !== 'true') ev('nearby_builds'); }
      else if (a.classList.contains('b2-btn')) { if (a.getAttribute('aria-expanded') !== 'true') ev('whats_new'); }
      return;
    }
    if (a.tagName === 'SUMMARY') {
      var d = a.parentNode;
      if (d.classList.contains('lang')) { if (!d.open) ev('lang_menu'); return; }
      if (d.classList.contains('likely')) { if (!d.open) ev('likely'); return; }
      if (!d.open) {
        var all = document.querySelectorAll('#faq details');
        for (var i = 0; i < all.length; i++) if (all[i] === d) ev('faq', i + 1);
      }
      return;
    }
    var h = a.getAttribute('href') || '';
    var guide = /^\/([a-z]{2}(-[a-z]{2})?\/)?(help|hilfe|aide|ayuda|guida|ajuda|pomoc|yardim)\//.test(location.pathname); // help pages (from 3 Dec; 13 languages from 5 Dec)
    if (a.id === 'demo') ev('play');
    else if (a.hasAttribute('data-yt')) ev('guide_video', a.getAttribute('data-yt'));
    else if (guide && h.indexOf('/download/') === 0) ev('demo_dl', 'guide');
    else if (guide && /#check$/.test(h)) ev('to_check', 'guide');
    else if (guide && /#pricing$/.test(h)) ev('to_pricing', 'guide');
    else if (h.indexOf('/download/') === 0) {
      // on a phone the button only opens the card ("download it on your Windows PC"), counted when the card opens
      var place = a.getAttribute('aria-describedby') === 'tc-tip' ? 'hero' : 'pricing';
      if (window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches) { if (!a.parentNode.classList.contains('open')) ev('demo_phone', place); }
      else ev('demo_dl', place);
    }
    else if (h === '#check') ev('to_check', a.classList.contains('hero-check') ? 'hero' : a.closest('.tabbar') ? 'tabbar' : a.closest('#faq') ? 'faq' : 'menu');
    else if (h === '#community' || /\/#community$/.test(h)) ev('to_community', a.closest('.site-header') ? 'header' : a.closest('.site-footer') ? 'footer' : 'page');
    else if (h === '#contact' || /\/#contact$/.test(h)) ev('to_contact', a.closest('.site-header') ? 'header' : a.closest('.site-footer') ? 'footer' : 'page');
    else if (h === 'mailto:roman@framebridge.cc') ev('contact', 'primary_email:' + linkPlace(a));
    else if (h === 'mailto:stark622@ukr.net') ev('contact', 'additional_email:' + linkPlace(a));
    else if (h.indexOf('studio-uamax.pages.dev') >= 0) ev('contact', 'studio_portfolio:' + linkPlace(a));
    else if (/\/(legal-notice|de\/impressum)(\.html)?$/.test(h)) ev('contact', (h.indexOf('impressum') >= 0 ? 'impressum' : 'legal_notice') + ':' + linkPlace(a));
    else if (press(h)) ev('press', press(h) + ':' + linkPlace(a));
    else if (social(h)) ev('social', social(h));
    else if (h.indexOf('creem.io') >= 0) ev('buy', a.id === 'buy' ? 'pricing' : (a.closest('.site-header') ? 'header' : 'hero'));
    else if (a.hasAttribute('data-lang')) ev('lang', a.getAttribute('data-lang'));
    else if (h.indexOf('NjNHtkc8-OE') >= 0) ev('ext_video');
    else if (/^https?:/.test(h)) { try { ev('out', new URL(h).host); } catch (x) {} }
    else if (h.charAt(0) === '/' && h.indexOf('#') < 0) ev('nav', h);
  }, true);

  // the before/after slider was moved (once per page)
  var slid = false;
  function slider(e) { if (!slid && e.target.closest && e.target.closest('.ba-box')) { slid = true; ev('slider'); } }
  document.addEventListener('pointerdown', slider, true);
  document.addEventListener('keydown', slider, true);

  // hover cards (demo, file check, what's new in Beta 3): counted once per page when the mouse stays on the button 0.6 s
  var cardSeen = {}, cardTimer = null;
  function cardName(el) {
    var t = el.querySelector('[aria-describedby]');
    var id = t ? t.getAttribute('aria-describedby') : '';
    return id === 'tc-tip' ? 'demo_hero' : id === 'tc-tip2' ? 'demo_pricing' : id === 'hc-tip' ? 'check' : id === 'b2-tip' ? 'whats_new' : '';
  }
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    var el = e.target.closest ? e.target.closest('.hc, .b2') : null;
    var n = el ? cardName(el) : '';
    if (!n || cardSeen[n] || cardTimer) return;
    cardTimer = setTimeout(function () { cardTimer = null; if (!cardSeen[n] && el.matches(':hover')) { cardSeen[n] = 1; ev('card', n); } }, 600);
  }, true);
  document.addEventListener('pointerout', function (e) {
    if (cardTimer && e.target.closest && e.target.closest('.hc, .b2') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.hc, .b2'))) { clearTimeout(cardTimer); cardTimer = null; }
  }, true);

  // which sections were actually seen
  if ('IntersectionObserver' in window) {
    var seen = {};
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        if (x.isIntersecting && !seen[x.target.id]) { seen[x.target.id] = 1; ev('see', x.target.id); io.unobserve(x.target); }
      });
    }, { threshold: 0.35 });
    ['how', 'features', 'formats', 'check', 'compatibility', 'pricing', 'faq', 'community', 'contact'].forEach(function (id) {
      var el = document.getElementById(id); if (el) io.observe(el);
    });
  }

  // active time and scroll depth, sent once each time the page is hidden or closed (values are cumulative per page load)
  var active = 0, last = Date.now(), visible = !document.hidden, maxScroll = 0, reported = false;
  function tick() { if (visible) active += Date.now() - last; last = Date.now(); }
  // the section on screen when the page is closed or hidden: the last one whose top is above the middle of the window
  function where() {
    var at = 'top', mid = innerHeight / 2;
    ['how', 'features', 'formats', 'check', 'compatibility', 'pricing', 'faq', 'community', 'contact'].forEach(function (id) {
      var el = document.getElementById(id); if (el && el.getBoundingClientRect().top < mid) at = id;
    });
    return at;
  }
  function bye() {
    tick(); visible = false;
    if (!reported) { reported = true; ev('leave', Math.round(active / 1000) + 's/' + maxScroll + '%/' + where()); }
    send(true);
  }
  window.addEventListener('scroll', function () {
    var h = document.documentElement.scrollHeight - innerHeight;
    if (h > 0) maxScroll = Math.min(100, Math.max(maxScroll, Math.round(100 * scrollY / h)));
  }, { passive: true });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) bye();
    else { last = Date.now(); visible = true; reported = false; }
  });
  window.addEventListener('pagehide', bye);
})();
