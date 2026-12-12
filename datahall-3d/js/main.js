import { createSim, RUNBOOKS, FEED_KW, TICK_MS } from './sim.js';
import { createScene } from './scene.js';
import { createShift, TICKETS } from './tech.js';
import { createIot, DEFAULTS } from './iot.js';
import { PROCEDURES, startPractice, pick } from './practice.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hms = d => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const narrow = () => window.innerWidth <= 900;

// ---------- capability + mode ----------
const qs = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = qs.has('lite') ? qs.get('lite') !== '0' : (reduced || (narrow() && (navigator.hardwareConcurrency || 4) <= 4));
const hasGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
if (!hasGL) {
  document.body.innerHTML = '<div class="intro"><div class="icard glass"><span class="logo big">DC<i>//</i>OPS</span><p>Your browser has WebGL turned off, so the 3D hall can\'t run here.</p><p><a class="btn primary" href="../dashboard/">Open the 2D live dashboard</a></p></div></div>';
  throw new Error('no webgl');
}

// ---------- core ----------
const sim = createSim();
let selected = 'R02', selKind = 'rack';
const scene = createScene($('#stage'), sim, {
  lite,
  onSelect: id => selectRack(id, true),
  onCrac: id => { selKind = 'crac'; selected = id; openPanel('detail'); renderDetail(); },
  onUps: () => { selKind = 'ups'; selected = 'UPS'; openPanel('detail'); renderDetail(); },
});
function selectRack(id, open) { selKind = 'rack'; selected = id; scene.select(id); if (open) openPanel('detail'); renderDetail(); }

// ---------- toast / modal / panels ----------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function modal(html) { $('#mBody').innerHTML = html; $('#modal').hidden = false; }
$('#mClose').onclick = () => ($('#modal').hidden = true);
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#modal').hidden = true; });
function openPanel(id) { if (narrow()) { document.querySelectorAll('.panel').forEach(p => p.classList.toggle('open', p.id === id)); closeSheet(); } }
document.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => $('#' + b.dataset.close).classList.remove('open')));
$('#kAl').onclick = () => { if (narrow()) { const p = $('#alarms'); const was = p.classList.contains('open'); document.querySelectorAll('.panel').forEach(x => x.classList.remove('open')); if (!was) { p.classList.add('open'); closeSheet(); } } };

function runbook(type, extra = '') {
  const rb = RUNBOOKS[type]; if (!rb) return;
  modal('<h2 style="margin-top:0">' + esc(rb.t) + '</h2><p class="note">' + esc(rb.why) + '</p>' + extra + '<h3>Technician runbook</h3><ol>' + rb.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol><h3>Escalation</h3><p>' + esc(rb.esc) + '</p>');
}

// ---------- header ----------
function renderTop() {
  $('#clock').textContent = hms(new Date());
  $('#kIt').textContent = sim.S.it.toFixed(1) + ' kW';
  $('#kPue').textContent = sim.S.pue.toFixed(2);
  const live = sim.cracs.filter(c => !c.failed);
  const sup = live.length ? live.reduce((a, c) => a + c.supply, 0) / live.length : NaN;
  $('#kSup').textContent = isNaN(sup) ? 'none' : sup.toFixed(1) + ' °C';
  const u = sim.ups;
  $('#kUps').textContent = u.mode === 'online' ? 'Utility' : u.mode === 'battery' ? 'Battery ' + u.batt.toFixed(0) + '%' : 'Generator';
  $('#kUpsBox').className = 'kpi' + (u.mode === 'battery' ? ' crit' : u.mode === 'generator' ? ' warn' : '');
  const al = [...sim.alerts.values()], crit = al.some(a => a.sev === 'crit' && !a.acked);
  $('#kAlN').textContent = al.length;
  $('#kAl').className = 'kpi alarmchip' + (crit ? ' crit' : al.length ? ' on' : '');
}

// ---------- alarms + log ----------
function renderAlarms() {
  const al = [...sim.alerts.values()].sort((a, b) => (a.sev === b.sev ? b.at - a.at : a.sev === 'crit' ? -1 : 1));
  $('#alList').innerHTML = al.length ? al.map(a => '<li class="' + a.sev + (a.acked ? ' acked' : '') + '" data-key="' + esc(a.key) + '"><b>' + esc(a.title) + '</b><span>' + esc(a.detail) + ' · ' + hms(a.at) + '</span><div class="row"><button class="btn sm" data-act="rb">Runbook</button>' + (a.acked ? '' : '<button class="btn sm" data-act="ack">Acknowledge</button>') + (a.rack ? '<button class="btn sm" data-act="go">Show</button>' : '') + '</div></li>').join('') : '<li class="empty">All clear. No active alarms.</li>';
  $('#log').innerHTML = sim.log.slice(0, 40).map(l => '<li><time>' + hms(l.t) + '</time><span class="' + l.sev + '">' + esc(l.text) + '</span></li>').join('');
}
$('#alList').addEventListener('click', e => {
  const li = e.target.closest('li[data-key]'); if (!li) return;
  const a = sim.alerts.get(li.dataset.key); if (!a) return;
  const act = e.target.dataset.act;
  if (act === 'ack') { a.acked = true; sim.addLog('info', 'Acknowledged: ' + a.title); renderAlarms(); renderTop(); }
  else if (act === 'go' && a.rack) { selectRack(a.rack, true); scene.focusFront(a.rack); }
  else runbook(a.type, '<p><b>' + esc(a.title) + '</b><br><span class="note">' + esc(a.detail) + '</span></p>');
});

// ---------- detail panel ----------
const cls = (v, w, c) => (v > c ? 'crit' : v > w ? 'warn' : '');
function spark(cv, data, lo, hi, warn) {
  const dpr = devicePixelRatio || 1, w = cv.clientWidth || 260, h = cv.clientHeight || 64;
  cv.width = w * dpr; cv.height = h * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
  const y = v => h - 4 - (v - lo) / (hi - lo) * (h - 8);
  x.strokeStyle = 'rgba(255,176,0,.5)'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(0, y(warn)); x.lineTo(w, y(warn)); x.stroke(); x.setLineDash([]);
  if (data.length < 2) return;
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,240,255,.35)'); g.addColorStop(1, 'rgba(0,240,255,0)');
  x.beginPath(); data.forEach((v, i) => { const px = i / (data.length - 1) * w; i ? x.lineTo(px, y(v)) : x.moveTo(px, y(v)); });
  x.strokeStyle = '#00F0FF'; x.lineWidth = 1.6; x.stroke(); x.lineTo(w, h); x.lineTo(0, h); x.fillStyle = g; x.fill();
}
function renderDetail() {
  const b = $('#dBody');
  if (selKind === 'crac') {
    const c = sim.cracs.find(x => x.id === selected);
    $('#dTitle').textContent = c.id;
    b.innerHTML = '<p class="note">Computer room air conditioner. Pulls hot air from the ceiling, cools it and pushes it under the raised floor to the cold aisle.</p><div class="metrics"><div class="m ' + (c.failed ? 'crit' : '') + '"><small>Status</small><b>' + (c.failed ? 'FAILED' : 'Running') + '</b></div><div class="m"><small>Fan</small><b>' + c.fan.toFixed(0) + '%</b></div><div class="m"><small>Supply air</small><b>' + c.supply.toFixed(1) + '°</b></div><div class="m"><small>Return air</small><b>' + c.ret.toFixed(1) + '°</b></div></div>' + (c.failed ? '<div class="rowb"><button class="btn" data-rb="crac">Runbook</button><button class="btn" id="fixCrac">Reset unit (after repair)</button></div>' : '<div class="rowb"><button class="btn danger" id="failCrac">Fail this unit (drill)</button></div>');
    $('#fixCrac')?.addEventListener('click', () => { c.failed = false; sim.addLog('ok', c.id + ' repaired and back in service.'); renderDetail(); });
    $('#failCrac')?.addEventListener('click', () => { c.failed = true; sim.addLog('crit', 'Drill: ' + c.id + ' compressor trip.'); renderDetail(); });
    return;
  }
  if (selKind === 'ups') {
    const u = sim.ups; $('#dTitle').textContent = 'UPS + generator';
    b.innerHTML = '<p class="note">Double-conversion UPS carries the IT load. On a utility failure the batteries hold the load until the generator starts and the ATS transfers.</p><div class="metrics"><div class="m ' + (u.mode === 'battery' ? 'crit' : u.mode === 'generator' ? 'warn' : '') + '"><small>Mode</small><b>' + ({ online: 'Utility', battery: 'Battery', generator: 'Generator' }[u.mode]) + '</b></div><div class="m"><small>Battery</small><b>' + u.batt.toFixed(0) + '%</b></div><div class="m"><small>UPS load</small><b>' + u.load.toFixed(0) + '%</b></div><div class="m"><small>Runtime</small><b>' + u.runtime.toFixed(0) + ' min</b></div></div><div class="rowb">' + (u.mode === 'online' ? '<button class="btn danger" id="cut">Cut utility power (drill)</button>' : '<button class="btn" data-rb="' + (u.mode === 'battery' ? 'ups' : 'gen') + '">Runbook</button>') + '</div>';
    $('#cut')?.addEventListener('click', () => { sim.drills.utility(); renderDetail(); });
    return;
  }
  const r = sim.racks.find(x => x.id === selected); if (!r) return;
  $('#dTitle').textContent = 'Rack ' + r.id + ' · row ' + r.row;
  const pctA = r.feedA / FEED_KW * 100, pctB = r.feedB / FEED_KW * 100, tot = r.kw / FEED_KW * 100;
  const bar = (p, c) => '<div class="bar"><i style="width:' + Math.min(100, p).toFixed(0) + '%;background:' + c + '"></i></div>';
  const ra = [...sim.alerts.values()].filter(a => a.rack === r.id);
  const pos = ['cold-top', 'cold-mid', 'cold-bot', 'hot'];
  b.innerHTML =
    '<div class="note" style="margin-bottom:8px">' + (r.live ? '<span class="pill live">LIVE IoT</span> ' + esc([...new Set(Object.values(r.sensors).map(s => s.device))].join(', ')) : r.stale ? '<span class="pill">STALE</span> sensor silent, simulated values' : '<span class="pill">SIM</span> simulated sensors') + '</div>' +
    '<div class="metrics"><div class="m ' + cls(r.inlet, 27, 32) + '"><small>Inlet</small><b>' + r.inlet.toFixed(1) + '°</b></div><div class="m"><small>Outlet</small><b>' + r.outlet.toFixed(1) + '°</b></div><div class="m ' + (r.rh < 20 || r.rh > 60 ? 'warn' : '') + '"><small>Humidity</small><b>' + r.rh.toFixed(0) + '%</b></div><div class="m"><small>Dew point</small><b>' + r.dp.toFixed(1) + '°</b></div></div>' +
    '<h3>Inlet, last 2 minutes</h3><canvas class="spark" id="sp"></canvas>' +
    '<h3>Power ' + r.kw.toFixed(2) + ' kW · ' + tot.toFixed(0) + '% of one feed</h3><div class="feeds"><div>Feed A ' + (r.feedAOff ? 'OFF' : r.feedA.toFixed(2) + ' kW') + bar(pctA, '#ff2f4f') + '</div><div>Feed B ' + r.feedB.toFixed(2) + ' kW' + bar(pctB, '#2f7bff') + '</div></div>' +
    '<h3>Sensors</h3><table class="sensors">' + pos.map(p => { const s = r.sensors[p], f = s && Date.now() - s.at < 30000; return '<tr><td>' + p + '</td><td>' + (f ? '<span class="pill live">LIVE</span> ' + s.temp.toFixed(1) + '°' : '<span class="pill">SIM</span> ' + (p === 'hot' ? r.outlet : r.inlet - (p === 'cold-bot' ? .7 : p === 'cold-top' ? -.6 : 0)).toFixed(1) + '°') + '</td></tr>'; }).join('') + '</table>' +
    (ra.length ? '<h3>Alarms</h3>' + ra.map(a => '<div class="fb ' + (a.sev === 'crit' ? 'no' : '') + '" style="' + (a.sev === 'warn' ? 'background:rgba(255,176,0,.1);color:#ffd27a' : '') + '">' + esc(a.title) + ' <button class="btn sm" data-rb="' + a.type + '">Runbook</button></div>').join('') : '') +
    '<div class="rowb"><button class="btn sm" id="vF">Front view</button><button class="btn sm" id="vB">Back view</button></div>';
  spark($('#sp'), r.hist, 16, 36, 27);
  $('#vF').onclick = () => scene.focusFront(r.id);
  $('#vB').onclick = () => scene.focusBack(r.id);
}
$('#dBody').addEventListener('click', e => { const t = e.target.dataset.rb; if (t) runbook(t); });

// ---------- sheets (dock tabs) ----------
let tab = null;
function closeSheet() { $('#sheet').hidden = true; tab = null; document.querySelectorAll('.dock button').forEach(b => b.classList.remove('on')); }
$('#sClose').onclick = closeSheet;
document.querySelectorAll('.dock button').forEach(b => (b.onclick = () => (tab === b.dataset.tab ? closeSheet() : openSheet(b.dataset.tab))));
function openSheet(name) {
  tab = name; document.querySelectorAll('.dock button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  if (narrow()) document.querySelectorAll('.panel').forEach(p => p.classList.remove('open'));
  $('#sheet').hidden = false; SHEETS[name]();
}
const SHEETS = {
  drills() {
    $('#sTitle').textContent = 'Fault drills';
    const D = [['crac', 'Cooling failure', 'A CRAC compressor trips. Watch nearby racks heat up.'], ['utility', 'Utility power cut', 'UPS on battery, generator starts, ATS transfers.'], ['hotspot', 'Hot spot', 'Blanking panels removed, hot air recirculates.'], ['pdu', 'PDU overload', 'New servers push a rack past 80% of one feed.'], ['dry', 'Dry air', 'Humidifier fault, humidity falls, ESD risk.'], ['reset', 'Reset all', 'Clear drills and return the plant to normal.']];
    $('#sBody').innerHTML = '<div class="grid2">' + D.map(([k, t, d]) => '<button class="btn drill' + (k === 'reset' ? '' : ' danger') + '" data-d="' + k + '"><b>' + t + '</b><span>' + d + '</span></button>').join('') + '</div><p class="note">Each alarm opens a technician runbook. Alarm thresholds follow ASHRAE TC 9.9 class A1.</p>';
    $('#sBody').onclick = e => {
      const k = e.target.closest('[data-d]')?.dataset.d; if (!k) return;
      const rid = sim.drills[k](); toast(k === 'reset' ? 'Plant back to normal' : 'Drill started');
      if (k === 'crac' || k === 'dry' || k === 'reset') scene.views.overview(); else if (k === 'utility') scene.views.power(); else if (rid) { selectRack(rid, false); scene.focusFront(rid); }
      if (narrow()) closeSheet();
    };
  },
  tech() { $('#sTitle').textContent = 'Technician shift'; renderTech(); },
  iot() {
    $('#sTitle').textContent = 'IoT live: MQTT over WebSocket';
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('dc3d-mqtt') || '{}'); } catch {}
    $('#sBody').innerHTML =
      '<p class="note">ESP32 or Raspberry Pi probes on each rack publish JSON to an MQTT broker. This page subscribes over a secure WebSocket; a live reading replaces the simulated value and the probe turns pink in 3D.</p>' +
      '<label for="mUrl">Broker</label><input id="mUrl" value="' + esc(saved.url || DEFAULTS.url) + '" autocomplete="off">' +
      '<label for="mPre">Topic prefix</label><input id="mPre" value="' + esc(saved.prefix || DEFAULTS.prefix) + '" autocomplete="off">' +
      '<div class="rowb"><button class="btn primary" id="mGo">' + (iot.connected ? 'Reconnect' : 'Connect') + '</button><button class="btn" id="mStop"' + (iot.connected ? '' : ' disabled') + '>Disconnect</button></div>' +
      '<p class="note" id="mStat">' + esc(iotStatus) + '</p>' +
      '<h3>Virtual ESP32</h3><p class="note">No hardware? Run a virtual sensor. It publishes the same payload as the real firmware to the broker every 2 s (or straight into the page if no broker).</p>' +
      '<div class="rowb"><select id="vRack" style="flex:1">' + sim.racks.map(r => '<option' + (r.id === (iot.virtual || 'R05') ? ' selected' : '') + '>' + r.id + '</option>').join('') + '</select><button class="btn" id="vGo">' + (iot.virtual ? 'Move sensor' : 'Start sensor') + '</button><button class="btn" id="vWarm"' + (iot.virtual ? '' : ' disabled') + '>🔥 Warm it</button><button class="btn" id="vStop"' + (iot.virtual ? '' : ' disabled') + '>Stop</button></div>' +
      '<div class="feedlog" id="feed">Waiting for messages…</div>' +
      '<p class="note">Topic <code>&lt;prefix&gt;/&lt;R01-R08&gt;/&lt;cold-top|cold-mid|cold-bot|hot&gt;/env</code>. Firmware and wiring: <a href="https://github.com/tansinhabib26/datacentre-monitoring-demo/tree/main/iot-sensor">iot-sensor</a>. Public test broker: don\'t send anything private.</p>';
    $('#mGo').onclick = async () => { $('#mGo').disabled = true; await iot.connect($('#mUrl').value.trim(), $('#mPre').value.trim()); if (tab === 'iot') SHEETS.iot(); };
    $('#mStop').onclick = () => { iot.disconnect(); SHEETS.iot(); };
    $('#vGo').onclick = () => { const id = $('#vRack').value; iot.startVirtual(id); selectRack(id, false); scene.focusFront(id); SHEETS.iot(); };
    $('#vWarm').onclick = () => { iot.warm(); toast('Warming the sensor: watch the inlet climb'); };
    $('#vStop').onclick = () => { iot.stopVirtual(); SHEETS.iot(); };
    renderFeed(lastFeed);
  },
  practice() { $('#sTitle').textContent = 'Practice the steps'; renderPractice(); },
  views() {
    $('#sTitle').textContent = 'Camera and display';
    $('#sBody').innerHTML = '<div class="grid2">' + [['overview', 'Overview'], ['cold', 'Cold aisle (inside containment)'], ['hot', 'Hot aisle'], ['top', 'Top-down floor plan'], ['power', 'UPS and power']].map(([k, t]) => '<button class="btn" data-v="' + k + '">' + t + '</button>').join('') + '<button class="btn" data-v="tour">Auto orbit</button></div>' +
      '<h3>Display</h3><div class="rowb"><a class="btn" href="?lite=' + (lite ? '0' : '1') + '">' + (lite ? 'Switch to full quality' : 'Switch to lite mode (phones)') + '</a><a class="btn" href="../dashboard/">2D dashboard</a></div><p class="note">Lite mode uses fewer airflow particles and no shadows. It turns on by itself for reduced motion and small, low-power devices.</p>';
    $('#sBody').onclick = e => { const v = e.target.dataset.v; if (!v) return; if (v === 'tour') { scene.setTour(true); } else { scene.setTour(false); scene.views[v](); } if (narrow()) closeSheet(); };
  },
  about() {
    $('#sTitle').textContent = 'About this project';
    $('#sBody').innerHTML = '<p>A portfolio demo by <b>Tansin Habib</b> for data centre operations technician roles. It shows how a technician monitors a data hall, triages alarms and works tickets safely.</p><ul class="note"><li>3D scene: Three.js, no build step, runs on GitHub Pages.</li><li>Physics-lite simulation: CRAC supply air, rack heat load, recirculation, UPS battery and generator transfer, humidity and dew point, PUE.</li><li>Alarms: ASHRAE TC 9.9 class A1 thresholds and 80% feed rule, each with a runbook.</li><li>IoT: ESP32 / Raspberry Pi firmware publishing JSON over MQTT, subscribed here over WebSockets.</li><li>Technician shift: hot spot, smart hands, rack and stack, structured cabling with port close-ups, cross-connect and a MOP-based PDU change, scored on safety and accuracy.</li><li>Practice mode: order the steps of six procedures, with hints.</li></ul><div class="rowb"><button class="btn primary" id="aDemo">▶ Play the auto demo</button><a class="btn" href="https://github.com/tansinhabib26/datacentre-monitoring-demo">Source on GitHub</a><a class="btn" href="https://tansinhabib26.github.io/tansin-portfolio/">Portfolio</a></div>';
    $('#aDemo').onclick = () => { closeSheet(); autoDemo(); };
  },
};

// ---------- technician UI ----------
let techView = { mode: 'list' };
function renderTech() {
  if (tab !== 'tech') return;
  const b = $('#sBody');
  if (techView.mode === 'step') {
    const { cur, st, moving, fb } = techView;
    const q = typeof st.q === 'function' ? st.q(sim) : st.q;
    b.innerHTML = '<div class="note">' + esc(cur.tk.id) + ' · ' + esc(cur.tk.title) + ' · step ' + (cur.i + 1) + ' of ' + cur.tk.steps.length + '</div>' +
      (moving ? '<p class="step"><q>Technician moving into position…</q></p>' :
        '<div class="step"><q>' + esc(q) + '</q>' + (techView.order ||= st.opts.map((_, k) => k).sort(() => Math.random() - .5)).map(k => { const o = st.opts[k]; return '<button class="btn choice" data-k="' + k + '"' + (fb ? ' disabled' : '') + '>' + esc(typeof o.t === 'function' ? o.t(sim) : o.t) + '</button>'; }).join('') + '</div>') +
      (fb ? '<div class="fb ' + (fb.ok ? 'ok' : 'no') + '">' + (fb.ok ? '✓ Correct.' : '✗ ' + esc(fb.why) + ' The technician does it the right way.') + '</div>' : '');
    b.onclick = e => { const k = e.target.dataset.k; if (k != null) shift.answer(+k); };
    return;
  }
  if (techView.mode === 'closed') {
    const { done, secs, miss, rep } = techView;
    b.innerHTML = '<div class="fb ok">' + esc(done.tk.id) + ' closed in ' + Math.round(secs) + ' s' + (miss ? ' · SLA missed' : ' · within SLA') + '</div>' + scoreHtml(rep) + '<div class="rowb"><button class="btn primary" id="tBack">Back to the queue</button></div>';
    $('#tBack').onclick = () => { techView = { mode: 'list' }; renderTech(); };
    return;
  }
  b.innerHTML = '<p class="note">Pick a ticket. The technician walks to the equipment in 3D; you make each decision, then watch it done properly.</p><div class="tickets">' +
    TICKETS.map(t => '<div class="ticket' + (shift.isDone(t.id) ? ' done' : '') + '"><span class="pri ' + t.pri.toLowerCase() + '">' + t.pri + '</span><div><b>' + esc(t.id) + ' · ' + esc(t.title) + '</b><span>' + esc(t.kind) + ' · SLA ' + Math.round(t.sla / 60) + ' min · ' + esc(t.brief) + '</span></div><button class="btn sm" data-t="' + t.id + '"' + (shift.isDone(t.id) || shift.active ? ' disabled' : '') + '>' + (shift.isDone(t.id) ? 'Done' : 'Start') + '</button></div>').join('') + '</div>' + scoreHtml(shift.report());
  b.onclick = e => { const id = e.target.dataset.t; if (id) shift.start(id); };
}
const scoreHtml = r => '<div class="score"><div><b>' + r.safety + '%</b><small>Safety</small></div><div><b>' + r.accuracy + '%</b><small>Accuracy</small></div><div><b>' + r.done + '/' + r.total + '</b><small>Tickets</small></div><div><b>' + r.slaMiss + '</b><small>SLA misses</small></div></div>';
const shift = createShift(sim, scene.anim, {
  ticket: cur => { if (tab !== 'tech' && !demoOn) openSheet('tech'); toast(cur.tk.id + ' started'); const m = cur.tk.title.match(/R0\d/); if (m) selectRack(m[0], false); },
  step: (cur, st, moving) => { techView = { mode: 'step', cur, st, moving, fb: null }; renderTech(); },
  feedback: (ok, why) => { techView.fb = { ok, why }; renderTech(); },
  closed: (done, secs, miss, rep) => { techView = { mode: 'closed', done, secs, miss, rep }; renderTech(); },
  shiftEnd: rep => { if (!demoOn) modal('<h2 style="margin-top:0">End of shift report</h2>' + scoreHtml(rep) + '<p class="note">All tickets closed. In a real handover you would brief the next shift on open alarms and any follow-up work.</p>'); },
});

// ---------- practice UI ----------
let pr = null;
function renderPractice() {
  if (tab !== 'practice') return;
  const b = $('#sBody');
  if (!pr) {
    b.innerHTML = '<p class="note">Pick a procedure. Tap the steps in the order a technician does them. Wrong order shows a hint. Then watch it done in 3D.</p><div class="tickets">' +
      PROCEDURES.map(p => '<div class="ticket"><span class="pri">' + p.steps.length + '</span><div><b>' + esc(p.title) + '</b><span>' + (p.ticket ? 'Linked 3D ticket ' + p.ticket : '') + '</span></div><button class="btn sm" data-p="' + p.id + '">Practice</button></div>').join('') + '</div>' +
      '<p class="note">Hands-on guide for practising with real kit: <a href="https://github.com/tansinhabib26/datacentre-monitoring-demo/blob/main/docs/rack-and-cabling-practice.md">rack and cabling practice plan</a>.</p>';
    b.onclick = e => { const id = e.target.dataset.p; if (id) { pr = startPractice(id); renderPractice(); } };
    return;
  }
  const finished = !pr.pool.length;
  const secs = Math.round((performance.now() - pr.t0) / 1000);
  const tk = pr.p.ticket && TICKETS.find(t => t.id === pr.p.ticket);
  const canWatch = tk && !shift.isDone(tk.id) && !shift.active && !(tk.needs && !shift.isDone(tk.needs));
  b.innerHTML = '<div class="note">' + esc(pr.p.title) + ' · ' + pr.done.length + '/' + pr.p.steps.length + ' · mistakes ' + pr.mistakes + '</div>' +
    '<ol class="porder">' + pr.done.map(s => '<li>✓ ' + esc(s.t) + '</li>').join('') + '</ol>' +
    (finished ? '<div class="fb ok">Done in ' + secs + ' s with ' + pr.mistakes + ' mistake' + (pr.mistakes === 1 ? '' : 's') + '. ' + (pr.mistakes ? 'Try again for a clean run.' : 'Perfect order.') + '</div>'
      : (pr.last && !pr.last.ok ? '<div class="fb no">Not yet. Hint for the next step: ' + esc(pr.last.hint) + '</div>' : '') + '<h3>Tap the next step</h3>' + pr.pool.map(s => '<button class="btn choice" data-i="' + s.i + '">' + esc(s.t) + '</button>').join('')) +
    '<div class="rowb">' + (finished ? '<button class="btn primary" id="pAgain">Practise again</button>' : '') + (canWatch ? '<button class="btn" id="pWatch">Watch it in 3D</button>' : '') + '<button class="btn" id="pBack">All procedures</button></div>';
  b.onclick = e => {
    const i = e.target.dataset.i; if (i != null) { const r = pick(pr, +i); if (r === 'wrong') toast('Not that one yet'); renderPractice(); return; }
    if (e.target.id === 'pAgain') { pr = startPractice(pr.p.id); renderPractice(); }
    else if (e.target.id === 'pBack') { pr = null; renderPractice(); }
    else if (e.target.id === 'pWatch') { const id = tk.id; pr = null; openSheet('tech'); shift.start(id); }
  };
}

// ---------- IoT UI ----------
let iotStatus = 'Not connected. Using the simulator.', lastFeed = [];
function renderFeed(feed) {
  lastFeed = feed; const el = $('#feed'); if (!el) return;
  el.innerHTML = feed.length ? feed.map(f => '<div class="' + f.dir + '">' + (f.dir === 'in' ? '◀ ' : '▶ ') + hms(f.at) + ' ' + esc(f.topic) + '\n' + esc(f.payload) + '</div>').join('') : 'Waiting for messages…';
}
const iot = createIot(sim, {
  status: s => { iotStatus = s; const el = $('#mStat'); if (el) el.textContent = s; },
  stats: ({ connected, rx, tx }) => { $('#src').classList.toggle('live', connected || !!iot?.virtual); $('#srcTxt').textContent = connected ? 'Live MQTT · ' + rx + ' in · ' + tx + ' out' : iot?.virtual ? 'Virtual ESP32 · ' + rx + ' readings' : 'Simulated sensors'; },
  feed: renderFeed,
  virtual: () => {},
});

// ---------- tick loop ----------
let n = 0;
sim.onTick(() => {
  renderTop(); scene.refreshLabels();
  if (n++ % 2 === 0) renderAlarms();
  renderDetail();
});
sim.tick();
setInterval(sim.tick, TICK_MS);
selectRack('R02', false);

// ---------- auto demo ----------
let demoOn = false, demoStop = false;
function caption(kicker, text, end) {
  const c = $('#caption');
  if (!text) { c.classList.remove('on'); return; }
  c.innerHTML = '<small>' + esc(kicker) + '</small>' + esc(text) + '<div class="rowb">' + (end ? '<button class="btn primary sm" id="cEnd">Explore it myself</button><button class="btn sm" id="cAgain">Replay</button>' : '<button class="btn sm" id="cStop">Stop demo</button>') + '</div>';
  c.classList.add('on');
  $('#cStop')?.addEventListener('click', () => { demoStop = true; });
  $('#cEnd')?.addEventListener('click', () => caption());
  $('#cAgain')?.addEventListener('click', () => { caption(); autoDemo(); });
}
async function wait(ms) { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (demoStop) throw new Error('stop'); await sleep(100); } }
async function idle() { while (shift.busy) { if (demoStop) throw new Error('stop'); await sleep(100); } }
async function playTicket(id, label) {
  if (shift.isDone(id)) return;
  const tk = TICKETS.find(t => t.id === id);
  caption(label, tk.id + ': ' + tk.brief); await wait(3200);
  shift.start(id);
  for (let i = 0; i < tk.steps.length; i++) {
    await sleep(50); await idle();
    const st = tk.steps[i], k = st.opts.findIndex(o => o.ok), o = st.opts[k];
    const q = typeof st.q === 'function' ? st.q(sim) : st.q, a = typeof o.t === 'function' ? o.t(sim) : o.t;
    caption(tk.id + ' · step ' + (i + 1), q); await wait(2600);
    caption(tk.id + ' · decision', '✓ ' + a); await wait(900);
    shift.answer(k); await sleep(50); await idle(); await wait(1500);
  }
}
async function autoDemo() {
  if (demoOn) return; demoOn = true; demoStop = false;
  closeSheet(); document.querySelectorAll('.panel').forEach(p => p.classList.remove('open'));
  try {
    sim.drills.reset();
    scene.setTour(true);
    caption('Data hall A', 'A live data hall: 8 racks in two rows, cold-aisle containment, two CRAC cooling units and a UPS with generator backup. Every value updates in real time.'); await wait(6500);
    scene.setTour(false); scene.views.cold();
    caption('Airflow', 'Cold air (cyan) rises through perforated floor tiles inside the contained cold aisle and is pulled through the servers.'); await wait(6000);
    scene.views.hot();
    caption('Airflow', 'Hot exhaust leaves the back of each rack, rises to the ceiling and returns to the CRAC units to be cooled again.'); await wait(6000);
    selectRack('R02', false); scene.focusFront('R02');
    caption('Alarm', 'R02 is running hot. The orange stream is hot air leaking back through a missing blanking panel. Monitoring raises an incident.'); await wait(6500);
    await playTicket('INC-4102', 'Incident');
    scene.views.overview(); sim.drills.crac();
    caption('Drill: cooling failure', 'CRAC-1 trips. The other unit ramps its fan to 100% and racks near the failed unit warm up first. The runbook tells the technician what to check.'); await wait(9000);
    sim.cracs.forEach(c => (c.failed = false)); sim.addLog('ok', 'CRAC-1 reset by the mechanical contractor.');
    await playTicket('REQ-2231', 'Remote hands');
    scene.views.power(); sim.drills.utility();
    caption('Drill: power cut', 'Utility power is lost. The UPS carries the load on battery while the generator starts, then the ATS transfers the hall to generator.'); await wait(11000);
    scene.views.overview();
    caption('IoT live', 'A real ESP32 or Raspberry Pi publishes JSON over MQTT. Here a virtual ESP32 on R05 sends the same messages; the probes turn pink and the rack goes LIVE.');
    if (!iot.connected) await Promise.race([iot.connect(DEFAULTS.url, DEFAULTS.prefix), sleep(6000)]);
    iot.startVirtual('R05'); selectRack('R05', false); scene.focusFront('R05'); await wait(7000);
    iot.warm(); iot.warm();
    caption('IoT live', 'Warming the sensor by hand: the live reading climbs, the rack turns amber and an inlet alarm fires within seconds.'); await wait(9000);
    iot.stopVirtual();
    await playTicket('REQ-2240', 'Rack and stack');
    await playTicket('CHG-5531', 'Cabling close-up');
    await playTicket('CHG-5517', 'Change');
    await playTicket('CHG-5520', 'Change (MOP)');
    sim.drills.reset(); scene.views.overview();
    const r = shift.report();
    caption('End of shift', 'Shift complete: ' + r.done + '/' + r.total + ' tickets, safety ' + r.safety + '%, accuracy ' + r.accuracy + '%. Now try it yourself: tap a rack, start a drill or work a ticket.', true);
  } catch (e) {
    if (e.message !== 'stop') console.error(e);
    caption(); scene.setTour(false);
  } finally { demoOn = false; }
}

// ---------- intro ----------
const leaveIntro = () => { $('#intro').classList.add('gone'); setTimeout(() => $('#intro').remove(), 600); };
$('#go').onclick = () => { leaveIntro(); scene.views.overview(); };
$('#demo').onclick = () => { leaveIntro(); autoDemo(); };
if (qs.has('demo')) { leaveIntro(); autoDemo(); }
window.__dc = { sim, scene, shift, iot, autoDemo };
