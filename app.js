/* Quizme · front page + question bank
   Sections: constants · storage · theme · data · router · views · auth · boot
   No dependencies, no build step. */

(function () {
  'use strict';

  /* ================= constants ================= */

  /* SUPABASE: real accounts and progress that follows the student across devices.
     Both values are the public client credentials and are safe in the page. */
  var SUPABASE_URL = 'https://fhknehpuzzqfavzpglth.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_E0MsTZIBkO7ctGkUPrxBdQ_FdJcabYw';
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  /* CONTACTS: the two chips at the bottom of the subjects screen.
     Telegram lives here so it is a one-line change. */
  var CONTACTS = {
    whatsapp: 'https://wa.me/201068321397',
    telegram: 'https://t.me/Abd0oMo'
  };

  var KEYS = {
    theme: 'quizme.theme'
  };

  /* the offline mirror of this user's progress, keyed by their id, so a reload
     with no connection still shows what they had */
  function mirrorKey() {
    var u = currentUser();
    return 'quizme.mirror.' + (u ? u.id : 'anon');
  }

  /* one set per lecture: every question, in book order. The difficulty field
     stays in the data files but nothing in the app reads it. */
  var MODES = { all: { label: 'All questions', target: 1000 } };

  // a lecture whose questions carry a tag can be practised one type at a time:
  // the mode becomes tag:<tag>, and the lecture page shows a chip per type
  function tagsOf(lectureId) {
    var seen = [], counts = {};
    questions(lectureId).forEach(function (q) {
      if (!q || !q.tag) return;
      if (!counts[q.tag]) { counts[q.tag] = 0; seen.push(q.tag); }
      counts[q.tag]++;
    });
    return seen.map(function (t) { return { tag: t, count: counts[t] }; });
  }

  function modeInfo(lectureId, mode) {
    if (MODES[mode]) return MODES[mode];
    if (mode && mode.indexOf('tag:') === 0) {
      var t = mode.slice(4);
      var hit = tagsOf(lectureId).filter(function (x) { return x.tag === t; })[0];
      return hit ? { label: hit.tag, target: 1000 } : null;
    }
    return null;
  }
  var LETTERS = ['A', 'B', 'C', 'D'];

  /* ================= bidi ================= */

  /* Latin and English terms sit inside Arabic sentences. Left alone, bidi resolves
     the punctuation around them on its own and can pull a trailing ? to the wrong
     side of the word. Wrapping each Latin run in <bdi dir="ltr"> isolates it, so
     everything around it (the question mark, a comma, a bracket) stays in the
     Arabic direction and lands at the end of the line. */
  var LATIN_START = /[A-Za-z][A-Za-z0-9'\u2019\-\.\/+%]*/g;
  var LATIN_MORE = /^ [A-Za-z0-9][A-Za-z0-9'\u2019\-\.\/+%]*/;

  function rich(text) {
    var s = String(text == null ? '' : text);
    var out = '', last = 0, m;
    LATIN_START.lastIndex = 0;
    while ((m = LATIN_START.exec(s))) {
      var start = m.index, end = m.index + m[0].length, more;
      while ((more = LATIN_MORE.exec(s.slice(end)))) end += more[0].length;
      out += esc(s.slice(last, start)) + '<bdi dir="ltr">' + esc(s.slice(start, end)) + '</bdi>';
      last = end;
      LATIN_START.lastIndex = end;
    }
    return out + esc(s.slice(last));
  }

  /* ================= storage ================= */

  function readJSON(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) { return false; }
  }

  function readRaw(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function dropKey(key) {
    try { localStorage.removeItem(key); } catch (e) { /* nothing to do */ }
  }

  /* ================= session + progress ================= */

  var session = null;   // supabase session, the single source of who is signed in
  var cloud = {};       // lectureId -> { answers: { questionId: { picked, correct } } }
  var dirty = {};       // lectureId -> true while a write is waiting to go out
  var timers = {};      // lectureId -> debounce timer
  var retryTimer = null;

  function currentUser() {
    return (session && session.user) ? session.user : null;
  }

  function displayName() {
    var u = currentUser();
    if (!u) return '';
    var meta = u.user_metadata || {};
    if (meta.name) return meta.name;
    if (meta.full_name) return meta.full_name;
    return u.email ? u.email.split('@')[0] : '';
  }

  function signedIn() {
    return !!currentUser();
  }

  /* ---------- opening fast ----------
     The session and the last progress are read from local storage before any
     network call, so the front page and the "Continue as" button are there on
     the first frame. Everything else fills in behind it. */

  var SESSION_KEY = 'sb-fhknehpuzzqfavzpglth-auth-token';
  var CACHE_KEY = 'quizme.cache.v1';

  function readCachedSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      var s = d && (d.currentSession || d);
      if (!s || !s.user || !s.user.id) return null;
      if (!s.access_token && !s.refresh_token) return null;
      return s;
    } catch (e) {
      return null;
    }
  }

  function readCachedProgress(uid) {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return {};
      var d = JSON.parse(raw);
      return (d && d.uid === uid && d.cloud) ? d.cloud : {};
    } catch (e) {
      return {};
    }
  }

  function writeCachedProgress() {
    var u = currentUser();
    if (!u) return;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ uid: u.id, cloud: cloud }));
    } catch (e) { /* the cache is a nicety, never a requirement */ }
  }

  /* ---------- lecture banks, one file per lecture, fetched when opened ---------- */

  function bankLoaded(id) {
    return Array.isArray((window.QBANK || {})[id]);
  }

  var bankLoads = {};

  function loadBank(id) {
    if (bankLoaded(id)) return Promise.resolve();
    if (bankLoads[id]) return bankLoads[id];
    bankLoads[id] = new Promise(function (resolve) {
      var el = document.createElement('script');
      el.src = 'data/' + id + '.js?v=' + (window.QBANK_V || '1');
      el.async = true;
      el.onload = function () { resolve(); };
      el.onerror = function () { resolve(); };
      document.head.appendChild(el);
    });
    return bankLoads[id];
  }

  function catalogueLecture(id) {
    var found = null;
    subjects().forEach(function (sub) {
      (sub.lectures || []).forEach(function (l) { if (l.id === id) found = l; });
    });
    return found;
  }

  function catalogueCount(id) {
    var l = catalogueLecture(id);
    return (l && l.count) || 0;
  }

  // two letters for the avatar: "Abdelrahman Mohammed" -> AM, "sara" -> SA
  function initialsOf(name, email) {
    var src = String(name || '').trim();
    if (!src && email) src = String(email).split('@')[0].replace(/[._\-]+/g, ' ');
    var words = src.split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
  }

  // a colour that is stable for one account and different between accounts
  function hueOf(seed) {
    var h = 2166136261;
    var str = String(seed || 'quizme');
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return h % 360;
  }

  /* ---------- the student's own photo ----------
     One 256x256 JPEG per account in the public "avatars" bucket, under the
     person's own user id. Picking a photo opens a preview where it can be
     zoomed and moved inside the circle; nothing is uploaded until Save, and the
     header only switches to the photo once the upload has come back clean.
     The header paints initials first, so none of this ever blocks the page. */

  var AVATAR_BUCKET = 'avatars';
  var AVATAR_PX = 256;
  var avatarStamp = 0;       // bumps after an upload so the browser drops the old copy
  var avatarFor = null;      // which account the photo on screen belongs to
  var shot = null;           // the photo being adjusted in the preview

  function avatarUrl(uid) {
    var path = uid + '/avatar.jpg';
    var base = SUPABASE_URL + '/storage/v1/object/public/' + AVATAR_BUCKET + '/' + encodeURIComponent(uid) + '/avatar.jpg';
    try {
      var res = sb.storage.from(AVATAR_BUCKET).getPublicUrl(path);
      if (res && res.data && res.data.publicUrl) base = res.data.publicUrl;
    } catch (e) { /* keep the built URL */ }
    return base + (avatarStamp ? '?v=' + avatarStamp : '');
  }

  // one short line at the bottom of the screen, then it goes away
  function notice(message) {
    var old = document.getElementById('toast');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4600);
  }

  function avatarProblem(message) {
    notice(message);
  }

  function avatarReason(err) {
    var text = '';
    if (err) {
      text = String(err.message || err.error || err.msg || err.details || '');
      if (!text && err.statusCode) text = 'status ' + err.statusCode;
      if (!text && err.code) text = String(err.code);
    }
    if (/bucket/i.test(text)) return 'Your photo was not saved: photo storage is not set up yet.';
    if (/row-level security|policy|not allowed|permission|unauthor/i.test(text)) return 'Your photo was not saved: the site is not allowed to store it yet.';
    if (/jwt|token|expired|auth/i.test(text)) return 'Your photo was not saved: please sign out and back in, then try again.';
    return 'Your photo was not saved. Try again in a moment.';
  }

  function clearAvatarPhoto() {
    var el = document.getElementById('meAvatar');
    var img = document.getElementById('mePhotoImg');
    if (img) { img.hidden = true; img.removeAttribute('src'); }
    if (el) el.classList.remove('is-photo');
  }

  function applyAvatarPhoto(src) {
    var el = document.getElementById('meAvatar');
    var img = document.getElementById('mePhotoImg');
    if (!el || !img || !src) return;
    img.src = src;
    img.hidden = false;
    el.classList.add('is-photo');
  }

  // show the photo already stored for this account, if there is one
  function showAvatarPhoto(uid) {
    var el = document.getElementById('meAvatar');
    var img = document.getElementById('mePhotoImg');
    if (!el || !img || !uid) return;
    var probe = new Image();
    probe.onload = function () {
      var still = currentUser();
      if (!still || still.id !== uid) return;
      img.src = probe.src;
      img.hidden = false;
      el.classList.add('is-photo');
    };
    probe.onerror = function () {
      // no photo yet, or storage is not set up: the initials stay, nothing breaks
      clearAvatarPhoto();
    };
    probe.src = avatarUrl(uid);
  }

  function paintAvatar(authed) {
    var el = document.getElementById('meAvatar');
    var lab = document.getElementById('meInitials');
    if (!el || !lab) return;
    if (!authed) {
      el.hidden = true;
      clearAvatarPhoto();
      avatarFor = null;
      return;
    }
    var u = currentUser();
    var name = displayName();
    var seed = (u && u.id) || (u && u.email) || name || 'quizme';
    lab.textContent = initialsOf(name, u && u.email);
    el.style.setProperty('--me-hue', String(hueOf(seed)));
    el.setAttribute('aria-label', name ? (name + ' · tap to change your photo') : 'Tap to change your photo');
    el.hidden = false;
    if (avatarFor !== u.id) {
      avatarFor = u.id;
      showAvatarPhoto(u.id);
    }
  }

  /* ---------- the preview: zoom and move before saving ---------- */

  function shotStage() {
    return document.getElementById('photoStage');
  }

  function shotLayout() {
    if (!shot) return;
    var stage = shotStage();
    if (!stage) return;
    var size = stage.clientWidth || 220;
    var iw = shot.img.naturalWidth || shot.img.width || 1;
    var ih = shot.img.naturalHeight || shot.img.height || 1;
    var cover = Math.max(size / iw, size / ih);
    var dw = iw * cover * shot.z;
    var dh = ih * cover * shot.z;
    var maxX = Math.max(0, (dw - size) / 2);
    var maxY = Math.max(0, (dh - size) / 2);
    if (shot.ox > maxX) shot.ox = maxX;
    if (shot.ox < -maxX) shot.ox = -maxX;
    if (shot.oy > maxY) shot.oy = maxY;
    if (shot.oy < -maxY) shot.oy = -maxY;
    shot.size = size;
    shot.dw = dw;
    shot.dh = dh;
    shot.x = (size - dw) / 2 + shot.ox;
    shot.y = (size - dh) / 2 + shot.oy;
    shot.img.style.width = dw + 'px';
    shot.img.style.height = dh + 'px';
    shot.img.style.left = shot.x + 'px';
    shot.img.style.top = shot.y + 'px';
  }

  function openPhotoSheet(src) {
    var sheet = document.getElementById('photoSheet');
    var stage = shotStage();
    var img = document.getElementById('photoPreview');
    var zoom = document.getElementById('photoZoom');
    if (!sheet || !stage || !img) return;
    img.hidden = false;
    img.style.visibility = 'hidden';
    img.onload = function () {
      img.style.visibility = 'visible';
      shotLayout();
    };
    img.src = src;
    shot = { img: img, z: 1, ox: 0, oy: 0, size: 220, dw: 220, dh: 220, x: 0, y: 0 };
    if (zoom) zoom.value = '1';
    sheet.hidden = false;
    document.documentElement.classList.add('is-locked');
    shotLayout();
    var save = document.getElementById('photoSave');
    if (save && save.focus) save.focus();
  }

  function closePhotoSheet() {
    var sheet = document.getElementById('photoSheet');
    if (!sheet) return;
    sheet.hidden = true;
    shot = null;
    document.documentElement.classList.remove('is-locked');
  }

  // turn what is in the circle into one square JPEG
  function renderShot(px) {
    return new Promise(function (resolve, reject) {
      if (!shot) { reject(new Error('nothing to save')); return; }
      var k = px / shot.size;
      var canvas = document.createElement('canvas');
      canvas.width = px;
      canvas.height = px;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, px, px);
      ctx.drawImage(shot.img, shot.x * k, shot.y * k, shot.dw * k, shot.dh * k);
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('encode'));
      }, 'image/jpeg', 0.85);
    });
  }

  function choosePhoto(file) {
    if (!file || !file.type || file.type.indexOf('image/') !== 0) {
      avatarProblem('That file is not a photo. Choose an image from your gallery.');
      return;
    }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var side = Math.min(img.naturalWidth, img.naturalHeight);
      if (!side) { URL.revokeObjectURL(url); avatarProblem('That photo could not be opened. Try another one.'); return; }
      openPhotoSheet(url);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      avatarProblem('That photo could not be opened. Try another one.');
    };
    img.src = url;
  }

  function savePhoto() {
    var u = currentUser();
    var saveBtn = document.getElementById('photoSave');
    if (!u || !shot) return;
    if (!sb || !sb.storage) { avatarProblem('Your photo was not saved. Try again in a moment.'); return; }
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; }
    renderShot(AVATAR_PX).then(function (blob) {
      return sb.storage.from(AVATAR_BUCKET).upload(u.id + '/avatar.jpg', blob, {
        upsert: true,
        contentType: 'image/jpeg',
        cacheControl: '60'
      });
    }).then(function (res) {
      if (res && res.error) throw res.error;
      // the upload came back clean, so the photo can now stand in for the initials
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; }
      closePhotoSheet();
      avatarStamp = Date.now();
      avatarFor = u.id;
      applyAvatarPhoto(avatarUrl(u.id));
    }).catch(function (err) {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; }
      closePhotoSheet();
      avatarProblem(avatarReason(err));
      clearAvatarPhoto();
      showAvatarPhoto(u.id);
    });
  }

  /* the small menu under the avatar */
  function menuEl() { return document.getElementById('meMenu'); }

  function closeMenu() {
    var m = menuEl();
    if (m) m.hidden = true;
    var av = document.getElementById('meAvatar');
    if (av) av.setAttribute('aria-expanded', 'false');
  }

  function toggleMenu() {
    var m = menuEl();
    if (!m) return;
    m.hidden = !m.hidden;
    var av = document.getElementById('meAvatar');
    if (av) av.setAttribute('aria-expanded', m.hidden ? 'false' : 'true');
  }

  function bindMenu() {
    var m = menuEl();
    var av = document.getElementById('meAvatar');
    if (!m || !av) return;
    av.setAttribute('aria-expanded', 'false');
    av.setAttribute('aria-haspopup', 'menu');

    m.addEventListener('click', function (e) {
      if (e.target.closest('.menu__item')) closeMenu();
    });

    var photo = document.getElementById('menuPhoto');
    if (photo) {
      photo.addEventListener('click', function () {
        var input = document.getElementById('mePhotoInput');
        if (input) { input.value = ''; input.click(); }
      });
    }

    var out = document.getElementById('menuSignOut');
    if (out) {
      out.addEventListener('click', function () {
        flushAll();
        sb.auth.signOut().then(function () {
          session = null;
          cloud = {};
          dirty = {};
          resetLandingForm();
          go('#/');
          render();
        });
      });
    }

    document.addEventListener('click', function (e) {
      if (m.hidden) return;
      if (e.target.closest('#meMenu') || e.target.closest('#meAvatar')) return;
      closeMenu();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });

    window.addEventListener('hashchange', closeMenu);
  }

  function bindAvatarPicker() {
    var el = document.getElementById('meAvatar');
    var input = document.getElementById('mePhotoInput');
    if (!el || !input) return;
    el.addEventListener('click', function () {
      if (!signedIn()) return;
      toggleMenu();
    });
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (file) choosePhoto(file);
    });

    var save = document.getElementById('photoSave');
    var cancel = document.getElementById('photoCancel');
    var sheet = document.getElementById('photoSheet');
    var stage = shotStage();
    var zoom = document.getElementById('photoZoom');

    if (save) save.addEventListener('click', savePhoto);
    if (cancel) cancel.addEventListener('click', closePhotoSheet);
    if (sheet) {
      sheet.addEventListener('click', function (event) {
        if (event.target === sheet) closePhotoSheet();
      });
    }
    if (zoom) {
      zoom.addEventListener('input', function () {
        if (!shot) return;
        shot.z = Math.max(1, Math.min(3, parseFloat(zoom.value) || 1));
        shotLayout();
      });
    }
    if (stage) {
      var drag = null;
      stage.addEventListener('pointerdown', function (event) {
        if (!shot) return;
        drag = { x: event.clientX, y: event.clientY, ox: shot.ox, oy: shot.oy };
        stage.setPointerCapture(event.pointerId);
        stage.classList.add('is-drag');
      });
      stage.addEventListener('pointermove', function (event) {
        if (!drag || !shot) return;
        shot.ox = drag.ox + (event.clientX - drag.x);
        shot.oy = drag.oy + (event.clientY - drag.y);
        shotLayout();
      });
      var endDrag = function () {
        drag = null;
        stage.classList.remove('is-drag');
      };
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && sheet && !sheet.hidden) closePhotoSheet();
    });
  }

  function getProgress() {
    return cloud;
  }

  function lectureRecord(lectureId) {
    return cloud[lectureId] || { answers: {} };
  }

  function saveAnswer(lectureId, questionId, picked, correct) {
    var rec = cloud[lectureId] || (cloud[lectureId] = { answers: {} });
    rec.answers = rec.answers || {};
    rec.answers[questionId] = { picked: picked, correct: !!correct };
    markDirty(lectureId);
  }

  function clearAnswers(lectureId, ids) {
    var rec = cloud[lectureId];
    if (!rec || !rec.answers) return;
    ids.forEach(function (id) { delete rec.answers[id]; });
    markDirty(lectureId);
  }

  function mirror() {
    try { localStorage.setItem(mirrorKey(), JSON.stringify(cloud)); } catch (e) { /* no mirror, no harm */ }
  }

  /* every answered question marks its lecture dirty and schedules one write.
     a fast run answers fifty questions and still sends a handful of upserts. */
  function markDirty(lectureId) {
    dirty[lectureId] = true;
    mirror();
    if (timers[lectureId]) clearTimeout(timers[lectureId]);
    timers[lectureId] = setTimeout(function () { flush(lectureId); }, 900);
  }

  function flush(lectureId) {
    var u = currentUser();
    if (!u || !dirty[lectureId]) return;
    dirty[lectureId] = false;
    var row = {
      user_id: u.id,
      lecture_id: lectureId,
      answers: (cloud[lectureId] || {}).answers || {},
      updated_at: new Date().toISOString()
    };
    sb.from('progress').upsert(row, { onConflict: 'user_id,lecture_id' }).then(function (res) {
      if (res && res.error) { dirty[lectureId] = true; scheduleRetry(); }
    }).catch(function () { dirty[lectureId] = true; scheduleRetry(); });
  }

  function flushAll() {
    Object.keys(dirty).forEach(function (id) { if (dirty[id]) flush(id); });
  }

  function scheduleRetry() {
    if (retryTimer) return;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      if (!signedIn()) return;
      flushAll();
      if (Object.keys(dirty).some(function (id) { return dirty[id]; })) scheduleRetry();
    }, 12000);
  }

  window.addEventListener('online', function () { if (signedIn()) { flushAll(); } });

  /* ================= admin ================= */

  var isAdmin = false;

  /* asked once per session; if the functions are not installed the call errors
     and this stays false, so the route is closed for everyone */
  function checkAdmin() {
    if (!signedIn()) { isAdmin = false; return Promise.resolve(); }
    return sb.rpc('is_admin').then(function (res) {
      isAdmin = !!(res && !res.error && res.data === true);
    }).catch(function () { isAdmin = false; });
  }

  /* the one exception to the front page: the admin. The answer comes from the
     server on every open, never from anything the browser could have edited,
     and it only applies to a session the server has just accepted. Everyone
     else, and any expired session, lands on the form like anyone else. */
  var adminEntered = false;
  function adminEnter() {
    if (adminEntered || !isAdmin || !signedIn()) return;
    var h = location.hash;
    if (h && h !== '#' && h !== '#/') return;
    adminEntered = true;
    go('#/subjects');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtAgo(iso) {
    if (!iso) return 'never';
    var ms = Date.now() - new Date(iso).getTime();
    if (!(ms >= 0)) return 'just now';
    var mins = Math.floor(ms / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    var days = Math.floor(hours / 24);
    if (days < 30) return days + 'd ago';
    return fmtDate(iso);
  }

  function pctOf(part, whole) {
    return whole ? Math.round((part / whole) * 100) : 0;
  }

  /* The rule here: never tell an admin they are not the admin unless the
     server said exactly that. Our own functions raise 'not allowed' with
     code 42501; anything else is a different problem and gets its own line. */
  function adminError(error, fallback) {
    var msg = String((error && (error.message || error.error_description)) || '');
    var code = String((error && (error.code || error.statusCode)) || '');
    if (/does not exist|schema cache|PGRST202/i.test(msg)) return 'The admin functions are not installed yet. Run the SQL block once in Supabase, then reload.';
    if (/direct deletion from storage/i.test(msg)) return 'Photo storage refused the delete. The storage policies for the avatars bucket need to be applied in Supabase, then reload.';
    if (/bucket/i.test(msg)) return 'Photo storage is not set up yet.';
    if (/row-level security|permission denied|new row violates|not authorized|unauthor/i.test(msg)) return 'Photo storage refused this action. Check the storage policies for the avatars bucket.';
    if (code === '42501' || /^not allowed$/i.test(msg.trim())) return 'This account is not the admin.';
    if (/failed to fetch|network/i.test(msg)) return 'No connection. Check your internet and try again.';
    return fallback || 'Could not load the students.';
  }

  /* one row per student saying when the site was last open. it is the only
     thing that moves "active" on the admin page, so a visit that answers
     nothing still counts. ten minutes is enough: it is a heartbeat, not a log. */
  var presenceAt = 0;
  function touchPresence(force) {
    var u = currentUser();
    if (!u || !u.id) return;
    var now = Date.now();
    if (!force && now - presenceAt < 10 * 60 * 1000) return;
    presenceAt = now;
    sb.from('presence').upsert(
      { user_id: u.id, last_seen: new Date(now).toISOString() },
      { onConflict: 'user_id' }
    ).then(function () {}).catch(function () {});
  }

  function loadProgress() {
    var u = currentUser();
    if (!u) { cloud = {}; return Promise.resolve(); }
    var mirrorKeyNow = mirrorKey();
    return sb.from('progress').select('lecture_id, answers').then(function (res) {
      if (res && res.error) {
        var cached = readJSON(mirrorKeyNow);
        cloud = (cached && typeof cached === 'object') ? cached : {};
        return;
      }
      var next = {};
      (res.data || []).forEach(function (row) {
        next[row.lecture_id] = { answers: row.answers || {} };
      });
      cloud = next;
      mirror();
    }).catch(function () {
      var cached = readJSON(mirrorKeyNow);
      cloud = (cached && typeof cached === 'object') ? cached : {};
    });
  }

  /* ================= theme ================= */

  var root = document.documentElement;
  var themeToggle = document.getElementById('themeToggle');
  var metaTheme = document.querySelector('meta[name="theme-color"]');
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  var COLORS = { light: '#f6f7f5', dark: '#080c0b' };

  function applyTheme(theme, remember) {
    root.dataset.theme = theme;
    themeToggle.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
    if (metaTheme) metaTheme.setAttribute('content', COLORS[theme]);
    if (remember) {
      try { localStorage.setItem(KEYS.theme, theme); } catch (e) { /* choice just won't persist */ }
    }
  }

  applyTheme(root.dataset.theme === 'light' ? 'light' : 'dark', false);

  themeToggle.addEventListener('click', function () {
    applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
  });

  /* dark is the default for everyone who has not chosen; the system setting no longer flips it */


  /* ================= data ================= */

  function subjects() {
    return (window.QBANK_INDEX && window.QBANK_INDEX.subjects) || [];
  }

  function subjectById(id) {
    return subjects().filter(function (s) { return s.id === id; })[0] || null;
  }

  function findLecture(lectureId) {
    var list = subjects();
    for (var i = 0; i < list.length; i++) {
      var lectures = list[i].lectures || [];
      for (var j = 0; j < lectures.length; j++) {
        if (lectures[j].id === lectureId) {
          return { subject: list[i], lecture: lectures[j], index: j };
        }
      }
    }
    return null;
  }

  function questions(lectureId) {
    var all = window.QBANK || {};
    var list = all[lectureId];
    return Array.isArray(list) ? list : [];
  }

  function buildSet(lectureId, mode) {
    var all = questions(lectureId);
    var list;
    if (mode === 'all') list = all.slice();
    else if (mode.indexOf('tag:') === 0) {
      var t = mode.slice(4);
      list = all.filter(function (q) { return q.tag === t; });
    } else list = all.filter(function (q) { return q.difficulty === mode; });
    var cap = (modeInfo(lectureId, mode) || MODES.all).target;
    return list.slice(0, cap);
  }

  function lectureStats(lectureId) {
    var qs = questions(lectureId);
    var answers = lectureRecord(lectureId).answers || {};
    var answered = 0;
    var correct = 0;
    // answers are stored by question id, so the counts hold before the bank loads
    Object.keys(answers).forEach(function (id) {
      var a = answers[id];
      if (!a) return;
      answered += 1;
      if (a.correct) correct += 1;
    });
    var total = qs.length || catalogueCount(lectureId);
    return { total: total, answered: answered, correct: correct, answers: answers, loaded: qs.length > 0 };
  }

  function subjectStats(subject) {
    var out = { lectures: (subject.lectures || []).length, total: 0, answered: 0, correct: 0 };
    (subject.lectures || []).forEach(function (l) {
      var st = lectureStats(l.id);
      out.total += st.total;
      out.answered += st.answered;
      out.correct += st.correct;
    });
    return out;
  }

  function lecturePages(lecture) {
    if (lecture.pages) return lecture.pages;
    var nums = questions(lecture.id)
      .map(function (q) { return q.page; })
      .filter(function (n) { return typeof n === 'number'; });
    if (!nums.length) return '';
    var min = Math.min.apply(null, nums);
    var max = Math.max.apply(null, nums);
    return min === max ? String(min) : min + '-' + max;
  }

  function pagesText(range) {
    if (!range) return '';
    return 'Book p. ' + esc(range);
  }

  /* ================= helpers ================= */

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pct(part, whole) {
    if (!whole) return 0;
    return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
  }

  function view() { return document.getElementById('view'); }

  function backLink(href, label) {
    return '<a class="back" href="' + href + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>' +
      '<span>' + esc(label) + '</span></a>';
  }

  function chevron() {
    return '<svg class="row__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6l6 6-6 6"/></svg>';
  }

  var WA_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.47-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.06 2.87 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35Z"/><path d="M12.05 1.9A10.02 10.02 0 0 0 3.5 17.03L1.9 22.1l5.2-1.52A10.02 10.02 0 1 0 12.05 1.9Zm0 1.8a8.22 8.22 0 1 1-4.2 15.27l-.33-.19-3.03.88.9-2.94-.2-.33A8.22 8.22 0 0 1 12.05 3.7Z"/></svg>';

  var VITALS = '<svg class="vitals" viewBox="0 0 24 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 6h4.4l1.7-4 2.6 8 1.9-6 1.5 2H23"/></svg>';
  var LOCK = '<svg class="lockicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  var TRACE = '<svg class="trace" viewBox="0 0 300 40" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M0 20h58l7-9 6 18 7-26 8 32 6-15h44l6-7 5 14 6-20 7 26 6-13h144"/></svg>';

  var COLLAR = '<svg class="collar" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 L50 11 L100 0" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';

  var TG_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.6 4.3 18.5 19c-.2 1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.1 12.2l-4.8-1.5c-1-.3-1-1 .2-1.5L20 3.2c.9-.3 1.6.2 1.6 1.1Z"/></svg>';

  /* ================= router ================= */

  var landing = document.getElementById('landing');
  var appShell = document.getElementById('app');
  var brandLink = document.getElementById('brandLink');
  var userChip = document.getElementById('userChip');
  var topbar = document.getElementById('topbar');

  function parseRoute() {
    var raw = (location.hash || '').replace(/^#\/?/, '');
    var query = {};
    var qAt = raw.indexOf('?');
    if (qAt >= 0) {
      raw.slice(qAt + 1).split('&').forEach(function (pair) {
        var bits = pair.split('=');
        if (bits[0]) query[decodeURIComponent(bits[0])] = decodeURIComponent(bits[1] || '');
      });
      raw = raw.slice(0, qAt);
    }
    return { parts: raw.split('/').filter(Boolean), query: query };
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  /* a sign-in hands us the session, and the router has to know about it before
     it renders: otherwise the subjects route can paint one frame early, see
     nobody signed in, and bounce the person straight back to the form. */
  function enterWithSession(fresh) {
    if (fresh && !signedIn()) {
      session = fresh;
      cloud = readCachedProgress(fresh.user.id);
      loadProgress().then(function () { touchPresence(true); return checkAdmin(); }).then(function () {
        render(true);
        adminEnter();
      });
    }
    go('#/subjects');
  }

  function render(keepScroll) {
    var route = parseRoute();
    var authed = signedIn();

    // any sheet that was open belongs to the page being replaced: drop its
    // scroll lock here, or the next screen arrives frozen and cannot scroll
    document.documentElement.classList.remove('is-locked');

    userChip.hidden = !authed;
    var pill = document.getElementById('mePill');
    if (pill) {
      pill.hidden = !authed;
      if (authed) {
        var pillName = document.getElementById('mePillName');
        var nm = (displayName() || 'you').split(/\s+/)[0];
        if (pillName) pillName.textContent = nm;
      }
    }
    paintAvatar(authed);
    topbar.classList.toggle('is-signed', authed);
    brandLink.setAttribute('href', authed ? '#/subjects' : '#/');

    // the front page is the entrance: it opens for everyone, signed in or not
    if (!route.parts.length) {
      landing.hidden = false;
      appShell.hidden = true;
      paintLanding(authed);
      if (!keepScroll) window.scrollTo(0, 0);
      return;
    }

    if (!authed) {
      landing.hidden = false;
      appShell.hidden = true;
      paintLanding(false);
      location.replace('#/');
      return;
    }

    landing.hidden = true;
    appShell.hidden = false;

    var p = route.parts;

    // a lecture's questions are fetched when that lecture is opened, not before
    var bankId = (p[0] === 'l' || p[0] === 'q' || p[0] === 'r' || p[0] === 'v') ? p[1] : null;
    if (bankId && !bankLoaded(bankId)) {
      var here = location.hash;
      loadBank(bankId).then(function () {
        if (location.hash === here) render(true);
      });
      if (p[0] !== 'l') {
        document.getElementById('view').innerHTML = loadingScreen();
        return;
      }
    }
    var html;

    if (p[0] === 'subjects') {
      html = viewSubjects();
    } else if (p[0] === 's' && p[1]) {
      html = viewSubject(p[1]);
    } else if (p[0] === 'l' && p[1]) {
      html = viewLecture(p[1]);
    } else if (p[0] === 'me') {
      html = viewMe();
    } else if (p[0] === 'admin' && p[1]) {
      html = isAdmin ? viewAdminStudent(p[1]) : notFound();
    } else if (p[0] === 'admin') {
      html = isAdmin ? viewAdmin() : notFound();
    } else if (p[0] === 'v' && p[1]) {
      html = viewReview(p[1], route.query);
    } else if (p[0] === 'q' && p[1] && p[2]) {
      html = viewQuiz(p[1], p[2], route.query);
    } else if (p[0] === 'r' && p[1] && p[2]) {
      html = viewResult(p[1], p[2]);
    } else {
      html = notFound();
    }

    view().innerHTML = html;
    markNewQuestion();
    bind(route);
    if (!keepScroll) window.scrollTo(0, 0);
  }

  // a card only slides in when the question itself changed, never when the same
  // question re-renders because an answer was picked
  var lastQuestionKey = '';

  function markNewQuestion() {
    var card = document.querySelector('#view .qcard--quiz');
    if (!card) { lastQuestionKey = ''; return; }
    var key = card.getAttribute('data-q') || '';
    if (key && key !== lastQuestionKey) {
      card.classList.add('is-new');
      lastQuestionKey = key;
    }
  }

  window.addEventListener('hashchange', function () { render(); });

  document.addEventListener('click', function (e) {
    var t = e.target;
    while (t && t !== document && !(t.className && String(t.className).indexOf('sec__toggle') !== -1)) t = t.parentNode;
    if (!t || t === document) return;
    e.preventDefault();
    toggleSection(t);
  });

  /* ================= views ================= */

  function pageHead(title, en, sub, back) {
    var html = '<div class="page">';
    if (back) html += backLink(back.href, back.label);
    html += '<header class="page__head">';
    html += '<h1 class="page__title">' + esc(title) + '</h1>';
    if (en) html += '<p class="page__en">' + esc(en) + '</p>';
    if (sub) html += '<p class="page__sub">' + sub + '</p>';
    html += '</header>';
    return html;
  }

  function loadingScreen() {
    return '<div class="page"><div class="loading">' + VITALS +
      '<span>Loading questions</span></div></div>';
  }

  /* the front page is the way in, always. A signed-in visitor gets one
     deliberate button, and the form stays there for anyone else. Nothing
     moves them by itself. */
  function paintLanding(authed) {
    var authCard = document.getElementById('authCard');
    var ctaStart = document.getElementById('ctaStart');
    var ctaSignin = document.getElementById('ctaSignin');
    var cont = document.getElementById('continueBtn');

    if (authCard) authCard.hidden = false;
    if (ctaStart) ctaStart.hidden = authed;
    if (ctaSignin) ctaSignin.hidden = authed;
    if (!cont) return;
    cont.hidden = !authed;
    if (!authed) return;

    var u = currentUser();
    var name = displayName() || 'you';
    var first = name.split(/\s+/)[0];
    var ini = initialsOf(name, u && u.email);
    var hue = String(hueOf((u && u.id) || name));

    var label = document.getElementById('continueLabel');
    if (label) label.textContent = 'Continue as ' + first;
    var cIni = document.getElementById('continueInitials');
    if (cIni) cIni.textContent = ini;
    var cAv = document.getElementById('continueAvatar');
    if (cAv) cAv.style.setProperty('--me-hue', hue);
    paintContinuePhoto(u && u.id);
  }

  function paintContinuePhoto(uid) {
    var img = document.getElementById('continuePhoto');
    if (!img || !uid) return;
    var probe = new Image();
    probe.onload = function () {
      img.src = probe.src;
      img.hidden = false;
    };
    probe.onerror = function () {
      img.hidden = true;
      img.removeAttribute('src');
    };
    probe.src = avatarUrl(uid);
  }

  function notFound() {
    return '<div class="page"><header class="page__head"><h1 class="page__title">Page not found</h1>' +
      '<p class="page__sub">Go back to the subjects and start from there.</p></header>' +
      '<a class="btn btn--primary" href="#/subjects">All subjects</a></div>';
  }

  function viewSubjects() {
    var user = { name: displayName() };
    var html = '<div class="page">';

    html += '<header class="page__head">';
    html += '<p class="hello">Hi <span class="hello__name">' + esc(user.name) + '</span></p>';
    html += '<h1 class="page__title">Choose your subject</h1>';
    html += '<p class="page__sub">Each subject lists its lectures in order, and every lecture has its questions.</p>';
    html += '</header>';

    html += '<div class="stack">';
    subjects().forEach(function (s) { html += subjectCard(s); });
    html += '</div>';

    html += '<div class="page__foot">';
    if (isAdmin) html += '<a class="linkbtn" href="#/admin">Admin</a><span class="foot__dot">·</span> ';
    html += '<button class="linkbtn" type="button" id="signOut">Sign out</button></div>';
    html += suggestCard();
    html += '</div>';
    return html;
  }

  function subjectCard(s) {
    var st = subjectStats(s);
    var meta = st.lectures + ' lectures';
    if (st.total) meta += ' · ' + st.total + ' questions available';
    else meta += ' · Questions are still being added';

    var bar = st.answered
      ? '<span class="subj__bar"><span class="subj__bar-fill" style="--w:' + pct(st.answered, st.total) + '%"></span></span>'
      : '';

    var body = '<span class="subj__body">' +
      '<span class="subj__name">' + esc(s.name_en) +
      (s.done ? ' <span class="subj__done">(Done \ud83c\udf89\ud83d\udea8)</span>' : '') + '</span>' +
      '<span class="subj__meta">' + meta + '</span>' +
      bar +
      '</span>';

    if (!s.available) {
      return '<div class="subj subj--soon">' +
        '<span class="subj__icon" aria-hidden="true">' + subjectIcon(s.id) + '</span>' +
        body + '<span class="pill">Soon</span></div>';
    }

    return '<a class="subj" href="#/s/' + esc(s.id) + '" style="--i:' + (s.order || 0) + '">' +
      '<span class="subj__icon" aria-hidden="true">' + subjectIcon(s.id) + '</span>' +
      body + chevron() + '</a>';
  }

  function bookIcon() {
    // a chart page with a pulse across it
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M6.2 3.6h7.3L18 8.1v11.1a1.2 1.2 0 0 1-1.2 1.2H6.2A1.2 1.2 0 0 1 5 19.2V4.8a1.2 1.2 0 0 1 1.2-1.2z"/>' +
      '<path d="M13.4 3.6v4.6H18"/>' +
      '<path d="M8 15.6h1.7l1-2.4 1.6 4 1.1-2.3h1.7"/></svg>';
  }

  // each subject shows its own book cover, so a student finds a subject by the
  // book they already carry before reading the name
  var SUBJECT_COVER = {
    'adult-nursing': 'assets/subjects/adult-nursing.jpg',
    'pathology': 'assets/subjects/pathology.jpg',
    'internal-medicine': 'assets/subjects/internal-medicine.jpg',
    'nutrition': 'assets/subjects/nutrition.jpg',
    'cognitive': 'assets/subjects/cognitive.jpg',
    'communication': 'assets/subjects/communication.jpg',
    'english': 'assets/subjects/english.jpg'
  };

  function subjectIcon(id) {
    var src = SUBJECT_COVER[id];
    if (!src) return bookIcon();
    return '<img src="' + src + '?v=' + (window.QBANK_V || '1') + '" alt="" loading="lazy" decoding="async">';
  }

  function suggestCard() {
    var tgHref = CONTACTS.telegram || '#';
    return '<section class="suggest">' +
      '<h2 class="suggest__title">Got a suggestion?</h2>' +
      '<p class="suggest__text">Send it to me and I will add it to the site.</p>' +
      '<div class="support__row">' +
      '<a class="support__btn support__btn--wa" href="' + esc(CONTACTS.whatsapp) + '" target="_blank" rel="noopener" aria-label="Send a suggestion on WhatsApp">' + WA_ICON + '</a>' +
      '<a class="support__btn support__btn--tg" id="tgChip" href="' + esc(tgHref) + '"' + (CONTACTS.telegram ? ' target="_blank" rel="noopener"' : '') + ' aria-label="Send a suggestion on Telegram">' + TG_ICON + '</a>' +
      '</div></section>';
  }

  function viewSubject(subjectId) {
    var s = subjectById(subjectId);
    if (!s) return notFound();

    var st = subjectStats(s);
    var bits = [st.lectures + ' lectures'];
    bits.push(st.total ? st.total + ' questions' : 'Questions are still being added');
    if (st.answered) bits.push('Answered ' + st.answered + ' · ' + st.correct + ' correct');

    var html = pageHead(s.name_en, '', bits.join(' · '), { href: '#/subjects', label: 'All subjects' });

    html += summariesBlock(s.id);

    var rows = '';
    (s.lectures || []).forEach(function (l, i) { rows += lectureRow(l, i); });
    html += secSection(s.id, 'questions', 'Questions', (s.lectures || []).length, '<ol class="lectures">' + rows + '</ol>');
    html += '</div>';
    return html;
  }

  /* ---------- collapsible sections ----------
     A subject page opens as a short list of section rows; what is inside a
     section only appears once that row is tapped. Which rows are open is
     remembered per subject, so coming back from a PDF leaves them open. */
  function openSections(subjectId) {
    try {
      var raw = localStorage.getItem('qb_sec_' + subjectId);
      var list = raw ? JSON.parse(raw) : [];
      return Object.prototype.toString.call(list) === '[object Array]' ? list : [];
    } catch (e) { return []; }
  }

  function secIsOpen(subjectId, key) {
    return openSections(subjectId).indexOf(key) !== -1;
  }

  function secSection(subjectId, key, label, count, inner) {
    var open = secIsOpen(subjectId, key);
    return '<section class="sec' + (open ? ' sec--open' : '') + '">' +
      '<button type="button" class="sec__toggle" data-sec="' + esc(key) + '" data-subject="' + esc(subjectId) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
      '<span class="sec__name">' + esc(label) + '</span>' +
      (count ? '<span class="sec__count">' + count + '</span>' : '') +
      '<svg class="sec__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button>' +
      '<div class="sec__body"' + (open ? '' : ' hidden') + '>' + inner + '</div>' +
      '</section>';
  }

  function toggleSection(btn) {
    var sec = btn.parentNode;
    if (!sec) return;
    var body = sec.querySelector('.sec__body');
    var open = sec.classList.toggle('sec--open');
    if (body) body.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');

    var id = btn.getAttribute('data-subject');
    var key = btn.getAttribute('data-sec');
    if (!id || !key) return;
    try {
      var list = openSections(id).filter(function (k) { return k !== key; });
      if (open) list.push(key);
      localStorage.setItem('qb_sec_' + id, JSON.stringify(list));
    } catch (e) {}
  }

  /* ---------- lecture summaries ----------
     PDFs live in the public summaries bucket, so a link opens the file in the
     phone's own viewer with nothing to sign in to. One line in
     data/summaries.js is all it takes to put a summary on this page. */
  var SUMMARIES_BASE = 'https://fhknehpuzzqfavzpglth.supabase.co/storage/v1/object/public/summaries/';

  function summariesBlock(subjectId) {
    var all = window.QBANK_SUMMARIES || {};
    var pack = all[subjectId];
    if (!pack) return '';

    var rows = '';
    (pack.lectures || []).forEach(function (x) {
      rows += '<li><a class="sum" href="' + SUMMARIES_BASE + x.file + '?v=' + (window.QBANK_V || '1') + '" target="_blank" rel="noopener">' +
        '<span class="sum__no">' + esc(x.n) + '</span>' +
        '<span class="sum__body"><span class="sum__name">' + esc(x.title) + '</span>' +
        '<span class="sum__meta">Book p. ' + esc(x.pages) + '</span></span>' +
        '<span class="sum__pdf">PDF</span></a></li>';
    });
    if (pack.subject) {
      rows += '<li><a class="sum sum--all" href="' + SUMMARIES_BASE + pack.subject.file + '?v=' + (window.QBANK_V || '1') + '" target="_blank" rel="noopener">' +
        '<span class="sum__no">\u2605</span>' +
        '<span class="sum__body"><span class="sum__name">' + esc(pack.subject.title) + '</span>' +
        '<span class="sum__meta">The whole subject in one file</span></span>' +
        '<span class="sum__pdf">PDF</span></a></li>';
    }
    (pack.extras || []).forEach(function (x) {
      rows += '<li><a class="sum sum--extra" href="' + SUMMARIES_BASE + x.file + '" target="_blank" rel="noopener">' +
        '<span class="sum__no">\u270e</span>' +
        '<span class="sum__body"><span class="sum__name">' + esc(x.title) + '</span>' +
        '<span class="sum__meta">' + esc(x.meta || '') + '</span></span>' +
        '<span class="sum__pdf">PDF</span></a></li>';
    });
    if (!rows) return '';

    var count = (pack.lectures || []).length + (pack.subject ? 1 : 0) + (pack.extras || []).length;
    return secSection(subjectId, 'summaries', 'Lecture summaries', count, '<ol class="sums">' + rows + '</ol>');
  }

  function lectureRow(lecture, index) {
    var st = lectureStats(lecture.id);
    var num = String(index + 1).padStart(2, '0');
    var hasQ = st.total > 0;
    var range = lecturePages(lecture);

    var meta = !hasQ ? 'Questions are still being added'
      : st.answered ? 'Answered ' + st.answered + ' of ' + st.total + ' · ' + st.correct + ' correct'
      : st.total + ' questions';

    var bar = st.answered
      ? '<span class="lec__bar"><span class="lec__bar-fill" style="--w:' + pct(st.answered, st.total) + '%"></span><span class="lec__dot" style="inset-inline-start:' + pct(st.answered, st.total) + '%"></span></span>'
      : '';

    var pages = range ? '<span class="lec__pages">p. ' + esc(range) + '</span>' : '';

    var body = '<span class="lec__body">' +
      '<span class="lec__top"><span class="lec__name">' + esc(lecture.name_en) + '</span>' + pages + '</span>' +
      '<span class="lec__meta">' + meta + '</span>' +
      bar +
      '</span>';

    if (!hasQ) {
      return '<li><div class="lec lec--soon" style="--i:' + index + '">' +
        '<span class="lec__no">' + num + '</span>' + body + '</div></li>';
    }

    return '<li><a class="lec" href="#/l/' + esc(lecture.id) + '" style="--i:' + index + '">' +
      '<span class="lec__no">' + num + '</span>' + body + chevron() + '</a></li>';
  }

  /* a reading passage sits above its own questions, closed once he has seen it */
  function passageBlock(lectureId, open) {
    var pack = (window.QBANK_PASSAGES || {})[lectureId];
    if (!pack) return '';
    return '<details class="passage"' + (open ? ' open' : '') + '>' +
      '<summary class="passage__sum">' +
      '<span class="passage__kick">The passage</span>' +
      '<span class="passage__title">' + esc(pack.title || '') + '</span>' +
      '<span class="passage__hint">' + (open ? 'tap to fold' : 'tap to read') + '</span>' +
      '</summary>' +
      '<div class="passage__body">' + esc(pack.text || '') + '</div>' +
      '</details>';
  }

  function viewLecture(lectureId) {
    var found = findLecture(lectureId);
    if (!found) return notFound();

    var lecture = found.lecture;
    var st = lectureStats(lectureId);
    var rec = lectureRecord(lectureId);

    var bits = [];
    var range = lecturePages(lecture);
    if (range) bits.push(pagesText(range));
    bits.push(st.total ? st.total + ' questions available' : 'Questions are still being added');

    var html = pageHead(lecture.name_en, '', bits.join(' · '),
      { href: '#/s/' + found.subject.id, label: found.subject.name_en });
    html += passageBlock(lectureId, false);

    var tags = tagsOf(lectureId);
    var split = tags.length > 1;

    // resume
    if (st.answered && !split) {
      var set = buildSet(lectureId, 'all');
      var next = -1;
      for (var i = 0; i < set.length; i++) {
        if (!st.answers[set[i].id]) { next = i; break; }
      }
      if (next >= 0) {
        html += '<a class="resume" href="#/q/' + esc(lectureId) + '/all?i=' + next + '">' +
          '<span class="resume__label">Pick up where you left off</span>' +
          '<span class="resume__meta">Question ' + (next + 1) + ' of ' + set.length + '</span>' +
          '<span class="resume__go">' + chevron() + '</span></a>';
      } else {
        html += '<a class="resume" href="#/r/' + esc(lectureId) + '/all">' +
          '<span class="resume__label">See your result</span>' +
          '<span class="resume__meta">All ' + set.length + ' answered</span>' +
          '<span class="resume__go">' + chevron() + '</span></a>';
      }
    }

    // the action sits in the middle of whatever space is left, so a short
    // lecture screen reads as a start screen instead of a half-empty page
    html += '<div class="start">';
    if (st.total && !split) {
      html += '<a class="btn btn--primary btn--block btn--start" href="#/q/' + esc(lectureId) + '/all">' +
        (st.total === 1 ? 'Start' : 'Start the ' + st.total + ' questions') + '</a>';
    } else if (!st.total) {
      html += '<p class="empty">Questions for this lecture are still being added.</p>';
    }
    if (split) {
      html += '<section class="types"><h2 class="types__head">Each type on its own</h2>';
      tags.forEach(function (t) {
        var done = questions(lectureId).filter(function (q) {
          return q.tag === t.tag && st.answers[q.id];
        }).length;
        html += '<a class="types__row" href="#/q/' + esc(lectureId) + '/tag:' + encodeURIComponent(t.tag) + '">' +
          '<span class="types__name">' + esc(t.tag) + '</span>' +
          '<span class="types__meta">' + t.count + ' questions' + (done ? ' · ' + done + ' done' : '') + '</span>' +
          chevron() + '</a>';
      });
      html += '</section>';
    }
    var missed = reviewSet(lectureId).length;
    if (missed) {
      html += '<a class="wronglink" href="#/v/' + esc(lectureId) + '">' +
        '<span class="wronglink__label">Questions you got wrong</span>' +
        '<span class="wronglink__meta">' + missed + (missed === 1 ? ' question' : ' questions') + '</span>' +
        chevron() + '</a>';
    }
    html += '</div>';

    html += '</div>';
    return html;
  }

  /* ================= the student's own page =================
     Built entirely from the progress this device already holds and syncs to
     their own row: no server call, no admin function, nothing they cannot see. */

  function viewMe() {
    var html = pageHead('My progress', '', 'Everything you have answered, weakest first.',
      { href: '#/subjects', label: 'All subjects' });
    html += '<div class="mepage" id="meBody"><p class="empty">Loading…</p></div></div>';
    return html;
  }

  function meRow(lecture, answered, correct) {
    var pct = pctOf(correct, answered);
    return {
      id: lecture.id,
      name: lecture.name_en || lecture.id,
      answered: answered,
      correct: correct,
      pct: pct
    };
  }

  /* one entry per subject that has anything answered in it, and inside it one
     row per lecture, both weakest first */
  function myProgress() {
    var out = [];
    subjects().forEach(function (sub) {
      var rows = [];
      var answered = 0;
      var correct = 0;
      (sub.lectures || []).forEach(function (l) {
        var st = lectureStats(l.id);
        if (!st.answered) return;
        rows.push(meRow(l, st.answered, st.correct));
        answered += st.answered;
        correct += st.correct;
      });
      if (!rows.length) return;
      rows.sort(function (a, b) { return a.pct - b.pct || a.name.localeCompare(b.name); });
      var total = 0;
      (sub.lectures || []).forEach(function (l) { total += l.count || 0; });
      out.push({
        id: sub.id,
        name: sub.name_en || sub.id,
        answered: answered,
        correct: correct,
        pct: pctOf(correct, answered),
        total: total,
        rows: rows
      });
    });
    out.sort(function (a, b) { return a.pct - b.pct || a.name.localeCompare(b.name); });
    return out;
  }

  function meHtml(groups) {
    var u = currentUser();
    var name = displayName() || 'you';
    var totalAnswered = 0;
    var totalCorrect = 0;
    groups.forEach(function (g) { totalAnswered += g.answered; totalCorrect += g.correct; });

    var html = '<div class="me__profile">' +
      avatarChip((u && u.id) || name, name, u && u.email, 'xl') +
      '<div class="me__who">' +
      '<p class="me__name">' + esc(name) + '</p>' +
      '<p class="me__mail" dir="ltr">' + esc((u && u.email) || '') + '</p>' +
      '</div>' +
      '</div>' +
      '<p class="me__numbers">' + totalAnswered + ' answered · ' + totalCorrect + ' correct · ' +
      (totalAnswered ? pctOf(totalCorrect, totalAnswered) + '% right' : 'nothing answered yet') + '</p>';

    if (!groups.length) {
      return html + '<div class="me__empty">' +
        '<p class="me__emptytitle">You have not answered anything yet.</p>' +
        '<p class="me__emptytext">Pick a lecture, answer a few questions, and this page fills up with where you are strong and where to go back to.</p>' +
        '<a class="btn btn--primary me__emptybtn" href="#/subjects">Go to the subjects</a>' +
        '</div>';
    }

    groups.forEach(function (g) {
      html += '<section class="me__subj">' +
        '<div class="me__subjhead">' +
        '<a class="me__subjname" href="#/s/' + esc(g.id) + '">' + esc(g.name) + '</a>' +
        '<span class="me__subjscore">' + g.correct + ' / ' + g.answered +
        ' <em class="me__subjpct">' + g.pct + '%</em></span>' +
        '</div>' +
        '<span class="me__bar"><span class="me__bar-fill" style="inline-size:' + g.pct + '%"></span></span>' +
        '<p class="me__coverage">' + g.answered + ' of ' + g.total + ' answered</p>' +
        '<ol class="adm__lecs me__lecs">';

      g.rows.forEach(function (r, i) {
        html += '<li class="adm__lec">' +
          '<span class="adm__lecrow">' +
          '<a class="adm__lecname" href="#/l/' + esc(r.id) + '">' + esc(r.name) +
          (i === 0 && r.pct < 100 ? ' <em class="adm__weak">weakest</em>' : '') + '</a>' +
          '<span class="adm__lecnum">' + r.correct + ' / ' + r.answered + ' · ' + r.pct + '%</span>' +
          '</span>' +
          '<span class="adm__bar"><span class="adm__bar-fill" style="inline-size:' + r.pct + '%"></span></span>' +
          '</li>';
      });

      html += '</ol></section>';
    });

    return html;
  }

  function bindMe() {
    var box = document.getElementById('meBody');
    if (!box) return;
    var groups = myProgress();
    box.innerHTML = meHtml(groups);
    paintAdminAvatars(box);
  }

  /* ================= admin views ================= */

  /* ---------- the admin sees everyone's photo ----------
     The same public object the header reads: <user id>/avatar.jpg in the
     avatars bucket. Every circle paints the initials first and swaps in the
     photo only once the file has arrived, so a slow or missing image never
     holds up the list and nobody with no photo shows a broken box. */
  function avatarChip(uid, name, email, size) {
    return '<span class="ava ava--' + size + '" style="--me-hue:' + hueOf(uid || name || '') + '">' +
      '<span class="ava__in">' + esc(initialsOf(name, email)) + '</span>' +
      '<img class="ava__img" alt="" loading="lazy" decoding="async" data-ava="' + esc(uid || '') + '">' +
      '</span>';
  }

  // hand the images their source after the markup is in the page
  function paintAdminAvatars(root, onPhoto) {
    if (!root) return;
    var imgs = root.querySelectorAll('img[data-ava]');
    Array.prototype.forEach.call(imgs, function (img) {
      var uid = img.getAttribute('data-ava');
      if (!uid) return;
      var box = img.parentNode;
      img.addEventListener('load', function () {
        if (box) box.classList.add('is-photo');
        if (onPhoto) onPhoto(uid, box);
      });
      img.addEventListener('error', function () {
        if (box) box.classList.remove('is-photo');
      });
      img.src = avatarUrl(uid);
    });
  }

  function viewAdmin() {
    var html = pageHead('Students', '', 'Everyone who signed up, what they did, and how they scored.',
      { href: '#/subjects', label: 'All subjects' });
    html += '<div class="adm" id="admList"><p class="empty">Loading…</p></div>';
    html += '</div>';
    return html;
  }

  function viewAdminStudent(userId) {
    var html = pageHead('Student', '', '',
      { href: '#/admin', label: 'All students' });
    html += '<div class="adm" id="admOne"><p class="empty">Loading…</p></div>';
    html += '</div>';
    return html;
  }

  function adminListHtml(rows) {
    if (!rows.length) return '<p class="empty">No accounts yet.</p>';

    var answered = 0;
    var correct = 0;
    rows.forEach(function (r) { answered += r.answered || 0; correct += r.correct || 0; });

    var html = '<p class="adm__sum">' + rows.length + (rows.length === 1 ? ' student' : ' students') +
      ' · ' + answered + ' answered · ' + pctOf(correct, answered) + '% right overall</p>';

    html += '<div class="adm__list">';
    var meRow = currentUser();
    var myRowId = meRow ? meRow.id : null;
    rows.forEach(function (r) {
      var pct = pctOf(r.correct || 0, r.answered || 0);
      var badge = (myRowId && r.user_id === myRowId) ? ' <em class="adm__badge">Admin</em>' : '';
      html += '<a class="adm__card" href="#/admin/' + esc(r.user_id) + '">' +
        '<span class="adm__top">' +
        '<span class="adm__who">' + avatarChip(r.user_id, r.name, r.email, 'sm') +
        '<span class="adm__name">' + esc(r.name || 'No name') + badge + '</span></span>' +
        '<span class="adm__pct">' + (r.answered ? pct + '%' : '—') + '</span>' +
        '</span>' +
        '<span class="adm__mail" dir="ltr">' + esc(r.email || '') + '</span>' +
        '<span class="adm__meta">Signed up ' + esc(fmtDate(r.signed_up)) + ' · active ' + esc(fmtAgo(r.last_active)) + '</span>' +
        '<span class="adm__stats">' + (r.lectures || 0) + ' lectures · ' + (r.answered || 0) +
        ' answered · ' + (r.correct || 0) + ' correct</span>' +
        '</a>';
    });
    html += '</div>';
    return html;
  }

  function adminStudentHtml(student, detail) {
    if (!student) return '<p class="empty">That account is not in the list any more.</p>';

    var answered = student.answered || 0;
    var correct = student.correct || 0;

    var html = '<div class="adm__one">' +
      '<div class="adm__head">' +
      avatarChip(student.user_id, student.name, student.email, 'lg') +
      '<div class="adm__id">' +
      '<p class="adm__name">' + esc(student.name || 'No name') + ((currentUser() && student.user_id === currentUser().id) ? ' <em class="adm__badge">Admin</em>' : '') + '</p>' +
      '<p class="adm__mail" dir="ltr">' + esc(student.email || '') + '</p>' +
      '<p class="adm__meta">Signed up ' + esc(fmtDate(student.signed_up)) + ' · active ' + esc(fmtAgo(student.last_active)) + '</p>' +
      '</div>' +
      '</div>' +
      '<p class="adm__stats">' + answered + ' answered · ' + correct + ' correct · ' +
      (answered ? pctOf(correct, answered) + '% right' : 'nothing answered yet') + '</p>' +
      '<div class="adm__photo" id="photoTools" hidden></div>' +
      '</div>';

    // the last thing on the page, and the only action that cannot be undone.
    // never on your own account: the server refuses it, and offering it would be a lie
    var meNow = currentUser();
    var isMe = !!(meNow && student.user_id && meNow.id === student.user_id);
    var danger = isMe ? '' : '<section class="adm__danger" id="kickZone" hidden>' +
      '<h2 class="adm__dangertitle">Remove this student</h2>' +
      '<p class="adm__dangertext">Deleting the account also deletes their progress and their photo, ' +
      'and it cannot be undone. Their email can sign up again afterwards, as a new account with nothing in it.</p>' +
      '<button type="button" class="adm__kick" id="kickBtn">Remove ' + esc(student.name || 'this student') + '</button>' +
      '</section>';

    if (!detail.length) {
      return html + '<p class="empty">No answers stored for this student yet.</p>' + danger;
    }

    var rows = detail.map(function (d) {
      var found = findLecture(d.lecture_id);
      return {
        name: found ? found.lecture.name_en : d.lecture_id,
        answered: d.answered || 0,
        correct: d.correct || 0,
        pct: pctOf(d.correct || 0, d.answered || 0)
      };
    }).sort(function (a, b) { return a.pct - b.pct; });

    html += '<h2 class="sec__label">Weakest first</h2><ol class="adm__lecs">';
    rows.forEach(function (r, i) {
      html += '<li class="adm__lec">' +
        '<span class="adm__lecrow">' +
        '<span class="adm__lecname">' + esc(r.name) + (i === 0 && r.pct < 100 ? ' <em class="adm__weak">weakest</em>' : '') + '</span>' +
        '<span class="adm__lecnum">' + r.correct + '/' + r.answered + ' · ' + r.pct + '%</span>' +
        '</span>' +
        '<span class="adm__bar"><span class="adm__bar-fill" style="inline-size:' + r.pct + '%"></span></span>' +
        '</li>';
    });
    html += '</ol>';

    // the last thing on the page, and the only action that cannot be undone.
    // never on your own account: the server refuses it, and offering it would be a lie
    return html + danger;
  }

  /* questions of this lecture that are stored as answered wrong, in book order */
  function reviewSet(lectureId) {
    var answers = lectureRecord(lectureId).answers || {};
    return questions(lectureId).filter(function (q) {
      var a = answers[q.id];
      return a && !a.correct;
    });
  }

  var TICK = '<span class="option__check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4 4 10-9"/></svg></span>';
  var CROSS = '<span class="option__check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></span>';

  /* a read-only pass over the questions he got wrong. nothing here is stored:
     the answer shown is the one already on record, so progress and the count
     stay exactly as they were. */
  function viewReview(lectureId, query) {
    var found = findLecture(lectureId);
    if (!found) return notFound();

    var lecture = found.lecture;
    var set = reviewSet(lectureId);
    var back = { href: '#/l/' + lectureId, label: lecture.name_en };

    if (!set.length) {
      return pageHead(lecture.name_en, '', 'No wrong answers stored for this lecture yet.', back) +
        '<p class="empty">Answer a set first, and whatever you miss shows up here.</p>' +
        '<a class="btn btn--primary btn--block" href="#/l/' + lectureId + '">Back to the lecture</a></div>';
    }

    var index = query.i != null ? parseInt(query.i, 10) : 0;
    if (!(index >= 0 && index < set.length)) index = 0;

    var q = set[index];
    var answers = lectureRecord(lectureId).answers || {};
    var given = answers[q.id] || { picked: -1 };

    var html = '<div class="page">';
    html += backLink(back.href, back.label);
    html += '<div class="quizbar"><span class="quizbar__count">' + VITALS + 'Wrong answer ' + (index + 1) +
      ' of ' + set.length + '</span><span class="quizbar__score">Review</span></div>';

    html += '<article class="qcard qcard--quiz" data-q="' + esc(q.id) + '">';
    html += COLLAR;
    html += '<div class="qcard__rule">' + VITALS + '<span class="qcard__line"></span></div>';
    html += '<h2 class="qcard__question">' + rich(q.q) + '</h2>';
    html += '<ul class="options">';
    q.options.forEach(function (opt, i2) {
      var cls = 'option';
      var mark = '';
      if (i2 === q.answer) { cls += ' is-correct'; mark = TICK; }
      else if (i2 === given.picked) { cls += ' is-wrong'; mark = CROSS; }
      else { cls += ' is-dim'; }
      html += '<li class="' + cls + '"><span class="option__key">' + LETTERS[i2] + '</span>' +
        '<span class="option__text">' + rich(opt) + '</span>' + mark + '</li>';
    });
    html += '</ul>';
    html += revealBlock(q, true);

    var last = index + 1 >= set.length;
    html += '<div class="qfoot qfoot--split">';
    html += index > 0
      ? '<a class="btn btn--ghost" href="#/v/' + esc(lectureId) + '?i=' + (index - 1) + '">Back</a>'
      : '<span class="btn btn--ghost is-off" aria-disabled="true">Back</span>';
    html += last
      ? '<a class="btn btn--primary" href="#/l/' + esc(lectureId) + '">Done</a>'
      : '<a class="btn btn--primary" href="#/v/' + esc(lectureId) + '?i=' + (index + 1) + '">Next</a>';
    html += '</div>';

    html += '</article></div>';
    return html;
  }

  function viewQuiz(lectureId, mode, query) {
    var found = findLecture(lectureId);
    if (!found || !modeInfo(lectureId, mode)) return notFound();

    var set = buildSet(lectureId, mode);
    var lecture = found.lecture;

    if (!set.length) {
      return pageHead(lecture.name_en, '', 'Questions for this lecture are still being added.',
        { href: '#/l/' + lectureId, label: 'Back to the lecture' }) +
        '<a class="btn btn--primary" href="#/l/' + lectureId + '">ارجع للمحاضرة</a></div>';
    }

    var answers = lectureRecord(lectureId).answers || {};
    var index = query.i != null ? parseInt(query.i, 10) : -1;
    if (!(index >= 0 && index < set.length)) {
      index = 0;
      for (var i = 0; i < set.length; i++) {
        if (!answers[set[i].id]) { index = i; break; }
      }
    }

    var q = set[index];
    var given = answers[q.id];
    var correctCount = set.filter(function (item) {
      var a = answers[item.id];
      return a && a.correct;
    }).length;

    var backHref = query.from === 'result' ? '#/r/' + lectureId + '/' + mode : '#/l/' + lectureId;
    var backLabel = query.from === 'result' ? 'Result' : lecture.name_en;

    var html = '<div class="page">';
    html += backLink(backHref, backLabel);

    html += '<div class="quizbar">';
    html += '<span class="quizbar__count">' + VITALS + 'Question ' + (index + 1) + ' of ' + set.length + '</span>';
    html += '<span class="quizbar__score">' + correctCount + ' correct</span>';
    html += '</div>';
    html += '<div class="progress progress--thin"><span class="progress__bar" style="inline-size:' +
      pct(index + (given ? 1 : 0), set.length) + '%"></span></div>';
    html += passageBlock(lectureId, index === 0);

    html += '<article class="qcard qcard--quiz" data-q="' + esc(q.id) + '">';
    html += COLLAR;
    html += '<div class="qcard__rule">' + VITALS + '<span class="qcard__line"></span></div>';
    html += '<h2 class="qcard__question">' + rich(q.q) + '</h2>';

    html += '<div class="options options--live">';
    q.options.forEach(function (opt, i2) {
      var cls = 'option option--btn';
      var mark = '';
      if (given) {
        if (i2 === q.answer) {
          cls += ' is-correct';
          mark = '<span class="option__check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4 4 10-9"/></svg></span>';
        } else if (i2 === given.picked) {
          cls += ' is-wrong';
          mark = '<span class="option__check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></span>';
        } else {
          cls += ' is-dim';
        }
      }
      html += '<button type="button" class="' + cls + '" data-opt="' + i2 + '"' + (given ? ' disabled' : '') + '>' +
        '<span class="option__key">' + LETTERS[i2] + '</span>' +
        '<span class="option__text">' + rich(opt) + '</span>' +
        mark +
        '</button>';
    });
    html += '</div>';

    html += revealBlock(q, !!given);

    // move through the set: back to something already answered, forward again,
    // or jump anywhere from the grid. going back only reads - nothing is stored.
    var last = index + 1 >= set.length;
    function at(i) {
      return '#/q/' + esc(lectureId) + '/' + esc(mode) + '?i=' + i +
        (query.from === 'result' ? '&from=result' : '');
    }

    html += '<div class="qfoot qfoot--nav">';
    html += index > 0
      ? '<a class="btn btn--ghost" href="' + at(index - 1) + '" id="prevBtn">Previous</a>'
      : '<span class="btn btn--ghost is-off" aria-disabled="true">Previous</span>';
    html += '<button class="btn btn--ghost btn--jump" type="button" id="jumpBtn" aria-expanded="false" aria-controls="jumpSheet">' +
      (index + 1) + ' / ' + set.length + '</button>';
    html += last
      ? '<a class="btn btn--primary" href="#/r/' + esc(lectureId) + '/' + esc(mode) + '" id="nextBtn">See result</a>'
      : '<a class="btn btn--primary" href="' + at(index + 1) + '" id="nextBtn">Next</a>';
    html += '</div>';

    var cells = '';
    set.forEach(function (item, i) {
      var done = !!answers[item.id];
      cells += '<a class="jump__cell' + (done ? ' is-done' : '') + (i === index ? ' is-now' : '') +
        '" href="' + at(i) + '">' + (i + 1) + '</a>';
    });

    // the sheet lives outside the card on purpose: the card carries a backdrop
    // filter, which would trap a fixed overlay inside its own box
    var sheet = '<div class="jump" id="jumpSheet" hidden>' +
      '<div class="jump__panel" role="dialog" aria-label="All questions">' +
      '<div class="jump__head"><span class="jump__title">All questions</span>' +
      '<button class="linkbtn" type="button" id="jumpClose">Close</button></div>' +
      '<div class="jump__grid">' + cells + '</div>' +
      '<p class="jump__key"><span class="jump__dot"></span>answered</p>' +
      '</div></div>';

    html += '</article></div>';
    html += sheet;
    return html;
  }

  /* the "اشرحلي" panel. locked until the question has been answered, then
     open with every option explained. */
  function revealBlock(q, open) {
    if (!open) {
      return '<div class="reveal reveal--locked" data-reveal role="button" tabindex="0">' +
        '<div class="reveal__sum">' + VITALS + '<span>اشرحلي</span>' +
        '<span class="reveal__lock">' + LOCK + '</span></div></div>';
    }
    var lines = '';
    if (q.x_ar && q.x_ar.length) {
      lines = '<ul class="expl">';
      q.x_ar.forEach(function (line, i) {
        var right = i === q.answer;
        lines += '<li class="expl__row' + (right ? ' is-right' : '') + '">' +
          '<span class="expl__key">' + LETTERS[i] + '</span>' +
          '<span class="expl__text">' + rich(line) + '</span>' +
          '</li>';
      });
      lines += '</ul>';
    }
    return '<details class="reveal" open>' +
      '<summary class="reveal__sum">' + VITALS + '<span>اشرحلي</span></summary>' +
      '<div class="reveal__body">' + lines +
      '<p class="reveal__en">' + rich(q.why_en) + '</p>' +
      '<p class="reveal__ar" dir="rtl" lang="ar">' + rich(q.why_ar) + '</p>' +
      ((q.page === undefined || q.page === null || q.page === '') ? '' :
        '<p class="reveal__page">' + (typeof q.page === 'number' ? 'Book p. ' : '') + esc(q.page) + '</p>') +
      '</div></details>' +
      '<div class="askai">' +
      '<button class="askai__btn" type="button" data-askai>اشرح بطريقة تانية</button>' +
      '<div class="askai__out" dir="rtl" lang="ar" hidden></div>' +
      '</div>';
  }

  /* the "اشرح بطريقة تانية" button: the written explanation above is the
     curated one; this asks Gemini for a second, simpler pass at the same
     question. The key lives in the edge function, never in this file. */
  var askCache = {};
  var askBank = null;

  function bookOf(id) {
    if (!id) return '';
    if (id.indexOf('cog-') === 0) return 'cognitive';
    return '';
  }

  function questionById(id) {
    if (!askBank) {
      askBank = {};
      var bank = window.QBANK || {};
      for (var k in bank) {
        var list = bank[k];
        if (!list || !list.length) continue;
        for (var i = 0; i < list.length; i++) {
          if (list[i] && list[i].id && !askBank[list[i].id]) askBank[list[i].id] = list[i];
        }
      }
    }
    return askBank[id] || null;
  }

  function plainAi(text) {
    return esc(String(text || ''))
      .replace(/\*\*/g, '')
      .replace(/\n{2,}/g, '<br><br>')
      .replace(/\n/g, '<br>');
  }

  // اشرحلي stays locked until the question is answered: clicking the locked
  // bar does nothing, so the answer cannot be read before it is attempted
  document.addEventListener('click', function (e) {
    var row = e.target.closest ? e.target.closest('[data-reveal]') : null;
    if (!row || !row.classList.contains('reveal--locked')) return;
    e.preventDefault();
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-askai]') : null;
    if (!btn || btn.disabled) return;
    var card = btn.closest('[data-q]');
    var out = card ? card.querySelector('.askai__out') : null;
    if (!card || !out) return;
    var q = questionById(card.getAttribute('data-q'));
    if (!q) return;
    if (askCache[q.id]) { out.innerHTML = askCache[q.id]; out.hidden = false; return; }
    btn.disabled = true;
    out.hidden = false;
    out.innerHTML = '<span class="askai__wait">بيفكر…</span>';
    sb.auth.getSession().then(function (res) {
      var s = res && res.data && res.data.session;
      if (!s) throw new Error('signed out');
      // the explanation is usually already generated and stored, so read it
      // straight from the table; only a question nobody has asked yet pays for
      // the model round trip
      return fetch(SUPABASE_URL + '/rest/v1/explanations?select=body&qid=eq.' + encodeURIComponent(q.id), {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + s.access_token }
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
        if (rows && rows.length && rows[0].body) return { explanation: rows[0].body };
        return fetch(SUPABASE_URL + '/functions/v1/explain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + s.access_token
        },
          body: JSON.stringify({
            qid: q.id,
            book: bookOf(q.id),
            question: q.q,
            options: q.options,
            correct: q.answer,
            page: q.page
          })
        }).then(function (r2) {
          if (!r2.ok) throw new Error('http');
          return r2.json();
        });
      });
    }).then(function (data) {
      var text = (data && data.explanation) || '';
      if (!text) throw new Error('empty');
      askCache[q.id] = '<p>' + plainAi(text) + '</p>';
      out.innerHTML = askCache[q.id];
      btn.disabled = false;
    }).catch(function () {
      out.innerHTML = '<span class="askai__wait">مش عارف أوصل دلوقتي، جرّب تاني بعد شوية.</span>';
      btn.disabled = false;
    });
  });

  function viewResult(lectureId, mode) {
    var found = findLecture(lectureId);
    if (!found || !modeInfo(lectureId, mode)) return notFound();

    var lecture = found.lecture;
    var set = buildSet(lectureId, mode);
    var answers = lectureRecord(lectureId).answers || {};

    if (!set.length) {
      return pageHead(lecture.name_en, '', 'Questions for this lecture are still being added.',
        { href: '#/l/' + lectureId, label: 'Back to the lecture' }) +
        '<a class="btn btn--primary" href="#/l/' + lectureId + '">ارجع للمحاضرة</a></div>';
    }

    var answered = set.filter(function (q) { return answers[q.id]; });
    var correct = answered.filter(function (q) { return answers[q.id].correct; });
    var wrong = answered.filter(function (q) { return !answers[q.id].correct; });
    var score = pct(correct.length, set.length);

    var html = '<div class="page">';
    html += backLink('#/l/' + lectureId, lecture.name_en);
    html += '<header class="page__head">';
    html += '<h1 class="page__title">Your result</h1>';
    html += '</header>';

    if (!answered.length) {
      html += '<p class="empty">You have not started this set yet.</p>';
      html += '<a class="btn btn--primary" href="#/q/' + esc(lectureId) + '/' + mode + '">Start now</a></div>';
      return html;
    }

    html += '<section class="score">';
    html += COLLAR;
    html += '<div class="score__monitor">' + TRACE + '</div>';
    html += '<div class="score__top"><span class="score__big">' + correct.length + '<span class="score__slash">/</span>' + set.length + '</span>';
    html += '<span class="score__pct">' + score + '%</span></div>';
    html += '<div class="score__bar"><span class="score__fill" style="--w:' + score + '%"></span><span class="score__dot" style="inset-inline-start:' + score + '%"></span></div>';
    html += '<p class="score__meta">' + answered.length + ' of ' + set.length +
      ' answered · ' + wrong.length + ' wrong</p>';
    html += '</section>';

    if (wrong.length) {
      html += '<h2 class="sec__label">Questions you got wrong</h2>';
      html += '<ol class="wrong">';
      wrong.forEach(function (q) {
        var idx = set.indexOf(q);
        var picked = answers[q.id].picked;
        html += '<li><a class="wrong__item" href="#/q/' + esc(lectureId) + '/' + mode + '?i=' + idx + '&from=result">' +
          '<span class="wrong__no">' + (idx + 1) + '</span>' +
          '<span class="wrong__body">' +
          '<span class="wrong__q">' + rich(q.q) + '</span>' +
          '<span class="wrong__line wrong__line--bad">Your answer: ' + rich(q.options[picked]) + '</span>' +
          '<span class="wrong__line wrong__line--good">Correct: ' + rich(q.options[q.answer]) + '</span>' +
          '</span></a></li>';
      });
      html += '</ol>';
    } else {
      html += '<p class="score__perfect">No mistakes. Nice.</p>';
    }

    html += '<div class="result__actions">';
    html += '<button class="btn btn--ghost btn--block" type="button" id="retryBtn">Try this set again</button>';
    html += '<a class="btn btn--primary btn--block" href="#/l/' + esc(lectureId) + '">Back to the lecture</a>';
    html += '</div></div>';
    return html;
  }

  /* ================= binding ================= */

  function bind(route) {
    var p = route.parts;

    var signOutBtn = document.getElementById('signOut');
    if (signOutBtn) {
      signOutBtn.addEventListener('click', function () {
        flushAll();
        sb.auth.signOut().then(function () {
          session = null;
          cloud = {};
          dirty = {};
          resetLandingForm();
          go('#/');
          render();
        });
      });
    }

    var tg = document.getElementById('tgChip');
    if (tg && !CONTACTS.telegram) {
      tg.addEventListener('click', function (e) { e.preventDefault(); });
    }

    if (p[0] === 'me') bindMe();
    if (p[0] === 'admin') bindAdmin(p[1]);
    if (p[0] === 'q' && p[1] && p[2]) bindQuiz(p[1], p[2], route.query);
    if (p[0] === 'r' && p[1] && p[2]) bindResult(p[1], p[2]);
  }

  function bindAdmin(userId) {
    var box = document.getElementById(userId ? 'admOne' : 'admList');
    if (!box) return;
    removingFor = userId || null;
    kicking = null;

    if (userId) {
      Promise.all([sb.rpc('admin_students'), sb.rpc('admin_student_detail', { target: userId })]).then(function (out) {
        var list = (out[0] && out[0].data) || [];
        var detail = (out[1] && out[1].data) || [];
        var student = null;
        list.forEach(function (r) { if (r.user_id === userId) student = r; });
        box.innerHTML = adminStudentHtml(student, detail);
        kicking = student ? student.user_id : null;
        paintKick('idle', student && student.name);
        paintAdminAvatars(box, function () {
          // the photo is on screen, so there is something to remove
          paintPhotoTools('idle');
        });
        if (student && student.name) {
          var title = document.querySelector('#view .page__title');
          if (title) title.textContent = student.name;
        }
      }).catch(function () {
        box.innerHTML = '<p class="empty">Could not load this student.</p>';
      });
      return;
    }

    sb.rpc('admin_students').then(function (res) {
      if (res && res.error) { box.innerHTML = '<p class="empty">' + esc(adminError(res.error)) + '</p>'; return; }
      box.innerHTML = adminListHtml((res && res.data) || []);
      paintAdminAvatars(box);
    }).catch(function () {
      box.innerHTML = '<p class="empty">No connection. Check your internet and try again.</p>';
    });
  }

  /* ---------- removing a photo ----------
     Two taps, never one: the admin asks, then confirms. The object goes through
     the Storage API, which the bucket policies now allow an admin to do on
     another person's folder. The old admin_remove_avatar function is no longer
     called: it deleted from storage.objects directly, which Supabase rejects. */
  var removingFor = null;

  function paintPhotoTools(state) {
    var tools = document.getElementById('photoTools');
    if (!tools) return;
    if (!removingFor) { tools.hidden = true; tools.innerHTML = ''; return; }
    tools.hidden = false;
    if (state === 'ask') {
      tools.innerHTML = '<p class="adm__ask">Remove this photo? ' +
        'The student goes back to their initials circle.</p>' +
        '<span class="adm__askrow">' +
        '<button type="button" class="adm__yes" id="photoYes">Yes, remove it</button>' +
        '<button type="button" class="adm__no" id="photoNo">Keep it</button>' +
        '</span>';
      var no = document.getElementById('photoNo');
      if (no) no.addEventListener('click', function () { paintPhotoTools('idle'); });
      var yes = document.getElementById('photoYes');
      if (yes) yes.addEventListener('click', function () { removeStudentPhoto(removingFor); });
      return;
    }
    if (state === 'busy') {
      tools.innerHTML = '<p class="adm__ask">Removing the photo…</p>';
      return;
    }
    tools.innerHTML = '<button type="button" class="linkbtn adm__remove" id="photoRemove">Remove photo</button>';
    var btn = document.getElementById('photoRemove');
    if (btn) btn.addEventListener('click', function () { paintPhotoTools('ask'); });
  }

  /* the photo is one object in a public bucket, so the Storage API removes it;
     the bucket policies let an admin touch another person's folder */
  function removeAvatarFile(uid) {
    return sb.storage.from(AVATAR_BUCKET).remove([uid + '/avatar.jpg']);
  }

  function removeStudentPhoto(uid) {
    paintPhotoTools('busy');
    removeAvatarFile(uid).then(function (res) {
      if (res && res.error) {
        notice(adminError(res.error, 'The photo could not be removed. Try again in a moment.'));
        paintPhotoTools('idle');
        return;
      }
      // drop the browser's copy of the old file, then draw the circle again
      avatarStamp = Date.now();
      var had = !!(res && res.data && res.data.length);
      notice(had ? 'Photo removed.' : 'That student had no photo stored.');
      bindAdmin(uid);
    }).catch(function () {
      notice('No connection. Check your internet and try again.');
      paintPhotoTools('idle');
    });
  }

  /* ---------- removing a student ----------
     Two taps, then it is gone: the account, the progress, the photo. The
     photo goes first because the storage bucket refuses a direct delete from
     inside the server function; if the photo call fails, nothing else runs. */
  var kicking = null;

  function paintKick(state, name) {
    var zone = document.getElementById('kickZone');
    if (!zone) return;
    if (!kicking) { zone.hidden = true; return; }
    zone.hidden = false;
    var label = esc(name || 'this student');
    if (state === 'ask') {
      zone.innerHTML = '<h2 class="adm__dangertitle">Remove this student?</h2>' +
        '<p class="adm__dangertext">Delete <strong>' + label + '</strong> from the site? Their account, ' +
        'all of their progress and their photo are deleted. This cannot be undone.</p>' +
        '<span class="adm__askrow">' +
        '<button type="button" class="adm__yes" id="kickYes">Yes, delete ' + label + '</button>' +
        '<button type="button" class="adm__no" id="kickNo">Cancel</button>' +
        '</span>';
      var no = document.getElementById('kickNo');
      if (no) no.addEventListener('click', function () { paintKick('idle', name); });
      var yes = document.getElementById('kickYes');
      if (yes) yes.addEventListener('click', function () { kickStudent(kicking, name); });
      return;
    }
    if (state === 'busy') {
      zone.innerHTML = '<h2 class="adm__dangertitle">Remove this student</h2>' +
        '<p class="adm__dangertext">Deleting ' + label + '…</p>';
      return;
    }
    zone.innerHTML = '<h2 class="adm__dangertitle">Remove this student</h2>' +
      '<p class="adm__dangertext">Deleting the account also deletes their progress and their photo, ' +
      'and it cannot be undone. Their email can sign up again afterwards, as a new account with nothing in it.</p>' +
      '<button type="button" class="adm__kick" id="kickBtn">Remove ' + label + '</button>';
    var btn = document.getElementById('kickBtn');
    if (btn) btn.addEventListener('click', function () { paintKick('ask', name); });
  }

  function kickStudent(uid, name) {
    paintKick('busy', name);
    var gone = function (why) {
      notice(why);
      paintKick('idle', name);
    };
    removeAvatarFile(uid).then(function (res) {
      if (res && res.error) {
        gone(adminError(res.error, 'The photo could not be removed, so nothing was deleted.'));
        return;
      }
      return sb.rpc('admin_delete_student', { target: uid }).then(function (out) {
        if (out && out.error) {
          var m2 = String((out.error && out.error.message) || '');
          if (/does not exist|schema cache|PGRST202/i.test(m2)) {
            gone('Removing students is not switched on yet. Run the SQL block in Supabase, then reload.');
          } else if (/own account|yourself|self/i.test(m2)) {
            gone('That is your own account, so it was not deleted.');
          } else {
            gone(adminError(out.error, 'The student could not be removed. Nothing was deleted.'));
          }
          return;
        }
        notice((name || 'The student') + ' has been removed.');
        kicking = null;
        go('#/admin');
      });
    }).catch(function () {
      gone('No connection. Check your internet and try again.');
    });
  }

  function bindQuiz(lectureId, mode, query) {
    var set = buildSet(lectureId, mode);
    if (!set.length) return;

    var answers = lectureRecord(lectureId).answers || {};
    var index = query.i != null ? parseInt(query.i, 10) : -1;
    if (!(index >= 0 && index < set.length)) {
      index = 0;
      for (var i = 0; i < set.length; i++) {
        if (!answers[set[i].id]) { index = i; break; }
      }
    }
    var q = set[index];

    // keep the question on screen after answering: pin the index in the hash
    function hashAt(i) {
      return '#/q/' + lectureId + '/' + mode + '?i=' + i + (query.from === 'result' ? '&from=result' : '');
    }

    view().querySelectorAll('.option--btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        var picked = parseInt(btn.getAttribute('data-opt'), 10);
        saveAnswer(lectureId, q.id, picked, picked === q.answer);
        // rewrite the address without a navigation, so answering never scrolls
        // the page back to the top or re-enters the router
        var target = hashAt(index);
        if (location.hash !== target && history.replaceState) {
          history.replaceState(null, '', target);
        }
        render(true);
      });
    });

    var jump = document.getElementById('jumpBtn');
    var sheet = document.getElementById('jumpSheet');
    var close = document.getElementById('jumpClose');

    var sheetTimer = null;
    function setSheet(open) {
      if (!sheet || !jump) return;
      if (sheetTimer) { clearTimeout(sheetTimer); sheetTimer = null; }
      jump.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.documentElement.classList.toggle('is-locked', open);
      if (open) {
        sheet.hidden = false;
        requestAnimationFrame(function () { sheet.classList.add('is-open'); });
      } else {
        sheet.classList.remove('is-open');
        sheetTimer = setTimeout(function () { sheet.hidden = true; }, 220);
      }
    }

    if (jump && sheet) {
      jump.addEventListener('click', function () { setSheet(sheet.hidden); });
    }
    if (close) close.addEventListener('click', function () { setSheet(false); });
    if (sheet) {
      sheet.addEventListener('click', function (event) {
        if (event.target === sheet) setSheet(false);
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && sheet && !sheet.hidden) setSheet(false);
    });
  }

  function bindResult(lectureId, mode) {
    var retry = document.getElementById('retryBtn');
    if (!retry) return;
    retry.addEventListener('click', function () {
      clearAnswers(lectureId, buildSet(lectureId, mode).map(function (q) { return q.id; }));
      go('#/q/' + lectureId + '/' + mode);
    });
  }

  /* ================= landing: sign up / sign in ================= */

  var form = document.getElementById('signupForm');
  var formView = document.getElementById('formView');
  var cardTitle = document.getElementById('cardTitle');
  var cardHint = document.getElementById('cardHint');
  var submitBtn = document.getElementById('submitBtn');
  var modeSwitch = document.getElementById('modeSwitch');
  var modeToggle = document.getElementById('modeToggle');
  var panel = document.getElementById('signup');

  var nameInput = document.getElementById('name');
  var nameField = document.getElementById('nameField');
  var nameError = document.getElementById('nameError');

  var emailInput = document.getElementById('email');
  var emailField = document.getElementById('emailField');
  var emailError = document.getElementById('emailError');

  var passwordInput = document.getElementById('password');
  var passwordField = document.getElementById('passwordField');
  var passwordError = document.getElementById('passwordError');

  var panelNote = document.getElementById('panelNote');
  var ctaStart = document.getElementById('ctaStart');
  var ctaSignin = document.getElementById('ctaSignin');

  var mode = 'signin';

  // Any name is fine: the only rule is that it is not empty.
  function checkName(raw) {
    var value = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!value) return { ok: false, value: value, msg: 'Enter your name.' };
    return { ok: true, value: value, msg: '' };
  }

  /* trimmed, lower case, and a real address. Signing up also has to be a
     Gmail address: the site only keeps accounts on gmail.com for now. */
  function checkEmail(raw, needGmail) {
    var value = String(raw || '').trim().toLowerCase();
    if (!value) return { ok: false, value: value, msg: 'Enter your email.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return { ok: false, value: value, msg: 'That email does not look right.' };
    if (needGmail && !/@gmail\.com$/.test(value)) {
      return { ok: false, value: value, msg: 'Use a Gmail address ending in @gmail.com.' };
    }
    return { ok: true, value: value, msg: '' };
  }

  function checkPassword(raw) {
    var value = String(raw || '');
    if (!value) return { ok: false, value: value, msg: 'Enter your password.' };
    if (value.length < 6) return { ok: false, value: value, msg: 'Use at least 6 characters.' };
    return { ok: true, value: value, msg: '' };
  }

  /* supabase errors are for developers. these are for him. */
  function authError(error) {
    var msg = String((error && error.message) || '').toLowerCase();
    if (/invalid login credentials|invalid_credentials/.test(msg)) return 'Email or password is not right.';
    if (/email not confirmed/.test(msg)) return 'Confirm your email first. Check your inbox.';
    if (/already registered|already been registered|user_already_exists/.test(msg)) return 'That email already has an account. Sign in instead.';
    if (/password should be at least|weak password|password_too_short/.test(msg)) return 'Use at least 6 characters for the password.';
    if (/invalid email|unable to validate email/.test(msg)) return 'That email does not look right.';
    if (/rate limit|too many requests|over_email_send_rate_limit/.test(msg)) return 'Too many tries. Wait a minute and try again.';
    if (/failed to fetch|network|load failed|timeout/.test(msg)) return 'No connection. Check your internet and try again.';
    return 'Something went wrong. Try again.';
  }

  function setFieldState(field, errorEl, message) {
    var input = field.querySelector('input');
    if (message) {
      errorEl.textContent = message;
      errorEl.hidden = false;
      field.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
    } else {
      errorEl.textContent = '';
      errorEl.hidden = true;
      field.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
    }
  }

  function clearErrors() {
    setFieldState(nameField, nameError, '');
    setFieldState(emailField, emailError, '');
    setFieldState(passwordField, passwordError, '');
  }

  nameInput.addEventListener('input', function () {
    if (nameField.classList.contains('is-invalid')) {
      setFieldState(nameField, nameError, checkName(nameInput.value).msg);
    }
  });

  emailInput.addEventListener('input', function () {
    if (emailField.classList.contains('is-invalid')) {
      setFieldState(emailField, emailError, checkEmail(emailInput.value).msg);
    }
  });

  passwordInput.addEventListener('input', function () {
    if (passwordField.classList.contains('is-invalid')) {
      setFieldState(passwordField, passwordError, checkPassword(passwordInput.value).msg);
    }
  });

  nameInput.addEventListener('blur', function () {
    if (nameInput.value.trim()) setFieldState(nameField, nameError, checkName(nameInput.value).msg);
  });

  emailInput.addEventListener('blur', function () {
    if (emailInput.value.trim()) setFieldState(emailField, emailError, checkEmail(emailInput.value).msg);
  });

  var COPY = {
    signup: {
      title: 'Sign up',
      hint: 'Name, email and a password.',
      submit: 'Create account'
    },
    signin: {
      title: 'Sign in',
      hint: 'Your email and password.',
      submit: 'Sign in'
    }
  };

  function setMode(next, note) {
    mode = next;
    cardTitle.textContent = COPY[next].title;
    cardHint.textContent = COPY[next].hint;
    submitBtn.textContent = COPY[next].submit;
    modeSwitch.hidden = next === 'signup';
    nameField.hidden = next === 'signin';
    passwordInput.setAttribute('autocomplete', next === 'signup' ? 'new-password' : 'current-password');
    emailInput.setAttribute('autocomplete', next === 'signup' ? 'email' : 'username');
    clearErrors();
    panelNote.textContent = note || '';
  }

  function resetLandingForm() {
    nameInput.value = '';
    emailInput.value = '';
    passwordInput.value = '';
    submitBtn.disabled = false;
    setMode('signin', '');
  }

  function focusPanel() {
    var box = panel.getBoundingClientRect();
    var visible = box.top < window.innerHeight - 120 && box.bottom > 120;
    if (!visible) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    window.setTimeout(function () { nameInput.focus({ preventScroll: true }); }, visible ? 0 : 260);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();

    var name = checkName(nameInput.value);
    var email = checkEmail(emailInput.value, mode !== 'signin');
    var password = checkPassword(passwordInput.value);

    setFieldState(nameField, nameError, mode === 'signin' ? '' : name.msg);
    setFieldState(emailField, emailError, email.msg);
    setFieldState(passwordField, passwordError, password.msg);

    if (mode !== 'signin' && !name.ok) { nameInput.focus(); return; }
    if (!email.ok) { emailInput.focus(); return; }
    if (!password.ok) { passwordInput.focus(); return; }

    panelNote.textContent = '';
    submitBtn.disabled = true;
    var label = submitBtn.textContent;
    submitBtn.textContent = mode === 'signin' ? 'Signing in...' : 'Creating your account...';

    function done() {
      submitBtn.disabled = false;
      submitBtn.textContent = label;
    }

    if (mode === 'signin') {
      sb.auth.signInWithPassword({ email: email.value, password: password.value }).then(function (res) {
        done();
        if (res.error) {
          setFieldState(passwordField, passwordError, authError(res.error));
          passwordInput.focus();
          return;
        }
        passwordInput.value = '';
        enterWithSession(res.data && res.data.session);
      }).catch(function () {
        done();
        setFieldState(passwordField, passwordError, 'No connection. Check your internet and try again.');
      });
      return;
    }

    sb.auth.signUp({
      email: email.value,
      password: password.value,
      options: { data: { name: name.value } }
    }).then(function (res) {
      done();
      if (res.error) {
        var msg = authError(res.error);
        if (/already has an account/.test(msg)) { setFieldState(emailField, emailError, msg); emailInput.focus(); }
        else { setFieldState(passwordField, passwordError, msg); passwordInput.focus(); }
        return;
      }
      passwordInput.value = '';
      if (res.data && res.data.session) {
        enterWithSession(res.data.session);
      } else {
        setMode('signin', 'Account created. Check your email to confirm it, then sign in.');
        emailInput.value = email.value;
        passwordInput.focus();
      }
    }).catch(function () {
      done();
      setFieldState(passwordField, passwordError, 'No connection. Check your internet and try again.');
    });
  });

  // the front page opens on the form a returning visitor needs
  setMode('signin', '');

  var continueBtn = document.getElementById('continueBtn');
  if (continueBtn) {
    continueBtn.addEventListener('click', function () { go('#/subjects'); });
  }

  ctaStart.addEventListener('click', function (event) {
    event.preventDefault();
    if (mode !== 'signup') setMode('signup');
    focusPanel();
  });

  ctaSignin.addEventListener('click', function () {
    setMode('signin', '');
    focusPanel();
  });

  modeToggle.addEventListener('click', function () {
    setMode(mode === 'signin' ? 'signup' : 'signin');
    nameInput.focus({ preventScroll: true });
  });

  bindAvatarPicker();
  bindMenu();

  /* ================= boot ================= */

  /* one session check before the first paint, so a refresh keeps him signed in
     and his progress is already there when the lecture list renders */
  function boot() {
    // paint from what is already on the device, before any network call
    var cached = readCachedSession();
    if (cached) {
      session = cached;
      cloud = readCachedProgress(cached.user.id);
    }
    render();

    sb.auth.getSession().then(function (res) {
      var fresh = (res && res.data && res.data.session) || null;
      if (!fresh) {
        session = null;
        cloud = {};
        render();
        return null;
      }
      var sameUser = !!(session && session.user && fresh.user && session.user.id === fresh.user.id);
      session = fresh;
      if (!sameUser) cloud = readCachedProgress(fresh.user.id);
      return loadProgress().then(function () { touchPresence(true); render(true); });
    }).catch(function () {
      // offline: keep whatever the device already had
    }).then(function () {
      return checkAdmin();
    }).then(function () {
      render(true);
      adminEnter();
    });

    sb.auth.onAuthStateChange(function (event, next) {
      var wasSignedIn = !!session;
      session = next || null;
      if (event === 'SIGNED_OUT') {
        cloud = {};
        dirty = {};
        render();
        return;
      }
      if (!session) return;
      if (!wasSignedIn) {
        loadProgress().then(function () { return checkAdmin(); }).then(function () { render(); });
      }
    });

    // a tab that comes back after being hidden still has to send what it owes
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && signedIn()) { flushAll(); touchPresence(false); }
    });
    window.addEventListener('beforeunload', function () { flushAll(); });
  }

  boot();
})();
