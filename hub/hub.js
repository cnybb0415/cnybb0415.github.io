/* 나영 비서실 앱 — hub.js
   데이터: ../office/data/status.enc.json(열쇠로만 열림) → 중계 서버(노션 AI 회사 DB)
   같은 주소(github.io)라 비서실 대시보드에서 기억한 열쇠를 그대로 써요(PIN만). */
(function () {
  'use strict';

  var PIN_LEN = 4, PIN_MAX_FAIL = 5;
  var SESSION_KEY = 'ny-office:session', FAIL_KEY = 'ny-office:pinfail';
  var DB_NAME = 'ny-office-vault', DB_STORE = 'keys';
  var SEALED_URL = '../office/data/status.enc.json';
  var K = { tab: 'ny-hub:tab', room: 'ny-hub:room', seenChat: 'ny-hub:seen:', seenReport: 'ny-hub:seenReport' };
  var TABS = ['home', 'chat', 'todo', 'report', 'set'];
  var BUBBLE = { claude: 1, gyuri: 1, gami: 1, gpt: 1 };
  var EXTRA = { gami: { name: '감이', emoji: '🟠' }, bot: { name: '연동', emoji: '🤖' }, nayeong: { name: '나영', emoji: '👑', me: true } };

  var DATA = null, OPENED = null, SEALED = null;
  var S = { tab: 'home', room: '', queue: [], tasks: [], reports: [], rooms: [], msgs: {}, open: {}, peek: {}, rbody: {}, checked: {}, at: '' };

  /* ── 도우미 ── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function get(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var tt;
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 2400); }
  function ago(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    var s = (Date.now() - d) / 1000;
    if (s < 60) return '방금';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전';
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function hm(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    var h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2);
    return (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + m;
  }
  var ST = { '지시': 1, '받음': 1, '진행': 1, '완료': 1, '막힘': 1, '질문': 1, '안내': 1 };
  function rich(text) {
    return esc(text)
      .replace(/(https?:\/\/[^\s<]+[^\s<.,)\]])/g, function (u) {
        var name = /drive\.google\.com\/drive\/folders/.test(u) ? '📁 드라이브 폴더' : /(drive|docs)\.google\.com/.test(u) ? '📄 드라이브 파일' : /notion\.(so|com)/.test(u) ? '📝 노션' : '🔗 링크';
        return '<a class="inline-link" href="' + u + '" target="_blank" rel="noopener noreferrer">' + name + '</a>';
      })
      .replace(/@([가-힣A-Za-z0-9_]+|all)/g, '<span class="mention">@$1</span>')
      .replace(/\[([가-힣]{2})\]/g, function (m, t) { return ST[t] ? '<span class="st">' + t + '</span>' : m; });
  }
  function driveId(u) { var m = String(u).match(/\/file\/d\/([A-Za-z0-9_-]{10,})/) || String(u).match(/[?&]id=([A-Za-z0-9_-]{10,})/); return m ? m[1] : ''; }
  function thumbs(list) {
    var ids = [];
    (list || []).forEach(function (u) { var id = driveId(u); if (id && ids.indexOf(id) < 0) ids.push(id); });
    if (!ids.length) return '';
    return '<div class="thumbs">' + ids.slice(0, 6).map(function (id) {
      return '<a href="https://drive.google.com/file/d/' + id + '/view" target="_blank" rel="noopener noreferrer"><img loading="lazy" alt="드라이브 미리보기" src="https://drive.google.com/thumbnail?id=' + id + '&amp;sz=w400"></a>';
    }).join('') + '</div>';
  }
  function links(notion, drive) {
    var out = [];
    if (notion) out.push('<a href="' + esc(notion) + '" target="_blank" rel="noopener noreferrer">📝 노션</a>');
    (drive || []).filter(function (u) { return /^https:\/\/(drive|docs)\.google\.com\//.test(u) && !driveId(u); }).slice(0, 3).forEach(function (u) {
      out.push('<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + (/folders/.test(u) ? '📁 드라이브 폴더' : '📄 드라이브') + '</a>');
    });
    return out.length ? '<div class="links">' + out.join('') + '</div>' : '';
  }
  function blocksHtml(blocks) {
    return (blocks || []).map(function (b) {
      if (b.t === 'h') return '<h4>' + esc(b.text) + '</h4>';
      if (b.t === 'img') return /^https:\/\//.test(b.url) ? '<p><img loading="lazy" alt="" src="' + esc(b.url) + '"></p>' : '';
      if (b.t === 'li') return '<p>• ' + rich(b.text) + '</p>';
      if (b.t === 'table') return '<div class="tw"><table>' + b.rows.map(function (r, i) { var g = i ? 'td' : 'th'; return '<tr>' + r.map(function (c) { return '<' + g + '>' + rich(c) + '</' + g + '>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
      return '<p>' + rich(b.text) + '</p>';
    }).join('');
  }
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.closest('.thumbs')) { var a = t.parentNode; a.classList.add('broken'); a.textContent = '🖼 드라이브에서 보기'; }
  }, true);
  function person(id) {
    var p = (DATA && DATA.people && DATA.people[id]) || EXTRA[id] || { name: id || '?', emoji: '🙂' };
    return { name: p.name, emoji: p.emoji || '🙂', me: id === 'nayeong' || !!p.me };
  }

  /* ── 잠금 (비서실 대시보드와 같은 열쇠·PIN) ── */
  var pin = '', busy = false;
  function b64(s) { var b = atob(s), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function idb() { return new Promise(function (ok, no) { var r = indexedDB.open(DB_NAME, 1); r.onupgradeneeded = function () { r.result.createObjectStore(DB_STORE); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
  function idbDo(mode, fn) { return idb().then(function (db) { return new Promise(function (ok, no) { var tx = db.transaction(DB_STORE, mode); var r = fn(tx.objectStore(DB_STORE)); tx.oncomplete = function () { ok(r && r.result); }; tx.onerror = function () { no(tx.error); }; }); }); }
  function loadKey() { return idbDo('readonly', function (s) { return s.get('k'); }).catch(function () { return null; }); }
  function saveKey(k) { return idbDo('readwrite', function (s) { return s.put(k, 'k'); }); }
  function dropKey() { return idbDo('readwrite', function (s) { return s.delete('k'); }).catch(function () {}); }
  function sealed() { return SEALED ? Promise.resolve(SEALED) : fetch(SEALED_URL, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('sealed'); return r.json(); }).then(function (j) { SEALED = j; return j; }); }
  function derive(pass, sd) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(sd.salt), iterations: sd.iter }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    });
  }
  function open(key, sd) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(sd.iv), additionalData: new TextEncoder().encode('ny-office:v' + sd.v) }, key, b64(sd.ct))
      .then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
  }
  function sub(t) { $('#lockSub').textContent = t; }
  function dots() { $all('#dots span').forEach(function (d, i) { d.classList.toggle('on', i < pin.length); }); }
  function shake() { var l = $('#lock'); l.classList.add('is-wrong'); setTimeout(function () { l.classList.remove('is-wrong'); }, 420); }
  function showLock(mode, msg) {
    pin = ''; busy = false; dots();
    document.body.classList.add('locked');
    $('#pinArea').hidden = mode !== 'pin';
    $('#passForm').hidden = mode !== 'pass';
    sub(msg || (mode === 'pin' ? '4자리 PIN을 입력해 주세요' : '이 기기에서 처음이에요. 비서실 열쇠를 입력해 주세요'));
  }
  function session(on) { try { if (on) sessionStorage.setItem(SESSION_KEY, '1'); else sessionStorage.removeItem(SESSION_KEY); } catch (e) {} }
  function unlocked() { try { localStorage.removeItem(FAIL_KEY); } catch (e) {} session(true); document.body.classList.remove('locked'); if (!DATA) boot(OPENED); }
  function press(k) {
    if (busy) return;
    if (k === 'del') { pin = pin.slice(0, -1); dots(); return; }
    if (!/^\d$/.test(k) || pin.length >= PIN_LEN) return;
    pin += k; dots();
    if (pin.length < PIN_LEN) return;
    busy = true; sub('확인 중…');
    var sec = (OPENED && OPENED.security) || {};
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(sec.pinSalt + ':' + pin)).then(function (h) {
      busy = false;
      if (sec.pinHash && hex(h) === sec.pinHash) { unlocked(); return; }
      var n = (parseInt(get(FAIL_KEY, '0'), 10) || 0) + 1;
      pin = ''; dots(); shake();
      if (n >= PIN_MAX_FAIL) { set(FAIL_KEY, '0'); OPENED = null; dropKey().then(function () { showLock('pass', 'PIN을 ' + PIN_MAX_FAIL + '번 틀려서 열쇠를 지웠어요. 열쇠를 다시 입력해 주세요'); }); return; }
      set(FAIL_KEY, String(n)); sub('PIN이 맞지 않아요 (' + n + '/' + PIN_MAX_FAIL + ')');
    });
  }
  function initLock() {
    $('#keys').addEventListener('click', function (e) { var b = e.target.closest('[data-key]'); if (b) press(b.getAttribute('data-key')); });
    document.addEventListener('keydown', function (e) {
      if (!document.body.classList.contains('locked') || $('#pinArea').hidden) return;
      if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del');
    });
    $('#passForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var p = $('#pass').value.trim(); if (!p) return;
      $('#passBtn').disabled = true; sub('열쇠 확인 중… (몇 초 걸려요)');
      sealed().then(function (sd) { return derive(p, sd).then(function (k) { return open(k, sd).then(function (d) { OPENED = d; $('#pass').value = ''; return $('#remember').checked ? saveKey(k).catch(function () {}) : null; }); }); })
        .then(function () { $('#passBtn').disabled = false; unlocked(); })
        .catch(function () { $('#passBtn').disabled = false; shake(); sub('열쇠가 맞지 않아요. 다시 확인해 주세요'); });
    });
    if (!(window.crypto && crypto.subtle && window.indexedDB)) { showLock('pass', '이 브라우저에서는 열 수 없어요. 사파리·크롬 최신 버전으로 열어 주세요'); $('#passForm').hidden = true; return; }
    Promise.all([sealed(), loadKey()]).then(function (r) {
      if (!r[1]) { showLock('pass'); return; }
      return open(r[1], r[0]).then(function (d) {
        OPENED = d;
        var on = false; try { on = sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) {}
        if (on) unlocked(); else showLock('pin');
      }).catch(function () { dropKey(); showLock('pass', '열쇠가 바뀌었어요. 새 열쇠를 입력해 주세요'); });
    }).catch(function () { showLock('pass', '현황 데이터를 불러오지 못했어요. 잠시 후 다시 열어 주세요'); });
  }

  /* ── 중계 서버 ── */
  function api(path, body) {
    var r = DATA && DATA.relay;
    if (!r || !r.base || !r.token) return Promise.reject(new Error('relay'));
    return fetch(r.base + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Authorization': 'Bearer ' + r.token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, cache: 'no-store'
    }).then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { if (!res.ok) { var e = new Error(j.error || res.status); e.status = res.status; throw e; } return j; }); });
  }

  /* ── 확인 탭 ── */
  function who(it) { return (it.assignees || []).join('·') || it.owner || '비서실'; }
  function itemTime(it) { return it.edited || it.updated || it.at || it.created || ''; }
  function peekBlock(id) {
    if (!S.open[id]) return '';
    var d = S.peek[id];
    if (!d) return '<div class="body"><p class="muted">노션에서 불러오는 중…</p></div>';
    if (d.err) return '<div class="body"><p class="muted">본문을 불러오지 못했어요.</p></div>';
    return '<div class="body">' + thumbs(d.drive) + (d.blocks.length ? blocksHtml(d.blocks) : '<p class="muted">본문이 비어 있어요.</p>') + '</div>';
  }
  function card(it, mode) {
    var tags = mode === 'need' ? '<span class="tags"><span class="tag">!</span></span>' : mode === 'run' ? '<span class="tags"><span class="tag">…</span></span>' : '';
    var t = itemTime(it);
    var html = '<article class="card" data-id="' + esc(it.id) + '">' +
      '<div class="card-src"><span><b>' + esc(who(it)) + '</b> · ' + esc(it.kind || it.tag || '') + '</span><span>' + esc(ago(t) || (it.time || '')) + '</span></div>' +
      '<h3 class="card-title">' + esc(it.title || '(제목 없음)') + tags + '</h3>' +
      ((it.result || it.summary) ? '<p class="card-sum">' + rich(it.result || it.summary) + '</p>' : '') +
      thumbs(it.drive);
    if (mode === 'need') {
      html += '<div class="ask"><p class="ask-q">' + esc(it.priority ? '[' + it.priority + '] ' : '') + '확인하고 골라 주세요</p>' +
        '<button class="opt" type="button" data-act="approve">승인</button>' +
        '<button class="opt" type="button" data-act="reject">반려</button>' +
        '<button class="opt sub" type="button" data-act="comment">한마디 남기기</button></div>';
    }
    html += '<div class="card-foot">' + (mode === 'done' ? '<span class="tag done">완료</span>' : '<span></span>') +
      '<button class="more' + (S.open[it.id] ? ' open' : '') + '" type="button" data-peek="' + esc(it.id) + '">본문</button></div>' +
      peekBlock(it.id) + (S.open[it.id] ? links(it.url, it.drive) : '') + '</article>';
    return html;
  }
  function renderHome() {
    var q = S.queue.filter(function (i) { return !PROJ.test(i.title || ''); });
    var need = q.filter(function (i) { return i.status === '확인 필요'; });
    var run = q.filter(function (i) { return i.status === '진행 중'; });
    var done = S.tasks.filter(function (t) { return t.status === 'done'; }).slice(0, 10);
    $('#cntNeed').textContent = need.length; $('#cntRun').textContent = run.length; $('#cntDone').textContent = done.length;
    $('#listNeed').innerHTML = need.length ? need.map(function (i) { return card(i, 'need'); }).join('') : '<p class="empty">지금 확인할 건 없어요.</p>';
    $('#listRun').innerHTML = run.length ? run.slice(0, 12).map(function (i) { return card(i, 'run'); }).join('') : '<p class="empty">진행 중인 일이 없어요.</p>';
    $('#listDone').innerHTML = done.length ? done.map(function (i) { return card(i, 'done'); }).join('') : '<p class="empty">최근 완료가 없어요.</p>';
    $('#topCount').textContent = '♡ ' + need.length + ' / ' + (need.length + run.length);
    badge('bHome', need.length);
  }
  function togglePeek(id) {
    S.open[id] = !S.open[id];
    renderAll();
    if (S.open[id] && !S.peek[id]) {
      api('/api/reports?any=1&id=' + encodeURIComponent(id)).then(function (j) { S.peek[id] = { blocks: j.blocks || [], drive: (j.item && j.item.drive) || [] }; renderAll(); })
        .catch(function () { S.peek[id] = { err: true }; renderAll(); });
    }
  }
  function act(id, a) {
    var note = '';
    if (a === 'comment') { note = window.prompt('비서들에게 남길 말'); if (!note) return; }
    else if (a === 'reject') { note = window.prompt('반려 이유 (선택)') || ''; }
    return api('/api/action', { id: id, action: a, note: note }).then(function (j) {
      var i = S.queue.findIndex(function (x) { return x.id === id; });
      if (i >= 0) { if (j.item && ['대기', '진행 중', '확인 필요', '승인됨'].indexOf(j.item.status) >= 0) S.queue[i] = j.item; else S.queue.splice(i, 1); }
      renderAll();
      toast({ approve: '승인했어요. 담당 비서가 이어서 해요', reject: '반려했어요', done: '완료로 반영했어요', comment: '노션에 남겼어요' }[a] || '반영했어요');
    }).catch(function () { toast('반영하지 못했어요. 다시 눌러 주세요'); });
  }

  /* ── 할 일 탭 ── */
  function mine() {
    return S.queue.filter(function (i) { return (i.assignees || []).indexOf('나영') >= 0 && (i.status === '대기' || i.status === '진행 중'); });
  }
  function renderTodo() {
    var list = mine();
    $('#cntTodo').textContent = list.length; badge('bTodo', list.length);
    if (!list.length) { $('#todoBox').innerHTML = '<p class="empty">나영 님이 할 일은 없어요.</p>'; return; }
    var n = list.filter(function (i) { return S.checked[i.id]; }).length;
    $('#todoBox').innerHTML = list.map(function (i) {
      return '<label class="todo"><input type="checkbox" data-check="' + esc(i.id) + '"' + (S.checked[i.id] ? ' checked' : '') + '>' +
        '<span><span class="todo-t">' + esc(i.title) + '</span><span class="todo-s">' + esc(i.kind || '') + (i.due ? ' · 마감 ' + esc(String(i.due).slice(5, 16).replace('T', ' ')) : '') + '</span></span>' +
        '<span class="todo-k">내 할 일</span></label>';
    }).join('') + '<button class="apply" type="button" id="applyBtn"' + (n ? '' : ' disabled') + '>체크 ' + n + '개 반영</button>';
  }

  /* ── 보고 탭 ── */
  var CHECK = /(확인할 것|결정할 것|정할 것|고를 것|나영 님)/;
  function checks(blocks) { var out = [], on = false; (blocks || []).forEach(function (b) { if (b.t === 'h') { on = CHECK.test(b.text); return; } if (on && (b.t === 'li' || b.t === 'p')) out.push(b.text); }); return out; }
  function renderReports() {
    var seen = get(K.seenReport, '');
    var unseen = S.reports.filter(function (r) { return (r.created || '') > seen; }).length;
    $('#cntReport').textContent = S.reports.length;
    badge('bReport', S.tab === 'report' ? 0 : unseen);
    if (!S.reports.length) { $('#reportList').innerHTML = '<p class="empty">아직 올라온 보고가 없어요.</p>'; return; }
    $('#reportList').innerHTML = S.reports.map(function (r) {
      var id = r.id, body = S.rbody[id];
      var c = body ? checks(body.blocks) : [];
      return '<article class="card" data-id="' + esc(id) + '">' +
        '<div class="card-src"><span><b>' + esc((r.assignees || []).join('·') || '클로드') + '</b> · 보고</span><span>' + esc(ago(r.created)) + '</span></div>' +
        '<h3 class="card-title">' + esc(String(r.title || '').replace(/^회의 보고 — /, '')) + '</h3>' +
        (r.result ? '<p class="card-sum">' + rich(r.result) + '</p>' : '') +
        (S.open['r' + id] && c.length ? '<div class="ask"><p class="ask-q">나영 님이 확인할 것</p>' + c.map(function (t) { return '<p class="card-sum">• ' + rich(t) + '</p>'; }).join('') + '</div>' : '') +
        '<div class="card-foot"><span></span><button class="more' + (S.open['r' + id] ? ' open' : '') + '" type="button" data-report="' + esc(id) + '">본문</button></div>' +
        (S.open['r' + id] ? (body ? '<div class="body">' + thumbs(body.drive) + blocksHtml(body.blocks) + '</div>' + links(r.url, body.drive) : '<div class="body"><p class="muted">불러오는 중…</p></div>') : '') +
        '</article>';
    }).join('');
  }
  function toggleReport(id) {
    S.open['r' + id] = !S.open['r' + id];
    renderReports();
    if (S.open['r' + id] && !S.rbody[id]) {
      api('/api/reports?id=' + encodeURIComponent(id)).then(function (j) { S.rbody[id] = { blocks: j.blocks || [], drive: (j.item && j.item.drive) || [] }; renderReports(); })
        .catch(function () { S.rbody[id] = { blocks: [{ t: 'p', text: '본문을 불러오지 못했어요.' }], drive: [] }; renderReports(); });
    }
  }

  /* ── 채팅 탭 ── */
  var PROJ = /^\s*\[톡방\]/;
  function cleanTitle(t) { return String(t || '').replace(/^\s*\[[^\]]+\]\s*/, ''); }
  function roomTitle(id) { var r = S.rooms.filter(function (x) { return x.id === id; })[0]; return r ? cleanTitle(r.title) : '대화방'; }
  function roomIcon(r) { if (PROJ.test(r.title)) return r.icon || '🎮'; if (/귤이/.test(r.title)) return '🍊'; return r.icon || '💬'; }
  function unread(id) {
    var list = S.msgs[id]; if (!list) return 0;
    var seen = get(K.seenChat + id, '');
    return list.filter(function (m) { return m.at > seen && m.from !== 'nayeong'; }).length;
  }
  function rowHtml(r) {
    var list = S.msgs[r.id] || [], last = list[list.length - 1];
    var prev = last ? (person(last.from).name + ': ' + String(last.text || '').replace(/^\s*\[[^\]]{1,12}\]\s*/, '').replace(/\s+/g, ' ')) : (S.msgs[r.id] ? '아직 대화가 없어요' : '…');
    var n = unread(r.id);
    return '<button type="button" class="rl-row" data-room="' + esc(r.id) + '"><span class="rl-av" aria-hidden="true">' + esc(roomIcon(r)) + '</span>' +
      '<span class="rl-main"><span class="rl-name">' + esc(cleanTitle(r.title)) + '</span><span class="rl-prev">' + esc(prev.slice(0, 80)) + '</span></span>' +
      '<span class="rl-side"><span>' + esc(last ? ago(last.at) : '') + '</span>' + (n ? '<span class="rl-new">' + (n > 9 ? '9+' : n) + '</span>' : '') + '</span></button>';
  }
  function byRecent(a, b) { var la = (S.msgs[a.id] || []).slice(-1)[0], lb = (S.msgs[b.id] || []).slice(-1)[0]; return ((lb && lb.at) || '').localeCompare((la && la.at) || ''); }
  function renderRooms() {
    var meet = S.rooms.filter(function (r) { return !PROJ.test(r.title); }).sort(byRecent);
    var proj = S.rooms.filter(function (r) { return PROJ.test(r.title); }).sort(byRecent);
    $('#cntMeet').textContent = meet.length; $('#cntProj').textContent = proj.length;
    $('#rlMeet').innerHTML = meet.length ? meet.map(rowHtml).join('') : '<p class="empty">진행 중인 회의가 없어요.</p>';
    $('#rlProj').innerHTML = proj.length ? proj.map(rowHtml).join('') : '<p class="empty">프로젝트 톡방이 없어요.</p>';
    var total = S.rooms.reduce(function (n, r) { return n + unread(r.id); }, 0);
    badge('bChat', total);
    if (S.room) {
      $('#composerTo').textContent = roomTitle(S.room) + '에 답장';
      $('#roomTitle').textContent = roomTitle(S.room);
      $('#roomNotion').href = 'https://www.notion.so/' + String(S.room).replace(/-/g, '');
    }
  }
  function showRoom(id, fromPop) {
    var opening = !!id && id !== S.room;
    S.room = id || '';
    if (opening && !fromPop) history.pushState({ tab: 'chat', room: S.room }, '', '#chat');
    var inRoom = !!S.room;
    $('#roomList').hidden = inRoom; $('#roomView').hidden = !inRoom;
    $('#app').classList.toggle('in-list', !inRoom);
    if (inRoom) { set(K.room, S.room); renderRooms(); renderMsgs(true); loadMsgs(true).catch(function () { toast('대화방을 불러오지 못했어요'); }); }
    else { S.room = ''; renderRooms(); window.scrollTo(0, 0); }
  }
  function renderMsgs(toBottom) {
    var box = $('#msgs');
    if (!S.room) return;
    var list = S.msgs[S.room] || [];
    if (!list.length) { box.innerHTML = '<p class="empty">' + (S.msgs[S.room] ? '아직 대화가 없어요.' : '불러오는 중…') + '</p>'; return; }
    box.innerHTML = list.slice(-80).map(function (m, i) {
      var p = person(m.from);
      var text = String(m.text || '').replace(/^\s*\[[^\]]{1,12}\]\s*/, '');
      var key = 'm' + (m.at || i);
      var long = text.length > 360;
      var bub = '<div class="bubble k-' + (p.me ? 'me' : (BUBBLE[m.from] ? m.from : 'etc')) + (long && !S.open[key] ? ' clip' : '') + '">' + rich(text) + '</div>';
      if (p.me) return '<div class="msg me"><div class="to">→ ' + esc(roomTitle(S.room)) + '</div><div class="msg-row">' + bub + '<span class="msg-time">' + esc(hm(m.at)) + '</span></div></div>';
      return '<div class="msg"><div class="av" aria-hidden="true">' + esc(p.emoji) + '</div><div><div class="msg-name">' + esc(p.name) + '</div>' +
        '<div class="msg-row"><div>' + bub + (long ? '<button class="bubble-more" type="button" data-more="' + esc(key) + '">' + (S.open[key] ? '접기' : '더보기') + '</button>' : '') + '</div><span class="msg-time">' + esc(hm(m.at)) + '</span></div></div></div>';
    }).join('');
    if (toBottom) window.scrollTo(0, document.body.scrollHeight);
  }
  var PREV = { busy: false, at: 0 };
  function loadPreviews(force) {
    if (PREV.busy || (!force && Date.now() - PREV.at < 90000)) return Promise.resolve();
    PREV.busy = true;
    var ids = S.rooms.map(function (r) { return r.id; });
    var i = 0;
    function next() {
      if (i >= ids.length) return Promise.resolve();
      var batch = ids.slice(i, i + 3); i += 3;
      return Promise.all(batch.map(function (id) {
        return api('/api/chat?room=' + encodeURIComponent(id)).then(function (j) { S.msgs[id] = j.messages || []; }).catch(function () {});
      })).then(function () { renderRooms(); return next(); });
    }
    return next().then(function () { PREV.busy = false; PREV.at = Date.now(); });
  }
  function loadRooms() {
    return api('/api/chat').then(function (j) {
      S.rooms = j.rooms || [];
      if (S.room && !S.rooms.some(function (r) { return r.id === S.room; })) S.room = '';
      renderRooms();
      return loadPreviews(true);
    });
  }
  function loadMsgs(toBottom) {
    if (!S.room) return Promise.resolve();
    var id = S.room;
    return api('/api/chat?room=' + encodeURIComponent(id)).then(function (j) {
      S.msgs[id] = j.messages || [];
      var last = S.msgs[id].length ? S.msgs[id][S.msgs[id].length - 1].at : '';
      if (S.tab === 'chat' && !document.hidden) set(K.seenChat + id, last || '');
      renderRooms();
      if (id === S.room && S.tab === 'chat') renderMsgs(toBottom);
    });
  }
  function send(e) {
    e.preventDefault();
    var input = $('#chatInput'), text = input.value.trim();
    if (!text || !S.room) return;
    var id = S.room;
    $('#sendBtn').disabled = true;
    (S.msgs[id] = S.msgs[id] || []).push({ from: 'nayeong', text: text, at: new Date().toISOString() });
    input.value = ''; grow(); renderMsgs(true);
    api('/api/chat', { room: id, text: text }).then(function () { toast('노션 대화방에 보냈어요'); return loadMsgs(true); })
      .catch(function () { S.msgs[id].pop(); renderMsgs(true); input.value = text; toast('보내지 못했어요. 잠시 후 다시'); })
      .then(function () { $('#sendBtn').disabled = false; });
  }
  function grow() { var t = $('#chatInput'); t.style.height = 'auto'; t.style.height = Math.min(140, t.scrollHeight) + 'px'; }

  /* ── 공통 ── */
  function badge(id, n) { var b = document.getElementById(id); if (!b) return; b.textContent = n > 9 ? '9+' : String(n || ''); b.hidden = !n; }
  function renderAll() { renderHome(); renderTodo(); renderReports(); }
  function setTab(t, fromPop) {
    if (TABS.indexOf(t) < 0) t = 'home';
    var changed = t !== S.tab;
    S.tab = t; set(K.tab, t);
    $all('.view').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== t; });
    $all('#tabbar button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    $('#app').classList.toggle('is-chat', t === 'chat');
    if (t === 'chat') { showRoom(fromPop ? ((history.state && history.state.room) || '') : '', true); loadPreviews(false); }
    if (t === 'report') { var top = S.reports[0]; if (top) set(K.seenReport, top.created || ''); badge('bReport', 0); }
    if (t !== 'chat') window.scrollTo(0, 0);
    if (!fromPop && changed) history.pushState({ tab: t, room: t === 'chat' ? S.room : '' }, '', '#' + t);
  }
  function refresh(loud) {
    var jobs = [
      api('/api/queue').then(function (j) { S.queue = j.items || []; }),
      api('/api/board').then(function (j) { S.tasks = (j.tasks || []).map(function (t) { return Object.assign({}, t, { status: t.status }); }); }),
      api('/api/reports').then(function (j) { S.reports = j.items || []; })
    ];
    return Promise.all(jobs.map(function (p) { return p.catch(function (e) { return e; }); })).then(function (r) {
      S.at = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      $('#lastAt').textContent = S.at + ' 갱신';
      renderAll();
      var bad = r.filter(function (x) { return x instanceof Error; }).length;
      if (bad && loud) toast('일부를 불러오지 못했어요');
      else if (loud) toast('새로 불러왔어요');
    });
  }
  function bind() {
    $('#tabbar').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) setTab(b.getAttribute('data-tab')); });
    document.addEventListener('click', function (e) {
      var p = e.target.closest('[data-peek]'); if (p) { togglePeek(p.getAttribute('data-peek')); return; }
      var r = e.target.closest('[data-report]'); if (r) { toggleReport(r.getAttribute('data-report')); return; }
      var a = e.target.closest('[data-act]'); if (a) { var c = a.closest('[data-id]'); a.disabled = true; Promise.resolve(act(c.getAttribute('data-id'), a.getAttribute('data-act'))).then(function () { a.disabled = false; }); return; }
      var m = e.target.closest('[data-more]'); if (m) { var k = m.getAttribute('data-more'); S.open[k] = !S.open[k]; renderMsgs(false); return; }
      var rm = e.target.closest('[data-room]'); if (rm) { showRoom(rm.getAttribute('data-room')); return; }
      if (e.target.closest('#backBtn')) { history.back(); return; }
      if (e.target.id === 'applyBtn') {
        var ids = Object.keys(S.checked).filter(function (k) { return S.checked[k]; });
        e.target.disabled = true;
        ids.reduce(function (p, id) { return p.then(function () { return act(id, 'done'); }); }, Promise.resolve()).then(function () { S.checked = {}; renderTodo(); });
      }
    });
    document.addEventListener('change', function (e) { var c = e.target.getAttribute && e.target.getAttribute('data-check'); if (c) { S.checked[c] = e.target.checked; renderTodo(); } });
    $('#composer').addEventListener('submit', send);
    $('#chatInput').addEventListener('input', grow);
    $('#refreshBtn').addEventListener('click', function () { refresh(true); loadRooms().catch(function () {}); });
    $('#lockBtn').addEventListener('click', function () { session(false); showLock('pin'); });
    $('#forgetBtn').addEventListener('click', function () { session(false); OPENED = null; DATA = null; dropKey().then(function () { showLock('pass', '이 기기에서 열쇠를 지웠어요'); }); });
    setInterval(function () { if (document.hidden || document.body.classList.contains('locked')) return; refresh(false); if (S.room) loadMsgs(S.tab === 'chat' && window.innerHeight + window.scrollY > document.body.scrollHeight - 120).catch(function () {}); else loadPreviews(false); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && DATA) { refresh(false); loadMsgs(false).catch(function () {}); } });
  }
  function boot(data) {
    DATA = data || {};
    bind();
    var h = (location.hash || '').slice(1);
    var first = TABS.indexOf(h) >= 0 ? h : get(K.tab, 'home');
    S.room = '';
    /* 갤럭시 뒤로가기(제스처·버튼): 방 → 톡방 목록 → 이전 탭 → 확인 탭 → 앱 닫기 */
    history.replaceState({ tab: 'home', room: '' }, '', '#home');
    if (first !== 'home') history.pushState({ tab: first, room: '' }, '', '#' + first);
    S.tab = '';
    setTab(first, true);
    window.addEventListener('popstate', function (e) {
      var st = e.state || { tab: 'home', room: '' };
      if (document.body.classList.contains('locked')) return;
      if (st.tab === 'chat') { if (S.tab !== 'chat') setTab('chat', true); else showRoom(st.room || '', true); }
      else setTab(st.tab || 'home', true);
    });
    if (!DATA.relay) { $('#listNeed').innerHTML = '<p class="empty">중계 서버가 아직 연결되지 않았어요.</p>'; return; }
    refresh(false);
    loadRooms().catch(function () { $('#msgs').innerHTML = '<p class="empty">대화방을 불러오지 못했어요.</p>'; });
  }

  /* 다른 사이트 안에 몰래 띄워 누르게 하는 것 막기 */
  if (window.top !== window.self) { document.documentElement.style.display = 'none'; return; }
  document.addEventListener('DOMContentLoaded', initLock);
})();
