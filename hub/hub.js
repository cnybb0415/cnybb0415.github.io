/* 나영 비서실 앱 — hub.js
   데이터: ../office/data/status.enc.json(열쇠로만 열림) → 중계 서버(노션 AI 회사 DB)
   같은 주소(github.io)라 비서실 대시보드에서 기억한 열쇠를 그대로 써요(PIN만). */
(function () {
  'use strict';

  var PIN_LEN = 4, PIN_MAX_FAIL = 5;
  var SESSION_KEY = 'ny-office:session', FAIL_KEY = 'ny-office:pinfail';
  var DB_NAME = 'ny-office-vault', DB_STORE = 'keys';
  var SEALED_URL = '../office/data/status.enc.json';
  var K = { tab: 'ny-hub:tab', room: 'ny-hub:room', seenChat: 'ny-hub:seen:', seenReport: 'ny-hub:seenReport', hidden: 'ny-hub:hidden', hiddenRooms: 'ny-hub:hiddenRooms' };
  var AIS = [['클로드', 'claude'], ['귤이', 'gyuri'], ['감이', 'gami'], ['지피티', 'gpt']];
  var TABS = ['home', 'chat', 'click', 'todo', 'report', 'set'];
  var BUBBLE = { claude: 1, gyuri: 1, gami: 1, gpt: 1 };
  var EXTRA = { gami: { name: '감이', emoji: '🟠' }, bot: { name: '연동', emoji: '🤖' }, nayeong: { name: '나영', emoji: '👑', me: true } };

  var DATA = null, OPENED = null, SEALED = null;
  var S = { tab: 'home', room: '', edit: '', picked: {}, info: {}, infoAt: {}, infoOpen: false, sel: '', queue: [], tasks: [], reports: [], rooms: [], msgs: {}, open: {}, peek: {}, rbody: {}, checked: {}, at: '' };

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
  var ST = { '지시': 1, '받음': 1, '진행': 1, '완료': 1, '막힘': 1, '질문': 1, '안내': 1, '참여': 1 };
  function rich(text) {
    return esc(text)
      .replace(/(https?:\/\/[^\s<]+[^\s<.,)\]])/g, function (u) {
        var name = /drive\.google\.com\/drive\/folders/.test(u) ? '📁 드라이브 폴더' : /(drive|docs)\.google\.com/.test(u) ? '📄 드라이브 파일' : /notion\.(so|com)/.test(u) ? '📝 노션' : /github\.com\//.test(u) ? '🐙 ' + u.replace(/^https?:\/\/github\.com\//, '') : /pages\.dev|vercel\.app|github\.io/.test(u) ? '🌐 ' + u.replace(/^https?:\/\//, '').replace(/\/$/, '') : '🔗 링크';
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
  /* ── 톡 숨기기 (이 기기·이 앱에서만, 노션 원문은 그대로라 비서들은 계속 봐요) ── */
  function hiddenList() { try { return JSON.parse(get(K.hidden, '[]')) || []; } catch (e) { return []; } }
  function msgKey(room, m) { return room + '|' + (m.at || '') + '|' + String(m.text || '').slice(0, 24); }
  function isHidden(k) { return hiddenList().indexOf(k) >= 0; }
  function hideMsg(k) { var l = hiddenList(); if (l.indexOf(k) < 0) l.push(k); set(K.hidden, JSON.stringify(l.slice(-800))); $('#hiddenCnt').textContent = l.length + '개'; }

  function hiddenRooms() { try { return JSON.parse(get(K.hiddenRooms, '[]')) || []; } catch (e) { return []; } }
  function visibleRooms() { var h = hiddenRooms(); return S.rooms.filter(function (r) { return h.indexOf(r.id) < 0; }); }

  /* ── ⋮ 메뉴 / 여러 개 고르기 ── */
  function menu(title, opts) {
    $('#sheetTitle').textContent = title;
    $('#sheetOpts').innerHTML = opts.map(function (o) { return '<button type="button" class="opt" data-menu="' + esc(o[0]) + '">' + esc(o[1]) + '</button>'; }).join('');
    $('#sheet').hidden = false;
    history.pushState({ tab: 'chat', room: S.room, sheet: 1 }, '', '#chat');
  }
  function startEdit(kind) {
    S.edit = kind; S.picked = {};
    document.body.classList.add('edit-on');
    $('#app').classList.toggle('editing', kind === 'rooms');
    $('#app').classList.toggle('editing-msgs', kind === 'msgs');
    $('#editbar').hidden = false; editCount();
    history.pushState({ tab: 'chat', room: S.room, edit: kind }, '', '#chat');
    if (kind === 'rooms') renderRooms(); else renderMsgs(false);
  }
  function endEdit() {
    S.edit = ''; S.picked = {};
    document.body.classList.remove('edit-on');
    $('#app').classList.remove('editing', 'editing-msgs');
    $('#editbar').hidden = true;
    renderRooms(); if (S.room) renderMsgs(false);
  }
  function editCount() { var n = Object.keys(S.picked).filter(function (k) { return S.picked[k]; }).length; $('#editGo').textContent = n + '개 ' + (S.edit === 'rooms' ? '톡방 숨기기' : '톡 숨기기'); $('#editGo').disabled = !n; }
  function applyEdit() {
    var keys = Object.keys(S.picked).filter(function (k) { return S.picked[k]; });
    if (S.edit === 'rooms') { var h = hiddenRooms(); keys.forEach(function (k) { if (h.indexOf(k) < 0) h.push(k); }); set(K.hiddenRooms, JSON.stringify(h)); toast('톡방 ' + keys.length + '개를 목록에서 숨겼어요'); }
    else { keys.forEach(hideMsg); toast('톡 ' + keys.length + '개를 이 앱에서만 숨겼어요'); }
    history.back();
  }
function runMenu(a2) {
        if (a2 === 'pickRooms') startEdit('rooms');
        else if (a2 === 'pickMsgs') startEdit('msgs');
        else if (a2 === 'unhideRooms') { set(K.hiddenRooms, '[]'); renderRooms(); toast('숨긴 톡방을 다시 보여줘요'); }
        else if (a2 === 'unhideMsgs') { set(K.hidden, '[]'); $('#hiddenCnt').textContent = '0개'; renderRooms(); if (S.room) renderMsgs(false); toast('숨긴 톡을 다시 보여줘요'); }
        else if (a2 === 'hideRoom') { var h3 = hiddenRooms(); h3.push(S.room); set(K.hiddenRooms, JSON.stringify(h3)); toast('목록에서 숨겼어요 (⋮ → 숨긴 톡방 다시 보기)'); history.back(); }
        else if (a2 === 'notion') window.open('https://www.notion.so/' + String(S.room).replace(/-/g, ''), '_blank', 'noopener');
        else if (a2 === 'invite') openSheet();
}
  function selBox(k) { return S.edit ? '<span class="sel-box' + (S.picked[k] ? ' on' : '') + '" data-pick="' + esc(k) + '" aria-hidden="true"></span>' : ''; }

  /* ── 프로젝트 정보: 톡방 본문 '## 작업 위치 / 할 일 / 참여 / 지금 여기까지' ── */
  function parseInfo(blocks) {
    var info = { now: [], where: [], todo: [], members: [] }, sec = '';
    (blocks || []).forEach(function (b) {
      if (b.t === 'h') { var h = String(b.text || ''); sec = /지금 여기까지/.test(h) ? 'now' : /작업 위치/.test(h) ? 'where' : /할 일/.test(h) ? 'todo' : /참여/.test(h) ? 'members' : /대화/.test(h) ? 'stop' : ''; return; }
      var t = String(b.text || '').trim(); if (!t || !sec || sec === 'stop') return;
      if (sec === 'todo') { var done = /^☑|^\[x\]/i.test(t); var open = /^☐|^\[ \]/.test(t); if (done || open) info.todo.push({ done: done, text: t.replace(/^(☑|☐|\[x\]|\[ \])\s*/i, '') }); }
      else if (sec === 'members') { AIS.forEach(function (a) { if (t.indexOf(a[0]) === 0 && info.members.indexOf(a[0]) < 0) info.members.push(a[0]); }); }
      else info[sec].push(t);
    });
    return info;
  }
  function progress(info) { var n = info ? info.todo.length : 0, d = n ? info.todo.filter(function (x) { return x.done; }).length : 0; return { n: n, d: d, pct: n ? Math.round(d / n * 100) : 0 }; }
  function members(id) {
    var out = ((S.info[id] && S.info[id].members) || []).slice();
    (S.msgs[id] || []).forEach(function (m) { var r = /\[참여\]\s*@([가-힣A-Za-z]+)/.exec(m.text || ''); if (r && out.indexOf(r[1]) < 0) out.push(r[1]); });
    return out;
  }
  function loadInfo(id, force) {
    if (!force && S.infoAt[id] && Date.now() - S.infoAt[id] < 600000) return Promise.resolve();
    return api('/api/reports?any=1&id=' + encodeURIComponent(id)).then(function (j) { S.info[id] = parseInfo(j.blocks); S.infoAt[id] = Date.now(); })
      .catch(function () { S.infoAt[id] = Date.now(); });
  }
  function renderInfo() {
    var box = $('#pinfo'); if (!box) return;
    var id = S.room, info = S.info[id];
    if (!id || !PROJ.test((S.rooms.filter(function (r) { return r.id === id; })[0] || {}).title || '')) { box.innerHTML = ''; return; }
    if (!info) { box.innerHTML = '<div class="pi"><p class="muted" style="margin:0">프로젝트 정보 불러오는 중…</p></div>'; return; }
    var pr = progress(info), mem = members(id);
    var html = '<div class="pi"><button type="button" class="pi-top" id="infoToggle" aria-expanded="' + S.infoOpen + '"><span>진행률 · 할 일 ' + (S.infoOpen ? '⌃' : '⌄') + '</span><span class="pi-pct">' + (pr.n ? pr.d + '/' + pr.n + ' · ' + pr.pct + '%' : '할 일 없음') + '</span></button>' +
      '<div class="pi-bar"><i class="w' + (Math.round(pr.pct / 5) * 5) + '"></i></div>';
    if (S.infoOpen) {
      var todo = info.todo.filter(function (x) { return !x.done; }).concat(info.todo.filter(function (x) { return x.done; }));
      if (todo.length) html += '<p class="pi-h">할 일</p>' + todo.map(function (x) { return '<p class="pi-li' + (x.done ? ' done' : '') + '">' + (x.done ? '☑ ' : '☐ ') + rich(x.text) + '</p>'; }).join('');
      if (info.where.length) html += '<p class="pi-h">작업 위치 (깃허브·폴더)</p>' + info.where.map(function (t) { return '<p class="pi-li">' + rich(t) + '</p>'; }).join('');
      if (info.now.length) html += '<p class="pi-h">지금 여기까지</p>' + info.now.map(function (t) { return '<p class="pi-li">' + rich(t) + '</p>'; }).join('');
    }
    html += '<p class="pi-h">참여</p><div class="mem">' + mem.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '<button type="button" id="addMember">+ AI 초대</button></div></div>';
    box.innerHTML = html;
  }
  function renderMentions() {
    var row = $('#mentionRow'); if (!row) return;
    var mem = S.room ? members(S.room) : [];
    if (!mem.length && S.room) mem = ['클로드'];
    row.innerHTML = mem.map(function (n) { return '<button type="button" data-mention="' + esc(n) + '">@' + esc(n) + '</button>'; }).join('');
  }
  function openSheet() {
    var have = members(S.room);
    var left = AIS.filter(function (a) { return have.indexOf(a[0]) < 0; });
    $('#sheetOpts').innerHTML = left.length ? left.map(function (a) { return '<button type="button" class="opt" data-invite="' + esc(a[0]) + '">' + esc(a[0]) + '</button>'; }).join('') : '<p class="empty">모두 참여 중이에요.</p>';
    $('#sheet').hidden = false;
    history.pushState({ tab: 'chat', room: S.room, sheet: 1 }, '', '#chat');
  }
  function invite(name) {
    var id = S.room; if (!id) return;
    var text = '[참여] @' + name + ' 이 톡방에 들어와 주세요. 이 프로젝트를 작업하면 여기에 [완료] 한 줄 남겨 주세요.';
    api('/api/chat', { room: id, text: text }).then(function () { toast(name + '를 초대했어요'); return loadMsgs(true); }).then(function () { renderInfo(); renderMentions(); })
      .catch(function () { toast('초대하지 못했어요. 잠시 후 다시'); });
  }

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
    var list = (S.msgs[r.id] || []).filter(function (m) { return !isHidden(msgKey(r.id, m)); }), last = list[list.length - 1];
    var prev = last ? (person(last.from).name + ': ' + String(last.text || '').replace(/^\s*\[[^\]]{1,12}\]\s*/, '').replace(/\s+/g, ' ')) : (S.msgs[r.id] ? '아직 대화가 없어요' : '…');
    var n = unread(r.id);
    var pr = PROJ.test(r.title) && S.info[r.id] ? progress(S.info[r.id]) : null;
    return '<button type="button" class="rl-row" ' + (S.edit === 'rooms' ? 'data-pick="' + esc(r.id) + '"' : 'data-room="' + esc(r.id) + '"') + '>' + (S.edit === 'rooms' ? selBox(r.id) : '') + '<span class="rl-av" aria-hidden="true">' + esc(roomIcon(r)) + '</span>' +
      '<span class="rl-main"><span class="rl-name">' + esc(cleanTitle(r.title)) + (pr && pr.n ? ' <small class="pi-pct">' + pr.pct + '%</small>' : '') + '</span><span class="rl-prev">' + esc(prev.slice(0, 80)) + '</span>' +
      (pr && pr.n ? '<span class="rl-prog"><i class="w' + (Math.round(pr.pct / 5) * 5) + '"></i></span>' : '') + '</span>' +
      '<span class="rl-side"><span>' + esc(last ? ago(last.at) : '') + '</span>' + (n ? '<span class="rl-new">' + (n > 9 ? '9+' : n) + '</span>' : '') + '</span></button>';
  }
  function byRecent(a, b) { var la = (S.msgs[a.id] || []).slice(-1)[0], lb = (S.msgs[b.id] || []).slice(-1)[0]; return ((lb && lb.at) || '').localeCompare((la && la.at) || ''); }
  function renderRooms() {
    var vis = visibleRooms();
    var meet = vis.filter(function (r) { return !PROJ.test(r.title); }).sort(byRecent);
    var proj = vis.filter(function (r) { return PROJ.test(r.title); }).sort(byRecent);
    $('#cntMeet').textContent = meet.length; $('#cntProj').textContent = proj.length;
    $('#rlMeet').innerHTML = meet.length ? meet.map(rowHtml).join('') : '<p class="empty">진행 중인 회의가 없어요.</p>';
    $('#rlProj').innerHTML = proj.length ? proj.map(rowHtml).join('') : '<p class="empty">프로젝트 톡방이 없어요.</p>';
    var total = vis.reduce(function (n, r) { return n + unread(r.id); }, 0);
    badge('bChat', total);
    if (S.room) {
      $('#composerTo').textContent = roomTitle(S.room) + '에 답장';
      $('#roomTitle').textContent = roomTitle(S.room);
    }
  }
  function showRoom(id, fromPop) {
    var opening = !!id && id !== S.room;
    S.room = id || '';
    if (opening && !fromPop) history.pushState({ tab: 'chat', room: S.room }, '', '#chat');
    var inRoom = !!S.room;
    $('#roomList').hidden = inRoom; $('#roomView').hidden = !inRoom;
    $('#app').classList.toggle('in-list', !inRoom);
    if (inRoom) { set(K.room, S.room); S.sel = ''; renderRooms(); renderInfo(); renderMentions(); renderMsgs(true); loadMsgs(true).catch(function () { toast('대화방을 불러오지 못했어요'); }); loadInfo(S.room).then(function () { renderInfo(); renderMentions(); }); }
    else { S.room = ''; renderRooms(); window.scrollTo(0, 0); }
  }
  function renderMsgs(toBottom) {
    var box = $('#msgs');
    if (!S.room) return;
    var room = S.room;
    var list = (S.msgs[room] || []).filter(function (m) { return !isHidden(msgKey(room, m)); });
    if (!list.length) { box.innerHTML = '<p class="empty">' + (S.msgs[room] ? '아직 대화가 없어요.' : '불러오는 중…') + '</p>'; return; }
    box.innerHTML = list.slice(-80).map(function (m, i) {
      var mk = msgKey(room, m);
      var hideBtn = S.sel === mk ? '<button type="button" class="hide-btn" data-hide="' + esc(mk) + '">이 앱에서만 숨기기</button>' : '';
      var p = person(m.from);
      var text = String(m.text || '').replace(/^\s*\[[^\]]{1,12}\]\s*/, '');
      var key = 'm' + (m.at || i);
      var long = text.length > 360;
      var bub = '<div class="bubble k-' + (p.me ? 'me' : (BUBBLE[m.from] ? m.from : 'etc')) + (long && !S.open[key] ? ' clip' : '') + '" data-sel="' + esc(mk) + '">' + rich(text) + '</div>';
      if (S.edit === 'msgs') hideBtn = '';
      if (p.me) return '<div class="msg me"' + (S.edit === 'msgs' ? ' data-pick="' + esc(mk) + '"' : '') + '>' + selBox(mk) + '<div class="to">→ ' + esc(roomTitle(room)) + '</div><div class="msg-row">' + bub + '<span class="msg-time">' + esc(hm(m.at)) + '</span></div>' + hideBtn + '</div>';
      return '<div class="msg"' + (S.edit === 'msgs' ? ' data-pick="' + esc(mk) + '"' : '') + '>' + selBox(mk) + '<div class="av" aria-hidden="true">' + ((window.TALK_AV && TALK_AV(m.from)) || esc(p.emoji)) + '</div><div><div class="msg-name">' + esc(p.name) + '</div>' +
        '<div class="msg-row"><div>' + bub + (long ? '<button class="bubble-more" type="button" data-more="' + esc(key) + '">' + (S.open[key] ? '접기' : '더보기') + '</button>' : '') + hideBtn + '</div><span class="msg-time">' + esc(hm(m.at)) + '</span></div></div></div>';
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
        var r = S.rooms.filter(function (x) { return x.id === id; })[0] || {};
        return Promise.all([
          api('/api/chat?room=' + encodeURIComponent(id)).then(function (j) { S.msgs[id] = j.messages || []; }).catch(function () {}),
          PROJ.test(r.title || '') ? loadInfo(id) : null
        ]);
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
      if (id === S.room && S.tab === 'chat') { renderMsgs(toBottom); renderInfo(); renderMentions(); }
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

  /* ── 딸깍: 응모·당첨·적립 (노션 '[딸깍] 응모·당첨·적립 데이터' 페이지를 읽음) ──
     줄 형식: '## 일정' 아래 "날짜 | 종류(마감·발표·제출) | 분류 | 이름 | 상태 | 메모"
     당첨·미당첨·완료·추가는 그 페이지 '## 대화'에 "[나영] [딸깍] 당첨: 이름" 한 줄로 남고, 귤이가 본문을 고쳐요.
     담당(귤이·감이·통합): 일정 줄 7번째 칸 → 없으면 이름의 '·' 뒤 토큰 → 메모 앞쪽 순서로 읽어요. 둘 다 적혀 있으면 '함께'. */
  var CLICK_PAGE = '430f852d228f813db125ced7dc2622bd';
  var CK = { sub: 'ny-hub:clickSub', memo: 'ny-hub:memo' };
  var C = { loaded: false, err: false, num: [], items: [], earn: [], routine: [], sub: get(CK.sub, 'todo'), cat: '전체', who: '전체', month: '', day: '' };
  var WHO = ['전체', '귤이', '감이', '통합'];
  function whoOf() {
    for (var i = 0; i < arguments.length; i++) {
      var t = String(arguments[i] || '');
      if (!t) continue;
      var g = /귤이/.test(t), k = /감이/.test(t);
      if (g && k) return '함께';
      if (g) return '귤이';
      if (k) return '감이';
      if (/통합/.test(t)) return '통합';
    }
    return '';
  }
  function afterDot(n) { var i = String(n || '').lastIndexOf('·'); return i < 0 ? '' : n.slice(i + 1); }
  function toN(v) { var m = String(v || '').replace(/,/g, '').match(/-?\d+/); return m ? +m[0] : null; }
  function cells(t) { return String(t || '').split('|').map(function (x) { return x.trim(); }); }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function today() { return ymd(new Date()); }
  function parseClick(blocks) {
    var sec = '', num = [], items = [], earn = [], routine = [], log = [];
    (blocks || []).forEach(function (b) {
      var t = String(b.text || '').trim();
      if (b.t === 'h') { sec = /숫자/.test(t) ? 'num' : /일정/.test(t) ? 'items' : /적립|후기/.test(t) ? 'earn' : /루틴/.test(t) ? 'routine' : /대화/.test(t) ? 'log' : ''; return; }
      if (!t) return;
      var c = cells(t);
      if (sec === 'num' && c.length >= 2) num.push({ label: c[0], value: c[1], sub: c[2] || '' });
      else if (sec === 'items' && /^\d{4}-\d{2}-\d{2}/.test(c[0])) items.push({ date: c[0].slice(0, 10), kind: c[1] || '', cat: c[2] || '기타', name: c[3] || '', state: c[4] || '', memo: c[5] || '', who: whoOf(c[6], afterDot(c[3]), c[5]) });
      else if (sec === 'earn' && c.length >= 2) earn.push({ name: c[0], value: c[1], memo: c[2] || '', who: whoOf(c[3], afterDot(c[0]), c[0]) });
      else if (sec === 'routine' && c.length >= 2) routine.push({ name: c[0], when: c[1], memo: c[2] || '', who: c[3] || '', owner: whoOf(c[3]) });
      else if (sec === 'log') log.push(t);
    });
    /* 앱에서 누른 결과를 귤이가 반영하기 전에도 바로 보이게 */
    log.forEach(function (l) {
      var m = l.match(/\[딸깍\]\s*(당첨|미당첨|완료):\s*(.+)$/);
      if (m) { items.forEach(function (it) { if (it.name === m[2].trim()) it.state = m[1] === '완료' ? '제출' : m[1]; }); return; }
      var a = l.match(/\[딸깍\]\s*추가:\s*(.+)$/);
      if (a) { var c = cells(a[1]); if (/^\d{4}-\d{2}-\d{2}/.test(c[0]) && !items.some(function (it) { return it.name === c[3] && it.date === c[0]; })) items.push({ date: c[0], kind: c[1] || '마감', cat: c[2] || '기타', name: c[3] || '', state: c[4] || '할 일', memo: c[5] || '', pending: true }); }
    });
    items.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    C.num = num; C.items = items; C.earn = earn; C.routine = routine;
  }
  function loadClick() {
    return api('/api/reports?any=1&id=' + CLICK_PAGE).then(function (j) { parseClick(j.blocks || []); C.loaded = true; C.err = false; renderClick(); })
      .catch(function () { C.err = true; renderClick(); });
  }
  function stBadge(s) {
    var cls = s === '당첨' ? 'win' : s === '미당첨' ? 'lose' : s === '할 일' ? 'todo' : s === '제출' ? 'sent' : 'wait';
    return '<span class="ck-st ' + cls + '">' + esc(s || '대기') + '</span>';
  }
  function dday(d) { var n = Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5); return n === 0 ? '오늘' : n > 0 ? 'D-' + n : (-n) + '일 지남'; }
  function ckCard(it, btns) {
    return '<article class="ck-card" data-ck="' + esc(it.name) + '">' +
      '<div class="ck-top"><span class="ck-cat">' + esc(it.cat) + ' · ' + esc(it.kind) + '</span><span class="ck-tags">' + whoBadge(it.who) + stBadge(it.state) + '</span></div>' +
      '<p class="ck-name">' + esc(it.name) + (it.pending ? ' <span class="ck-pend">추가 요청</span>' : '') + '</p>' +
      (it.memo ? '<p class="ck-memo">' + rich(it.memo) + '</p>' : '') +
      '<div class="ck-foot"><span>' + esc(it.date.slice(5).replace('-', '/')) + ' ' + esc(it.kind) + ' · ' + dday(it.date) + '</span>' + (btns || '') + '</div></article>';
  }
  function cats() { var o = ['전체']; C.items.forEach(function (it) { if (o.indexOf(it.cat) < 0) o.push(it.cat); }); return o; }
  function byCat(list) { return byWho(C.cat === '전체' ? list : list.filter(function (it) { return it.cat === C.cat; })); }
  /* 담당 필터: 전체·통합 = 다 보기(통합은 합산), 귤이/감이 = 그 사람 몫 + 둘이 함께 한 것. 적립·후기에서 통합은 통합 줄만 */
  function byWho(list, earn) {
    if (C.who === '전체') return list;
    if (C.who === '통합') return earn ? list.filter(function (x) { return x.who === '통합' || !x.who; }) : list;
    return list.filter(function (x) { var w = x.who || x.owner; return w === C.who || w === '함께'; });
  }
  function whoBadge(w) { return w ? '<span class="ck-who w-' + (w === '귤이' ? 'g' : w === '감이' ? 'k' : w === '함께' ? 'b' : 't') + '">' + esc(w) + '</span>' : ''; }
  /* 담당별 누적: '## 숫자'의 "귤이 …|N건" 줄 → 적립·후기의 "… 누적" 줄 → 통합 − 다른 사람 */
  function whoTotal(w, total) {
    var hit = C.num.filter(function (n) { return whoOf(n.label) === w; })[0];
    if (hit) return { value: hit.value, sub: hit.sub };
    var e = C.earn.filter(function (x) { return x.who === w && /누적/.test(x.name); })[0];
    if (e) return { value: e.value, sub: e.memo };
    var other = w === '귤이' ? '감이' : '귤이', o = C.num.filter(function (n) { return whoOf(n.label) === other; })[0] || C.earn.filter(function (x) { return x.who === other && /누적/.test(x.name); })[0];
    var tn = toN(total), on = o ? toN(o.value) : null;
    if (tn != null && on != null) return { value: (tn - on).toLocaleString('ko-KR') + '건', sub: '통합 − ' + other };
    return { value: '-', sub: '' };
  }
  function renderClick() {
    var box = $('#clickBody'); if (!box) return;
    $('#clickAt').textContent = (new Date().getMonth() + 1) + '.' + ('0' + new Date().getDate()).slice(-2) + ' 기준';
    if (!C.loaded) { box.innerHTML = '<p class="empty">' + (C.err ? '딸깍 데이터를 불러오지 못했어요.' : '불러오는 중…') + '</p>'; return; }
    var t = today();
    var todo = C.items.filter(function (it) { return it.state === '할 일'; });
    var wait = C.items.filter(function (it) { return it.kind === '발표' && (it.state === '대기' || !it.state); });
    var due = C.items.filter(function (it) { return it.kind === '마감' && it.date >= t && it.state !== '제출'; });
    var stat = function (label, value, sub, cls) { return '<div class="ck-stat ' + (cls || '') + '"><span>' + esc(label) + '</span><b>' + esc(value) + '</b><em>' + esc(sub || '') + '</em></div>'; };
    var n0 = C.num[0] || { label: '누적 응모', value: '-', sub: '' }, n1 = C.num[1] || { label: '당첨', value: '-', sub: '' };
    var wins = C.items.filter(function (it) { return it.state === '당첨'; }).length;
    var tg = whoTotal('귤이', n0.value), tk = whoTotal('감이', n0.value);
    var html = '<div class="ck-stats">' + stat(n0.label.replace(/\s*\(?통합\)?$/, '') + '(통합)', n0.value, n0.sub, 'g') + stat('귤이', tg.value, tg.sub, 'y') +
      stat('감이', tk.value, tk.sub, 'k') + stat(n1.label, n1.value, n1.sub || (wins ? '앱 체크 ' + wins + '건' : ''), 'o') + '</div>' +
      '<p class="ck-mini"><span>📅 발표 대기 <b>' + wait.length + '</b></span><span>✋ 직접 할 일 <b>' + todo.length + '</b></span></p>';
    var soon = C.items.filter(function (it) { return it.date >= t && it.date <= ymd(new Date(Date.now() + 7 * 864e5)) && it.state !== '미당첨'; });
    html += '<div class="ck-banner"><b>📣 다가오는 일정 · 7일</b>' + (soon.length ? soon.slice(0, 5).map(function (it) { return '<p>' + esc(it.date.slice(5).replace('-', '/')) + ' ' + esc(it.kind) + ' · ' + esc(it.name) + '</p>'; }).join('') : '<p class="muted">7일 안에 잡힌 일정이 없어요.</p>') + '</div>';
    var subs = [['todo', '발표·할 일'], ['cal', '달력'], ['all', '응모 내역'], ['earn', '적립·후기'], ['routine', '루틴']];
    html += '<div class="ck-seg">' + subs.map(function (s) { return '<button type="button" data-cksub="' + s[0] + '" class="' + (C.sub === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('') + '</div>';
    html += '<div class="ck-chips ck-whos">' + WHO.map(function (w) { return '<button type="button" data-ckwho="' + w + '" class="' + (C.who === w ? 'on' : '') + '">' + (w === '전체' ? '담당 전체' : w) + '</button>'; }).join('') + '</div>';
    if (C.sub === 'todo' || C.sub === 'all') html += '<div class="ck-chips">' + cats().map(function (c) { return '<button type="button" data-ckcat="' + esc(c) + '" class="' + (C.cat === c ? 'on' : '') + '">' + esc(c) + '</button>'; }).join('') + '</div>';
    var wl = function (it) { return '<span class="ck-btns"><button type="button" data-ckmark="당첨">당첨</button><button type="button" data-ckmark="미당첨">미당첨</button></span>'; };
    if (C.sub === 'todo') {
      var td = byCat(todo), wt = byCat(wait);
      html += '<div class="sec-h"><span>✋ 직접 할 일</span><b class="chip">' + td.length + '</b><i></i></div>' + (td.length ? td.map(function (it) { return ckCard(it, '<span class="ck-btns"><button type="button" data-ckmark="완료">했어요</button></span>'); }).join('') : '<p class="empty">직접 할 일이 없어요.</p>');
      html += '<div class="sec-h"><span>📅 발표 대기</span><b class="chip">' + wt.length + '</b><i></i></div>' + (wt.length ? wt.map(function (it) { return ckCard(it, it.date <= t ? wl(it) : ''); }).join('') : '<p class="empty">기다리는 발표가 없어요.</p>');
    } else if (C.sub === 'all') {
      var all = byCat(C.items.slice().reverse());
      html += all.length ? all.map(function (it) { return ckCard(it, it.kind === '발표' && it.state === '대기' ? wl(it) : ''); }).join('') : '<p class="empty">응모 내역이 없어요.</p>';
    } else if (C.sub === 'cal') html += calHtml();
    else if (C.sub === 'earn') html += byWho(C.earn, true).length ? '<div class="box">' + byWho(C.earn, true).map(function (e) { return '<div class="ck-row"><div><b>' + esc(e.name) + '</b> ' + whoBadge(e.who) + '<p>' + rich(e.memo) + '</p></div><span class="ck-val">' + esc(e.value) + '</span></div>'; }).join('') + '</div>' : '<p class="empty">적립·후기 기록이 없어요.</p>';
    else if (C.sub === 'routine') html += byWho(C.routine).length ? '<div class="box">' + byWho(C.routine).map(function (r) { return '<div class="ck-row"><div><b>' + esc(r.name) + '</b><p>' + esc(r.memo) + '</p><p class="muted">주기 ' + esc(r.when) + (r.who ? ' · ' + esc(r.who) : '') + '</p></div><span class="ck-on">가동 중</span></div>'; }).join('') + '</div>' : '<p class="empty">루틴이 없어요.</p>';
    box.innerHTML = html;
  }
  function calHtml() {
    var now = new Date(), m = C.month || (now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2));
    var y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1, first = new Date(y, mo, 1), days = new Date(y, mo + 1, 0).getDate(), t = today();
    var map = {}; byWho(C.items).forEach(function (it) { if (it.date.slice(0, 7) === m) (map[it.date] = map[it.date] || []).push(it); });
    var h = '<div class="cal-head"><button type="button" data-ckmon="-1" aria-label="이전 달">‹</button><b>' + y + '년 ' + (mo + 1) + '월</b><button type="button" data-ckmon="1" aria-label="다음 달">›</button></div>' +
      '<div class="cal-leg"><span class="k-ann">발표</span><span class="k-due">마감·할 일</span><span class="k-sent">제출 완료</span></div><div class="cal">' +
      ['일', '월', '화', '수', '목', '금', '토'].map(function (d, i) { return '<span class="cal-w' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '">' + d + '</span>'; }).join('');
    for (var i = 0; i < first.getDay(); i++) h += '<span></span>';
    for (var d = 1; d <= days; d++) {
      var key = m + '-' + ('0' + d).slice(-2), list = map[key] || [];
      h += '<button type="button" class="cal-d' + (key === t ? ' today' : '') + (key === C.day ? ' pick' : '') + '" data-ckday="' + key + '"><i>' + d + '</i>' +
        list.slice(0, 2).map(function (it) { var k = it.kind === '발표' ? 'k-ann' : it.state === '제출' ? 'k-sent' : 'k-due'; return '<u class="' + k + '">' + (it.state === '제출' ? '✓' : '') + esc(it.name.replace(/[「」]/g, '').slice(0, 4)) + '</u>'; }).join('') +
        (list.length > 2 ? '<s>+' + (list.length - 2) + '</s>' : '') + '</button>';
    }
    h += '</div>';
    var sel = C.day && map[C.day] ? map[C.day] : null;
    if (C.day) h += '<div class="sec-h"><span>' + esc(C.day.slice(5).replace('-', '/')) + '</span><b class="chip">' + (sel ? sel.length : 0) + '</b><i></i></div>' + (sel ? sel.map(function (it) { return ckCard(it, ''); }).join('') : '<p class="empty">이날 일정이 없어요.</p>');
    return h;
  }
  function clickMark(name, mark) {
    var text = '[딸깍] ' + mark + ': ' + name;
    C.items.forEach(function (it) { if (it.name === name) it.state = mark === '완료' ? '제출' : mark; });
    renderClick();
    return api('/api/chat', { room: CLICK_PAGE, text: text }).then(function () { toast(mark === '완료' ? '했어요로 남겼어요' : mark + '으로 남겼어요 · 귤이가 반영해요'); })
      .catch(function () { toast('노션에 남기지 못했어요. 다시 눌러 주세요'); loadClick(); });
  }

  /* ── 입력 시트 (딸깍 추가 · 비서에게 요청) ── */
  function formSheet(kind) {
    var f = $('#fsheetForm'), fl = $('#fsheetFields');
    if (kind === 'click') {
      $('#fsheetTitle').textContent = '딸깍 일정 추가';
      fl.innerHTML = '<label>날짜<input type="date" name="date" required value="' + today() + '"></label>' +
        '<label>종류<select name="kind"><option>마감</option><option>발표</option><option>제출</option></select></label>' +
        '<label>분류<input name="cat" placeholder="공모전 · 체험단 · 공공기관 설문" value="공모전"></label>' +
        '<label>이름<input name="name" required placeholder="공모전·이벤트 이름"></label>' +
        '<label>메모<input name="memo" placeholder="경품·접수번호·할 일"></label>';
    } else {
      $('#fsheetTitle').textContent = '비서에게 요청';
      fl.innerHTML = '<label>무엇을 할지<input name="title" required placeholder="한 줄로 적어 주세요"></label>' +
        '<label>누구에게<select name="assignee">' + AIS.map(function (a) { return '<option>' + a[0] + '</option>'; }).join('') + '</select></label>' +
        '<label>우선순위<select name="priority"><option>보통</option><option>높음</option><option>긴급</option><option>낮음</option></select></label>' +
        '<label>자세히<textarea name="body" rows="3" placeholder="참고 링크·조건 (선택)"></textarea></label>';
    }
    f.setAttribute('data-kind', kind);
    $('#fsheet').hidden = false;
    history.pushState({ tab: S.tab, room: '', fsheet: 1 }, '', '#' + S.tab);
    var first = f.querySelector('input[name=name],input[name=title]'); if (first) setTimeout(function () { first.focus(); }, 50);
  }
  function submitForm(e) {
    e.preventDefault();
    var f = $('#fsheetForm'), kind = f.getAttribute('data-kind'), v = function (n) { var x = f.querySelector('[name=' + n + ']'); return x ? x.value.trim() : ''; };
    var btn = $('#fsheetGo'); btn.disabled = true;
    var job;
    if (kind === 'click') {
      if (!v('name')) { btn.disabled = false; toast('이름을 적어 주세요'); return; }
      var st = v('kind') === '발표' ? '대기' : v('kind') === '제출' ? '제출' : '할 일';
      var line = [v('date'), v('kind'), v('cat') || '기타', v('name'), st, v('memo')].join(' | ');
      job = api('/api/chat', { room: CLICK_PAGE, text: '[딸깍] 추가: ' + line }).then(function () { toast('추가했어요 · 귤이가 일정에 넣어요'); return loadClick(); });
    } else {
      if (!v('title')) { btn.disabled = false; toast('무엇을 할지 한 줄로 적어 주세요'); return; }
      job = api('/api/request', { title: v('title'), assignee: v('assignee'), priority: v('priority'), body: v('body') }).then(function (j) { if (j && j.item) S.queue.unshift(j.item); renderAll(); toast(v('assignee') + '에게 요청했어요'); });
    }
    job.then(function () { history.back(); }).catch(function () { toast('보내지 못했어요. 다시 눌러 주세요'); }).then(function () { btn.disabled = false; });
  }

  /* ── 비서현황 · 메모 (비서실 대시보드에 있던 것) ── */
  function renderStaff() {
    var el = $('#staffBox'); if (!el) return;
    var who = {}; AIS.forEach(function (a) { who[a[0]] = { run: 0, wait: 0, need: 0, last: '' }; });
    S.queue.forEach(function (i) { (i.assignees || []).forEach(function (n) { var w = who[n]; if (!w) return; if (i.status === '진행 중') w.run++; else if (i.status === '대기') w.wait++; else if (i.status === '확인 필요') w.need++; }); });
    S.tasks.forEach(function (t) { var n = t.who || t.owner || (t.assignees || [])[0]; AIS.forEach(function (a) { if (a[1] === n) n = a[0]; }); var w = who[n]; if (w && !w.last && t.title) w.last = t.title; });
    el.innerHTML = AIS.map(function (a) { var w = who[a[0]]; return '<div class="ck-row"><div><b>' + esc(a[0]) + '</b><p class="muted">' + (w.last ? '최근 · ' + esc(w.last) : '최근 기록 없음') + '</p></div><span class="ck-val small">진행 ' + w.run + ' · 대기 ' + w.wait + (w.need ? ' · 확인 ' + w.need : '') + '</span></div>'; }).join('');
  }
  function memos() { try { return JSON.parse(get(CK.memo, '[]')) || []; } catch (e) { return []; } }
  function renderMemo() {
    var el = $('#memoList'); if (!el) return;
    var m = memos();
    el.innerHTML = m.length ? m.map(function (x, i) { return '<div class="ck-row"><div><p class="memo-t">' + rich(x.t) + '</p><p class="muted">' + esc(ago(x.at)) + '</p></div><button type="button" class="more" data-memodel="' + i + '">지우기</button></div>'; }).join('') : '<p class="empty">메모가 없어요. 이 기기에만 저장돼요.</p>';
  }

  /* ── 공통 ── */
  function badge(id, n) { var b = document.getElementById(id); if (!b) return; b.textContent = n > 9 ? '9+' : String(n || ''); b.hidden = !n; }
  function renderAll() { renderHome(); renderTodo(); renderReports(); renderStaff(); }
  function setTab(t, fromPop) {
    if (TABS.indexOf(t) < 0) t = 'home';
    var changed = t !== S.tab;
    S.tab = t; set(K.tab, t);
    $all('.view').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== t; });
    $all('#tabbar button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    $('#app').classList.toggle('is-chat', t === 'chat');
    if (t === 'chat') { showRoom(fromPop ? ((history.state && history.state.room) || '') : '', true); loadPreviews(false); }
    if (t === 'report') { var top = S.reports[0]; if (top) set(K.seenReport, top.created || ''); badge('bReport', 0); }
    if (t === 'click') { renderClick(); loadClick(); }
    if (t === 'set') renderMemo();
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
      var cs = e.target.closest('[data-cksub]'); if (cs) { C.sub = cs.getAttribute('data-cksub'); set(CK.sub, C.sub); renderClick(); return; }
      var cc = e.target.closest('[data-ckcat]'); if (cc) { C.cat = cc.getAttribute('data-ckcat'); renderClick(); return; }
      var cw = e.target.closest('[data-ckwho]'); if (cw) { C.who = cw.getAttribute('data-ckwho'); renderClick(); return; }
      var cm = e.target.closest('[data-ckmark]'); if (cm) { var card0 = cm.closest('[data-ck]'); cm.disabled = true; clickMark(card0.getAttribute('data-ck'), cm.getAttribute('data-ckmark')); return; }
      var cmo = e.target.closest('[data-ckmon]'); if (cmo) { var nw = new Date(); var base = C.month || (nw.getFullYear() + '-' + ('0' + (nw.getMonth() + 1)).slice(-2)); var dd = new Date(+base.slice(0, 4), +base.slice(5, 7) - 1 + (+cmo.getAttribute('data-ckmon')), 1); C.month = dd.getFullYear() + '-' + ('0' + (dd.getMonth() + 1)).slice(-2); C.day = ''; renderClick(); return; }
      var cd = e.target.closest('[data-ckday]'); if (cd) { var k0 = cd.getAttribute('data-ckday'); C.day = C.day === k0 ? '' : k0; renderClick(); return; }
      if (e.target.closest('#clickAdd')) { formSheet('click'); return; }
      if (e.target.closest('#reqBtn')) { formSheet('req'); return; }
      if (e.target.closest('#fsheetClose') || e.target.id === 'fsheet') { history.back(); return; }
      var md = e.target.closest('[data-memodel]'); if (md) { var mm = memos(); mm.splice(+md.getAttribute('data-memodel'), 1); set(CK.memo, JSON.stringify(mm)); renderMemo(); return; }
      if (e.target.closest('#memoSave')) { var mi = $('#memoInput'); if (mi.value.trim()) { var m2 = memos(); m2.unshift({ t: mi.value.trim(), at: new Date().toISOString() }); set(CK.memo, JSON.stringify(m2.slice(0, 200))); mi.value = ''; renderMemo(); toast('메모했어요 (이 기기)'); } return; }
      var p = e.target.closest('[data-peek]'); if (p) { togglePeek(p.getAttribute('data-peek')); return; }
      var r = e.target.closest('[data-report]'); if (r) { toggleReport(r.getAttribute('data-report')); return; }
      var a = e.target.closest('[data-act]'); if (a) { var c = a.closest('[data-id]'); a.disabled = true; Promise.resolve(act(c.getAttribute('data-id'), a.getAttribute('data-act'))).then(function () { a.disabled = false; }); return; }
      var m = e.target.closest('[data-more]'); if (m) { var k = m.getAttribute('data-more'); S.open[k] = !S.open[k]; renderMsgs(false); return; }
      var rm = e.target.closest('[data-room]'); if (rm) { showRoom(rm.getAttribute('data-room')); return; }
      if (S.edit) {
        var pk = e.target.closest('[data-pick]'); if (pk) { var kk = pk.getAttribute('data-pick'); S.picked[kk] = !S.picked[kk]; editCount(); if (S.edit === 'rooms') renderRooms(); else renderMsgs(false); return; }
        if (e.target.closest('#editCancel')) { history.back(); return; }
        if (e.target.closest('#editGo')) { applyEdit(); return; }
        if (!e.target.closest('#tabbar')) return;
      }
      if (e.target.closest('#listMenu')) { var hn = hiddenRooms().length; menu('채팅', [['pickRooms', '톡방 숨기기 (여러 개 고르기)']].concat(hn ? [['unhideRooms', '숨긴 톡방 다시 보기 (' + hn + '개)']] : []).concat([['unhideMsgs', '숨긴 톡 다시 보기 (' + hiddenList().length + '개)']])); return; }
      if (e.target.closest('#roomMenu')) { menu(roomTitle(S.room), [['pickMsgs', '톡 숨기기 (여러 개 고르기)'], ['hideRoom', '이 톡방 목록에서 숨기기'], ['notion', '노션에서 열기'], ['invite', 'AI 초대']]); return; }
      var mu = e.target.closest('[data-menu]'); if (mu) {
        S.pending = mu.getAttribute('data-menu'); history.back(); return;
      }
      if (e.target.closest('#backBtn')) { history.back(); return; }
      if (e.target.closest('#infoToggle')) { S.infoOpen = !S.infoOpen; renderInfo(); return; }
      if (e.target.closest('#addMember')) { openSheet(); return; }
      if (e.target.closest('#sheetClose') || e.target.id === 'sheet') { history.back(); return; }
      var inv = e.target.closest('[data-invite]'); if (inv) { var nm = inv.getAttribute('data-invite'); history.back(); invite(nm); return; }
      var mn = e.target.closest('[data-mention]'); if (mn) { var ta = $('#chatInput'); ta.value = ('@' + mn.getAttribute('data-mention') + ' ' + ta.value.replace(/^@\S+\s*/, '')); ta.focus(); grow(); return; }
      var hb = e.target.closest('[data-hide]'); if (hb) { hideMsg(hb.getAttribute('data-hide')); S.sel = ''; renderMsgs(false); renderRooms(); toast('이 앱에서만 숨겼어요 (노션 원문·비서들은 그대로)'); return; }
      if (e.target.closest('a')) return;
      var sl = e.target.closest('[data-sel]'); if (sl) { var k2 = sl.getAttribute('data-sel'); S.sel = S.sel === k2 ? '' : k2; renderMsgs(false); return; }
      if (e.target.id === 'applyBtn') {
        var ids = Object.keys(S.checked).filter(function (k) { return S.checked[k]; });
        e.target.disabled = true;
        ids.reduce(function (p, id) { return p.then(function () { return act(id, 'done'); }); }, Promise.resolve()).then(function () { S.checked = {}; renderTodo(); });
      }
    });
    document.addEventListener('change', function (e) { var c = e.target.getAttribute && e.target.getAttribute('data-check'); if (c) { S.checked[c] = e.target.checked; renderTodo(); } });
    $('#composer').addEventListener('submit', send);
    $('#fsheetForm').addEventListener('submit', submitForm);
    $('#chatInput').addEventListener('input', grow);
    $('#refreshBtn').addEventListener('click', function () { refresh(true); loadRooms().catch(function () {}); });
    $('#hiddenCnt').textContent = hiddenList().length + '개';
    $('#unhideBtn').addEventListener('click', function () { set(K.hidden, '[]'); $('#hiddenCnt').textContent = '0개'; renderMsgs(false); renderRooms(); toast('숨긴 톡을 다시 보여줘요'); });
    $('#lockBtn').addEventListener('click', function () { session(false); showLock('pin'); });
    $('#forgetBtn').addEventListener('click', function () { session(false); OPENED = null; DATA = null; dropKey().then(function () { showLock('pass', '이 기기에서 열쇠를 지웠어요'); }); });
    setInterval(function () { if (document.hidden || document.body.classList.contains('locked')) return; refresh(false); if (S.tab === 'click') loadClick(); if (S.room) loadMsgs(S.tab === 'chat' && window.innerHeight + window.scrollY > document.body.scrollHeight - 120).catch(function () {}); else loadPreviews(false); }, 60000);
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
      if (!$('#fsheet').hidden && !st.fsheet) { $('#fsheet').hidden = true; return; }
      if (!$('#sheet').hidden && !st.sheet) { $('#sheet').hidden = true; if (S.pending) { var pm = S.pending; S.pending = ''; runMenu(pm); } return; }
      if (S.edit && !st.edit) { endEdit(); return; }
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
