(function () {
  var section = document.getElementById('community');
  if (!section) return;
  var form = section.querySelector('.community-form');
  var feed = section.querySelector('.community-feed-list');
  var opener = section.querySelector('.community-open');
  var status = section.querySelector('.form-status');
  var submit = form.querySelector('[type="submit"]');
  var turnstileBox = form.querySelector('.turnstile-box');
  var labels = section.dataset;
  var widgetId = null;
  var turnstileToken = '';
  var siteKey = null;
  var turnstileRequested = false;
  var captchaNote = false; // the text shown is about the anti-spam check: only that one goes away when the check passes

  function say(text, bad, captcha) {
    captchaNote = !!captcha;
    status.textContent = text || '';
    status.classList.toggle('is-error', !!bad);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function render(messages) {
    feed.textContent = '';
    feed.parentNode.classList.toggle('has-messages', messages.length > 0);
    messages.forEach(function (item) {
      var card = el('article', 'card community-message');
      var head = el('div', 'community-message-head');
      head.appendChild(el('strong', '', item.name));
      head.appendChild(el('span', 'community-kind', item.type === 'question' ? labels.question : labels.review));
      card.appendChild(head);
      card.appendChild(el('p', '', item.message));
      if (item.website) {
        var link = el('a', 'community-site', labels.website);
        link.href = item.website;
        link.target = '_blank';
        link.rel = 'nofollow noopener';
        card.appendChild(link);
      }
      if (item.reply) {
        var reply = el('div', 'developer-reply');
        reply.appendChild(el('strong', '', labels.reply));
        reply.appendChild(el('p', '', item.reply));
        card.appendChild(reply);
      }
      feed.appendChild(card);
    });
  }

  // Turnstile is loaded only when the visitor opens the form.
  function loadTurnstile() {
    if (turnstileRequested || siteKey === null) return;
    turnstileRequested = true;
    if (!siteKey) {
      submit.disabled = true;
      say(labels.unavailable, true);
      return;
    }
    var script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = function () {
      widgetId = window.turnstile.render(turnstileBox, {
        sitekey: siteKey,
        theme: 'dark',
        size: 'flexible',
        callback: function (token) { turnstileToken = token; submit.disabled = false; if (captchaNote) say(''); },
        'expired-callback': function () { turnstileToken = ''; submit.disabled = true; },
        'error-callback': function () { turnstileToken = ''; submit.disabled = true; say(labels.error, true, true); },
      });
    };
    script.onerror = function () { say(labels.unavailable, true); };
    document.head.appendChild(script);
  }

  opener.addEventListener('click', function () {
    var open = form.hidden;
    form.hidden = !open;
    opener.setAttribute('aria-expanded', open ? 'true' : 'false');
    form.parentNode.classList.toggle('open', open);
    if (open) {
      if (window.fbTrack) window.fbTrack('community_open', '');
      loadTurnstile();
      var first = form.querySelector('input[name="name"]');
      if (first) first.focus({ preventScroll: true });
    }
  });

  fetch('/api/community', { headers: { Accept: 'application/json' } })
    .then(function (response) { if (!response.ok) throw new Error('load'); return response.json(); })
    .then(function (data) {
      render(Array.isArray(data.messages) ? data.messages : []);
      siteKey = data.turnstileSiteKey || '';
      if (!form.hidden) loadTurnstile();
    })
    .catch(function () { render([]); siteKey = ''; submit.disabled = true; say(labels.unavailable, true); });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!turnstileToken) return say(labels.error, true, true);
    submit.disabled = true;
    say(labels.sending);
    var data = new FormData(form);
    fetch('/api/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        type: data.get('type'), name: data.get('name'), email: data.get('email'), website: data.get('website'),
        message: data.get('message'), company: data.get('company'), turnstile: turnstileToken,
      }),
    }).then(function (response) { if (!response.ok) throw new Error('submit'); return response.json(); })
      .then(function () {
        if (window.fbTrack) window.fbTrack('community_submit', String(data.get('type') || ''));
        form.reset();
        say(labels.sent);
        turnstileToken = '';
        if (window.turnstile && widgetId != null) window.turnstile.reset(widgetId);
      })
      .catch(function () {
        if (window.fbTrack) window.fbTrack('community_error', String(data.get('type') || ''));
        say(labels.error, true);
        turnstileToken = '';
        if (window.turnstile && widgetId != null) window.turnstile.reset(widgetId);
      });
  });
})();
