// Shown only in the owner's browser: after one login on /community-admin the browser remembers the admin key,
// and every page of the site shows a "Reviews" button with the number of reviews/questions waiting for approval.
// Visitors without the key: this script stops at the first line and shows nothing.
(function () {
  var key = '';
  try { key = localStorage.getItem('fb-admin-key') || ''; } catch (_) {}
  if (!key) return;
  var a = document.createElement('a');
  a.href = '/community-admin';
  a.className = 'admin-badge';
  a.title = 'Moderation (only you see this button)';
  a.innerHTML = '<b class="ab-n">0</b><span class="ab-text">Отзывы</span>';
  document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(a); });
  if (document.body) document.body.appendChild(a);
  function check() {
    fetch('/api/community-admin?status=pending', { headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) {
        if (r.status === 404) { try { localStorage.removeItem('fb-admin-key'); } catch (_) {} a.remove(); throw 0; }
        return r.json();
      })
      .then(function (d) {
        var n = (d.messages || []).length;
        a.querySelector('.ab-n').textContent = n;
        a.classList.toggle('has-new', n > 0);
        a.title = n ? n + ' waiting for approval — click to moderate' : 'No new reviews or questions';
      })
      .catch(function () {});
  }
  check();
  setInterval(check, 60000);
})();
