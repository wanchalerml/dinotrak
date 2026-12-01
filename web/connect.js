/* MCP-4 (#mcp-all-dino): the consent page for Claude (mcp.dinotrak.com/authorize sends the tracker here with the OAuth
   query) + "การเชื่อมต่อ AI" (list / revoke). Uses the game session the game page keeps (localStorage dt_session, gauth.js);
   the game API checks it, the age band (20+) and the consent version — this page only shows and asks. */
(function () {
  'use strict';
  var API = 'https://dino-api.rrevx.com', q = new URLSearchParams(location.search);
  try { if (q.get('api')) sessionStorage.setItem('dt_api', q.get('api')); API = sessionStorage.getItem('dt_api') || API; } catch (e) { if (q.get('api')) API = q.get('api'); }
  var $ = function (id) { return document.getElementById(id); };
  function session() { try { var s = JSON.parse(localStorage.getItem('dt_session') || 'null'); return s && s.access_token ? s.access_token : null; } catch (e) { return null; } } // an expired session gets 401 from the API → the sign-in box
  function call(method, path, body) {
    var h = { 'Content-Type': 'application/json' }, t = session(); if (t) h.Authorization = 'Bearer ' + t;
    return fetch(API + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'http_' + r.status); e.code = j.error; e.status = r.status; throw e; } return j; });
    });
  }
  var MSG = {
    age_not_allowed: 'บัญชีนี้ยังเชื่อม AI ไม่ได้ — เปิดให้เฉพาะผู้เล่นอายุ 20 ปีขึ้นไป',
    consent_required: 'เปิดเกมแล้วกดยอมรับข้อตกลงฉบับล่าสุดก่อน แล้วกลับมาที่หน้านี้',
    disabled: 'การเชื่อม AI กับ DinoTrak ยังไม่เปิด ลองใหม่ภายหลัง',
    invalid_client: 'ไม่รู้จักแอปที่ขอเชื่อม — เริ่มเชื่อมใหม่จาก Claude',
    invalid_redirect_uri: 'ที่อยู่ส่งกลับไม่ตรงกับที่แอปลงทะเบียน — เริ่มเชื่อมใหม่จาก Claude',
  };
  var say = function (e) { return MSG[e && e.code] || 'มีข้อผิดพลาด ลองใหม่อีกครั้ง (' + ((e && e.code) || 'network') + ')'; };

  // ── "การเชื่อมต่อ AI ของฉัน" ──
  function list() {
    if (!session()) return;
    call('GET', '/v1/mcp/grants').then(function (j) {
      var box = $('cn-list'); box.textContent = '';
      $('cn-mine-empty').hidden = j.grants.length > 0;
      if (!j.grants.length) $('cn-mine-empty').textContent = 'ยังไม่มีการเชื่อมต่อ AI';
      j.grants.forEach(function (g) {
        var row = document.createElement('div'); row.className = 'grant'; row.setAttribute('data-grant', g.id);
        var t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
        b.textContent = g.name || 'แอปที่ไม่ระบุชื่อ'; s.className = 'muted';
        s.textContent = 'เชื่อมเมื่อ ' + new Date(g.created_at).toLocaleString('th-TH') + (g.last_used_at ? ' · ใช้ล่าสุด ' + new Date(g.last_used_at).toLocaleString('th-TH') : '');
        t.appendChild(b); t.appendChild(s);
        var x = document.createElement('button'); x.type = 'button'; x.textContent = 'ยกเลิก';
        x.onclick = function () { x.disabled = true; call('POST', '/v1/mcp/grants/revoke', { id: g.id }).then(list, function () { x.disabled = false; }); };
        row.appendChild(t); row.appendChild(x); box.appendChild(row);
      });
    }, function () {});
  }

  // ── consent ──
  var ask = q.get('client_id') && q.get('redirect_uri');
  function consent() {
    if (!ask) return;
    if (!session()) { $('cn-login').hidden = false; $('cn-ask').hidden = true; return; }
    $('cn-login').hidden = true;
    call('GET', '/v1/mcp/client?client_id=' + encodeURIComponent(q.get('client_id')) + '&redirect_uri=' + encodeURIComponent(q.get('redirect_uri'))).then(function (c) {
      $('cn-name').textContent = c.name || 'แอปที่ไม่ระบุชื่อ'; $('cn-host').textContent = c.redirect_host; $('cn-ask').hidden = false;
    }, function (e) { $('cn-badtext').textContent = say(e); $('cn-bad').hidden = false; });
  }
  function answer(deny) {
    $('cn-allow').disabled = $('cn-deny').disabled = true; $('cn-err').hidden = true;
    call('POST', '/v1/mcp/authorize', { client_id: q.get('client_id'), redirect_uri: q.get('redirect_uri'), code_challenge: q.get('code_challenge'),
      code_challenge_method: q.get('code_challenge_method'), state: q.get('state') || '', scope: q.get('scope') || 'read', resource: q.get('resource') || '', deny: deny })
      .then(function (j) { location.replace(j.redirect); }, function (e) {
        if (e.status === 401) { $('cn-ask').hidden = true; $('cn-login').hidden = false; return; }
        $('cn-err').textContent = say(e); $('cn-err').hidden = false; $('cn-allow').disabled = $('cn-deny').disabled = false;
      });
  }
  $('cn-allow').onclick = function () { answer(false); };
  $('cn-deny').onclick = function () { answer(true); };
  $('cn-retry').onclick = function () { consent(); list(); };
  window.addEventListener('storage', function (ev) { if (ev.key === 'dt_session') { consent(); list(); } });
  consent(); list();
})();
