(function () {
  var keyInput = document.getElementById('key');
  var list = document.getElementById('list');
  var status = document.getElementById('status');
  var current = 'pending';
  // the key is remembered in this browser (also turns on the admin "Reviews" button on every page of the site)
  try { keyInput.value = localStorage.getItem('fb-admin-key') || sessionStorage.getItem('fb-community-key') || ''; } catch (_) {}

  function say(text) { status.textContent = text || ''; }
  function node(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }
  function request(url, options) {
    var key = keyInput.value.trim();
    if (!key) return Promise.reject(new Error('Enter the admin key'));
    try { localStorage.setItem('fb-admin-key', key); } catch (_) {}
    options = options || {};
    options.headers = Object.assign({}, options.headers, { Authorization: 'Bearer ' + key, Accept: 'application/json' });
    return fetch(url, options).then(function (response) {
      if (!response.ok) throw new Error(response.status === 404 ? 'Wrong admin key or message not found' : 'Request failed: ' + response.status);
      return response.json();
    });
  }
  function act(id, action, reply) {
    say('Saving…');
    return request('/api/community-admin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, action: action, reply: reply || '' }),
    }).then(load).catch(function (error) { say(error.message); });
  }
  function render(messages) {
    list.textContent = '';
    if (!messages.length) { list.appendChild(node('p', 'card moderation-item', 'No messages in this queue.')); return; }
    messages.forEach(function (item) {
      var card = node('article', 'card moderation-item');
      card.appendChild(node('h2', '', item.name + ' · ' + item.type));
      card.appendChild(node('p', 'moderation-meta', new Date(item.created_at).toLocaleString() + (item.email ? ' · ' + item.email : '') + (item.website ? ' · ' + item.website : '')));
      card.appendChild(node('p', '', item.message));
      var reply = node('textarea');
      reply.rows = 4;
      reply.placeholder = 'Developer reply';
      reply.value = item.reply || '';
      card.appendChild(reply);
      var actions = node('div', 'moderation-actions');
      if (item.status !== 'approved') {
        var approve = node('button', 'btn btn-primary', 'Approve');
        approve.type = 'button'; approve.onclick = function () { act(item.id, 'approve'); };
        actions.appendChild(approve);
      }
      var save = node('button', 'btn btn-ghost', 'Save reply');
      save.type = 'button'; save.onclick = function () { act(item.id, 'reply', reply.value); };
      actions.appendChild(save);
      var remove = node('button', 'btn btn-ghost', 'Delete');
      remove.type = 'button'; remove.onclick = function () { if (confirm('Delete this message permanently?')) act(item.id, 'delete'); };
      actions.appendChild(remove);
      card.appendChild(actions);
      list.appendChild(card);
    });
  }
  function load() {
    say('Loading…');
    return request('/api/community-admin?status=' + current).then(function (data) { render(data.messages || []); say(''); }).catch(function (error) { list.textContent = ''; say(error.message); });
  }
  document.getElementById('pending').onclick = function () { current = 'pending'; load(); };
  document.getElementById('approved').onclick = function () { current = 'approved'; load(); };
  keyInput.addEventListener('keydown', function (event) { if (event.key === 'Enter') load(); });
  if (keyInput.value) load(); // remembered key: open the pending queue at once
})();
