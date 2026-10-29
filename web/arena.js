/* AaiixZ : DinoTrak — P13 Arena (docs/AR-PVP-PLAN.md ข้อ 2 · DT-160…165) · ปิดด้วย config จนกว่าแก้ privacy + ยินยอมใหม่ + Kelvin ลอง 2 เครื่อง
   ท้าเพื่อน (ที่ไหนก็ได้) · คนแปลกหน้าที่ศูนย์เดียวกัน (ยืนใกล้ศูนย์) · เลือก 3 ตัวจากสวนสัตว์ · ผลัดกันเลือกท่าพร้อมกันใน 15 วิ เซิร์ฟเวอร์ตัดสิน
   ไม่เลือก = ท่าธรรมดา · หลุดกลับมาได้ใน 60 วิ · ชนะ = XP + เหรียญอารีน่า (ไม่ใช่อำพัน · อำพันซื้อพลังไม่ได้) · ไม่มีแชท
   window.DinoArena.init({ api(path, body?) → Promise, wsBase, nameOf(id), sprite(id), station() → id|null, friends() → Promise<[{name, code}]>, log() → Promise<[species ids]>, msg(text, err) }) */
window.DinoArena = (function () {
  'use strict';
  var o = null, st = { home: null, fight: null, ws: null, pick: [], poll: null, endShown: false, tries: 0 };
  var $ = function (id) { return document.getElementById(id); };
  var DIET = { meat: 'กัดฉีก', fish: 'งับริมน้ำ', omni: 'ตะปบ', plant: 'ฟาดหาง' }, SPECIAL = { meat: 'ขย้ำพิฆาต', fish: 'คลื่นกรงเล็บ', omni: 'ตะลุยไม่ยั้ง', plant: 'หางค้อนยักษ์' };
  var ELEM = { w: '💧 ริมน้ำ', o: '🌾 ทุ่งโล่ง', f: '🌳 ป่าทึบ', n: '⛰️ เป็นกลาง' };
  var ERR = { arena_closed: 'อารีน่ายังไม่เปิด', arena_closed_for_them: 'เพื่อนคนนี้ยังเข้าอารีน่าไม่ได้', not_friends: 'ต้องเป็นเพื่อนกันก่อน', already_fighting: 'มีการต่อสู้ค้างอยู่',
    friends_only: 'ผู้เล่นอายุต่ำกว่า 10 ปีสู้ได้กับเพื่อนเท่านั้น', too_far: 'ต้องยืนใกล้ศูนย์ติดตามปรากฏการณ์', stale_position: 'รอสัญญาณ GPS สักครู่', not_in_log: 'เลือกได้เฉพาะตัวที่อยู่ในสวนสัตว์',
    pick_three: 'เลือก 3 ตัวไม่ซ้ำกัน', no_invite: 'คำท้านี้หมดอายุแล้ว', no_such_code: 'ไม่พบเพื่อนคนนี้' };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function err(e) { o.msg(ERR[e && (e.code || e.message)] || 'ลองใหม่อีกครั้ง', true); }
  function show(sec) { ['dt-arhome', 'dt-arpick', 'dt-arfight'].forEach(function (id) { $(id).hidden = id !== sec; }); }
  function open() { var d = $('dt-arena'); if (!d.open) d.showModal(); home(); }
  function close() { stopPoll(); if (st.ws) { try { st.ws.close(); } catch (e) {} st.ws = null; } }
  function stopPoll() { clearInterval(st.poll); st.poll = null; }
  // ── หน้าแรก: เหรียญ · คำท้า · ท้าเพื่อน · หาคู่ที่ศูนย์ ──
  function home() {
    show('dt-arhome'); stopPoll();
    o.api('/v1/arena').then(function (h) {
      st.home = h; if (!h.open) { $('dt-arinfo').textContent = 'อารีน่ายังไม่เปิด'; return; }
      if (h.active) { st.fight = { id: h.active.id }; return connect(h.active.id); }
      $('dt-arinfo').textContent = `🪙 เหรียญอารีน่า ${h.coins} · รางวัลวันนี้เหลือ ${h.rewards_left} ไฟต์`;
      var inv = $('dt-arinv'); inv.textContent = '';
      (h.invites || []).forEach(function (x) {
        var li = el('li'), a = el('button', 'dt-chipbtn', '⚔️ รับคำท้า'), n = el('button', 'dt-link', 'ไม่รับ');
        li.appendChild(el('span', '', `${x.from_name} ท้าคุณ`)); li.appendChild(a); li.appendChild(n); inv.appendChild(li);
        a.onclick = function () { o.api('/v1/arena/accept', { id: x.id }).then(function (j) { st.fight = { id: j.id }; pick(); }).catch(err); };
        n.onclick = function () { o.api('/v1/arena/decline', { id: x.id }).then(home).catch(err); };
      });
      var fl = $('dt-arfriends'); fl.textContent = '';
      o.friends().then(function (list) {
        if (!list.length) { fl.appendChild(el('li', 'dt-dim', 'ยังไม่มีเพื่อน · เพิ่มเพื่อนด้วยรหัสในหน้าเพื่อน')); return; }
        list.forEach(function (f) { var li = el('li'), b = el('button', 'dt-chipbtn', '⚔️ ท้า'); li.appendChild(el('span', '', f.name)); li.appendChild(b); fl.appendChild(li);
          b.onclick = function () { o.api('/v1/arena/challenge', { code: f.code }).then(function (j) { st.fight = { id: j.id }; o.msg(`ส่งคำท้าแล้ว รอ ${f.name} รับคำท้า…`); waitAccept(j.id); }).catch(err); }; });
      });
      var sid = o.station(); $('dt-arqueue').disabled = !sid; $('dt-arqueuehint').textContent = sid ? 'คุณอยู่ที่ศูนย์ติดตามปรากฏการณ์ — หาคู่กับแทร็กเกอร์ที่อยู่ศูนย์เดียวกัน' : 'ไปยืนที่ศูนย์ติดตามปรากฏการณ์เพื่อหาคู่กับคนแปลกหน้า (เพื่อนท้ากันได้ทุกที่)';
      st.poll = setInterval(function () { if ($('dt-arena').open && !$('dt-arhome').hidden) o.api('/v1/arena').then(function (x) { if (x.active) { stopPoll(); st.fight = { id: x.active.id }; pick(); } else if ((x.invites || []).length !== (st.home.invites || []).length) home(); }).catch(function () {}); }, 3000);
    }).catch(err);
  }
  function waitAccept(id) { stopPoll(); st.poll = setInterval(function () { o.api('/v1/arena').then(function (x) { if (x.active && x.active.id === id) { stopPoll(); pick(); } }).catch(function () {}); }, 2500); }
  // ── เลือก 3 ตัวจากสวนสัตว์ ──
  function pick() {
    show('dt-arpick'); o.msg(''); st.pick = []; $('dt-arpicked').textContent = '0/3';
    var box = $('dt-arlog'); box.textContent = ''; $('dt-arpickgo').disabled = true;
    o.log().then(function (ids) {
      if (ids.length < 3) { box.appendChild(el('p', 'dt-dim', 'ต้องมีไดโนเสาร์ในสวนสัตว์อย่างน้อย 3 ชนิด')); return; }
      ids.forEach(function (id) {
        var b = el('button', 'dt-arcard'); b.type = 'button'; b.innerHTML = o.sprite(id); b.appendChild(el('span', '', o.nameOf(id)));
        b.onclick = function () { var i = st.pick.indexOf(id); if (i >= 0) st.pick.splice(i, 1); else if (st.pick.length < 3) st.pick.push(id); b.setAttribute('aria-pressed', String(st.pick.indexOf(id) >= 0)); $('dt-arpickgo').disabled = st.pick.length !== 3; $('dt-arpicked').textContent = st.pick.length + '/3'; };
        box.appendChild(b);
      });
    });
  }
  function sendTeam() { o.api('/v1/arena/team', { id: st.fight.id, species: st.pick }).then(function () { connect(st.fight.id); }).catch(err); }
  // ── สนาม (WebSocket) ──
  function connect(id) {
    show('dt-arfight'); o.msg(''); $('dt-arleave').hidden = false; $('dt-arnback').hidden = true; $('dt-arlogline').textContent = 'กำลังเชื่อมต่อ…';
    o.api('/v1/arena/ticket', { id: id }).then(function (j) {
      var w = new WebSocket(o.wsBase + '/v1/arena/ws?id=' + encodeURIComponent(id) + '&ticket=' + encodeURIComponent(j.ticket)); st.ws = w; st.endShown = false;
      w.onmessage = function (ev) { var m = JSON.parse(ev.data); st.tries = 0; render(m); };
      w.onclose = function () { if (st.ws !== w) return; st.ws = null; if (st.fight && st.fight.phase !== 'done' && $('dt-arena').open && st.tries++ < 5) { $('dt-arlogline').textContent = 'สัญญาณหลุด กำลังกลับเข้า… (มีเวลา 60 วิ)'; setTimeout(function () { connect(id); }, 1500); } };
    }).catch(err);
  }
  var timer = null;
  function render(m) {
    st.fight = m; var me = m.me, them = 1 - me;
    if (m.phase === 'pick') { $('dt-arlogline').textContent = m.picked[them] ? 'อีกฝ่ายเลือกทีมแล้ว' : 'รออีกฝ่ายเลือกทีม…'; return; }
    side('dt-arthem', m.sides[them], false); side('dt-arme', m.sides[me], true);
    if (m.events && m.events.length) story(m.events, me);
    clearInterval(timer);
    if (m.phase === 'fight') {
      var f = m.sides[me].team[m.sides[me].active];
      $('dt-armoves').hidden = m.waiting; $('dt-arwait').hidden = !m.waiting;
      $('dt-armv-diet').textContent = `🦷 ${DIET[f.diet] || 'จู่โจม'}`; $('dt-armv-special').textContent = `🌟 ${SPECIAL[f.diet] || 'ท่าพิเศษ'} (${f.charge}/3)`;
      $('dt-armv-special').disabled = f.charge < 3;
      var bench = $('dt-arbench'); bench.textContent = '';
      m.sides[me].team.forEach(function (x, i) { if (i === m.sides[me].active || x.hp <= 0) return; var b = el('button', 'dt-chipbtn', '🔄 ' + o.nameOf(x.species)); b.onclick = function () { act({ swap: i }); }; bench.appendChild(b); });
      // time left from the server's own clock (m.now) so a phone with a wrong clock still counts right
      st.at = Date.now(); var left = function () { $('dt-artimer').textContent = `เทิร์น ${m.turn} · เหลือ ${Math.max(0, Math.ceil((m.deadline - m.now - (Date.now() - st.at)) / 1000))} วินาที`; };
      left(); timer = setInterval(left, 500);
    }
    if (m.phase === 'done' && !st.endShown) {
      st.endShown = true; $('dt-armoves').hidden = true; $('dt-arwait').hidden = true; $('dt-artimer').textContent = ''; $('dt-arleave').hidden = true;
      var win = m.winner && m.winner === m.sides[me].player, r = m.reward || {}, parts = [!m.winner ? 'การต่อสู้ยกเลิก' : win ? '🏆 ชนะ!' : 'แพ้แล้ว'];
      var why = win ? { turns: '(ครบเทิร์น ตัดสินจากพลังที่เหลือ)', gone: '(อีกฝ่ายหลุดเกิน 60 วินาที)', left: '(อีกฝ่ายยอมแพ้)' }[m.why] : m.winner ? { turns: '(ครบเทิร์น ตัดสินจากพลังที่เหลือ)', gone: '(คุณหลุดเกิน 60 วินาที)' }[m.why] : null;
      if (why) parts.push(why);
      if (r.xp) parts.push(`+${r.xp} XP · +${r.coins_got} 🪙`); else if (r.capped) parts.push('รางวัลวันนี้ครบ 5 ไฟต์แล้ว');
      line(parts);
      if (win && window.FX) { FX.celebrate($('dt-arme'), '🏆'); FX.banner('🏆 ชนะ!', '', '#ffc94d', 1800); }
      $('dt-arnback').hidden = false; if (st.ws) { try { st.ws.close(); } catch (e) {} st.ws = null; }
    }
  }
  function side(id, s, mine) {
    var f = s.team[s.active], box = $(id); if (!f) return;
    box.querySelector('.pic').innerHTML = o.sprite(f.species);
    var spn = o.nameOf(f.species), elem = ELEM[f.elem] || ELEM.n; box.querySelector('.nm').textContent = mine ? `ของคุณ: ${spn} · ${elem}` : `คู่แข่ง ${s.name}: ${spn} · ${elem}`;
    box.querySelector('.hp i').style.width = Math.round(f.hp / f.max * 100) + '%'; box.querySelector('.hpn').textContent = f.hp + '/' + f.max;
    box.querySelector('.dots').textContent = s.team.map(function (x) { return x.hp > 0 ? '🟢' : '⚫'; }).join(' ');
  }
  // every event is its own whole sentence (and its own span) so the page translator never has to glue short words
  var SAY = {
    hit: ['คุณโจมตี', 'คู่แข่งโจมตี'], special: ['คุณใช้ท่าพิเศษ!', 'คู่แข่งใช้ท่าพิเศษ!'], guard: ['คุณตั้งรับ', 'คู่แข่งตั้งรับ'],
    low: ['พลังพิเศษของคุณยังไม่พอ ใช้ท่าธรรมดาแทน', 'พลังพิเศษของคู่แข่งยังไม่พอ ใช้ท่าธรรมดาแทน']
  };
  function line(parts) { var b = $('dt-arlogline'); b.textContent = ''; parts.forEach(function (p, i) { if (i) b.appendChild(document.createTextNode(' · ')); b.appendChild(el('span', '', p)); }); }
  function story(evs, me) {
    var parts = [];
    evs.forEach(function (e) {
      var w = e.side === me ? 0 : 1;
      if (e.kind === 'hit') {
        if (window.FX) { if (w) { FX.shake($('dt-arme')); FX.vib(40); } else FX.flash(e.move === 'special' ? 'rgba(255,201,77,.45)' : 'rgba(53,242,255,.25)', 250); }
        if (e.move === 'special') parts.push(SAY.special[w]);
        parts.push(`${SAY.hit[w]} ${e.dmg}`);
        if (e.elem > 1) parts.push('(ได้เปรียบถิ่น!)'); else if (e.elem < 1) parts.push('(เสียเปรียบถิ่น)');
      } else if (e.kind === 'guard') parts.push(SAY.guard[w]);
      else if (e.kind === 'swap' || e.kind === 'in') parts.push(w ? `คู่แข่งส่ง ${o.nameOf(e.species)} ลงสนาม` : `คุณส่ง ${o.nameOf(e.species)} ลงสนาม`);
      else if (e.kind === 'faint') parts.push(`${o.nameOf(e.species)} หมดแรงแล้ว`);
      else if (e.kind === 'charge_low') parts.push(SAY.low[w]);
    });
    line(parts);
  }
  function act(a) { var m = st.fight; if (!st.ws || !m || m.phase !== 'fight') return; st.ws.send(JSON.stringify({ type: 'act', turn: m.turn, move: a.move, swap: a.swap })); $('dt-armoves').hidden = true; $('dt-arwait').hidden = false; }
  function init(opts) {
    o = opts;
    $('dt-arenabtn').addEventListener('click', open);
    $('dt-arnclose').addEventListener('click', function () { $('dt-arena').close(); });
    $('dt-arena').addEventListener('close', close);
    $('dt-arqueue').addEventListener('click', function () { var sid = o.station(); if (!sid) return; o.api('/v1/arena/queue', { station: sid }).then(function (j) { if (j.id) { st.fight = { id: j.id }; pick(); } else { o.msg('กำลังหาคู่ที่ศูนย์นี้… (2 นาที)'); stopPoll(); st.poll = setInterval(function () { o.api('/v1/arena').then(function (x) { if (x.active) { stopPoll(); st.fight = { id: x.active.id }; pick(); } }).catch(function () {}); }, 2500); } }).catch(err); });
    $('dt-arpickgo').addEventListener('click', sendTeam);
    ['normal', 'diet', 'guard', 'special'].forEach(function (k) { $('dt-armv-' + k).addEventListener('click', function () { act({ move: k }); }); });
    $('dt-arleave').addEventListener('click', function () { if (!st.fight || !confirm('ยอมแพ้ไฟต์นี้?')) return; o.api('/v1/arena/leave', { id: st.fight.id }).catch(function () {}); });
    $('dt-arnback').addEventListener('click', function () { $('dt-arnback').hidden = true; home(); });
  }
  // the 🏟 button shows only when the server says the arena is open for this tracker
  function refresh() { if (!o) return; o.api('/v1/arena').then(function (h) { $('dt-arenabtn').hidden = !h.open; }).catch(function () { $('dt-arenabtn').hidden = true; }); }
  return { init: init, refresh: refresh, open: open };
})();
