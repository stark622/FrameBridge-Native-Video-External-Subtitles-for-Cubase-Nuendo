(function () {
  var section = document.getElementById('community');
  if (!section) return;
  var form = section.querySelector('.community-form');
  var feed = section.querySelector('.community-feed-list');
  var empty = section.querySelector('.empty-state');
  var status = section.querySelector('.form-status');
  var submit = form.querySelector('[type="submit"]');
  var turnstileBox = form.querySelector('.turnstile-box');
  var labels = section.dataset;
  var widgetId = null;
  var turnstileToken = '';
  var challengeToken = '';

  function say(text, bad) {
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
    empty.hidden = messages.length > 0;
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

  function loadTurnstile(sitekey) {
    if (!sitekey) {
      submit.disabled = !challengeToken;
      if (!challengeToken) say(labels.unavailable, true);
      return;
    }
    var script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = function () {
      widgetId = window.turnstile.render(turnstileBox, {
        sitekey: sitekey,
        theme: 'dark',
        size: 'flexible',
        callback: function (token) { turnstileToken = token; submit.disabled = false; say(''); },
        'expired-callback': function () { turnstileToken = ''; submit.disabled = true; },
        'error-callback': function () { turnstileToken = ''; submit.disabled = true; say(labels.error, true); },
      });
    };
    script.onerror = function () { say(labels.unavailable, true); };
    document.head.appendChild(script);
  }

  fetch('/api/community', { headers: { Accept: 'application/json' } })
    .then(function (response) { if (!response.ok) throw new Error('load'); return response.json(); })
    .then(function (data) { challengeToken = data.challengeToken || ''; render(Array.isArray(data.messages) ? data.messages : []); loadTurnstile(data.turnstileSiteKey || ''); })
    .catch(function () { render([]); submit.disabled = true; say(labels.unavailable, true); });

  function renewChallenge() {
    fetch('/api/community', { headers: { Accept: 'application/json' } })
      .then(function (response) { if (!response.ok) throw new Error('challenge'); return response.json(); })
      .then(function (data) {
        challengeToken = data.challengeToken || '';
        if (widgetId == null) submit.disabled = !challengeToken;
      })
      .catch(function () { if (widgetId == null) submit.disabled = true; });
  }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!turnstileToken && !challengeToken) return say(labels.error, true);
    submit.disabled = true;
    say(labels.sending);
    var data = new FormData(form);
    fetch('/api/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        type: data.get('type'), name: data.get('name'), email: data.get('email'), website: data.get('website'),
        message: data.get('message'), company: data.get('company'), turnstile: turnstileToken, challenge: challengeToken,
      }),
    }).then(function (response) { if (!response.ok) throw new Error('submit'); return response.json(); })
      .then(function () {
        form.reset();
        say(labels.sent);
        turnstileToken = '';
        if (window.turnstile && widgetId != null) window.turnstile.reset(widgetId);
        else renewChallenge();
      })
      .catch(function () {
        say(labels.error, true);
        turnstileToken = '';
        if (window.turnstile && widgetId != null) window.turnstile.reset(widgetId);
        else renewChallenge();
      });
  });
})();
