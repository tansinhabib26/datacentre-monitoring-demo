// Data hall simulation: 8 racks, 2 CRAC units, UPS + generator, humidity,
// ASHRAE TC 9.9 (class A1) alarms. Live MQTT readings override a rack's values.

export const FEED_KW = 7.4, UPS_KW = 60, TICK_MS = 1000;
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
export const dew = (t, rh) => { const a = 17.62, b = 243.12, g = Math.log(Math.max(rh, 1) / 100) + a * t / (b + t); return b * g / (a - g); };

const BASE = [3.8, 4.6, 5.2, 3.1, 4.4, 3.6, 4.8, 4.1];

export const RUNBOOKS = {
  hot: { t: 'Hot spot: rack inlet over limit', why: 'Server inlet air is above the ASHRAE recommended 27 °C. Sustained high inlet shortens hardware life; above 32 °C equipment may throttle or shut down.', steps: ['Confirm with a calibrated handheld at the rack front: top, middle and bottom.', 'Check for missing blanking panels and open U spaces that let hot exhaust recirculate.', 'Check containment doors are closed and the perforated tiles in front of the rack are not blocked.', 'Check the nearest CRAC is running and its supply air is normal.', 'Look for recent changes on the rack that raised its heat load.', 'Fit blanking panels or adjust tiles per site procedure, recheck inlet after 10 minutes.'], esc: 'Escalate to the shift lead if inlet is above 32 °C or still rising after 15 minutes.' },
  crac: { t: 'CRAC unit failure', why: 'A cooling unit has stopped. The redundant unit should take the load, but racks closest to the failed unit heat up first.', steps: ['Read the alarm on the unit panel (compressor trip, high head pressure, fan fault, water detection).', 'Confirm the remaining unit has ramped up and its supply air is in range.', 'Make one reset attempt only if site procedure allows.', 'Check rack inlets near the failed unit every 5 minutes.', 'Raise an incident and call the mechanical contractor.', 'Consider portable cooling if inlets approach 32 °C.'], esc: 'P1 if a second unit fails or any rack passes 32 °C.' },
  ups: { t: 'Utility failure: UPS on battery', why: 'Mains power is lost and the UPS carries the IT load from batteries for minutes. Cooling compressors are not on UPS, so temperatures rise until the generator picks up.', steps: ['Check the ATS and generator panel: has the generator started?', 'Record UPS battery percentage and estimated runtime.', 'Confirm the ATS transfers to generator within the expected time.', 'If the generator fails to start, escalate and follow the emergency power procedure.', 'Do not touch switchgear or bypass unless authorised.', 'After utility returns, confirm retransfer and battery recharge, log event times.'], esc: 'Always P1 until the generator carries the load.' },
  gen: { t: 'Running on generator', why: 'IT load is protected by the generator but there is no utility backup.', steps: ['Monitor generator fuel, coolant temperature and load.', 'Confirm cooling has restarted and inlets are recovering.', 'Record the utility outage reference.', 'Watch the ATS retransfer when utility returns.'], esc: 'Escalate if fuel drops below site minimum or the generator alarms.' },
  pdu: { t: 'Power redundancy at risk', why: 'Each rack draws from an A and a B feed (2N). If total draw is above 80% of one feed, losing a feed could trip the other breaker.', steps: ['Read A and B feed load on the rack PDUs and compare with the circuit rating.', 'Check both feeds are energised.', 'Check the change log for newly installed equipment.', 'Do not move power cords on live equipment without an approved change.', 'Plan a load rebalance through change management.'], esc: 'Escalate immediately if one feed alone is above 80% of rating.' },
  rh: { t: 'Humidity out of range', why: 'Low humidity raises ESD risk. High humidity or a dew point over 15 °C risks condensation.', steps: ['Confirm with a calibrated hygrometer.', 'Check humidifier and dehumidifier status on the CRAC units.', 'For low humidity, enforce ESD straps and mats.', 'For high humidity, check for leaks, open doors and condensation.'], esc: 'Escalate to facilities if out of range for 30 minutes.' },
  sensor: { t: 'Sensor not reporting', why: 'A live IoT sensor stopped sending readings, so the rack is no longer monitored by it.', steps: ['Check the sensor has power and its status LED.', 'Check Wi-Fi at the rack.', 'Check the MQTT broker is reachable and the device last-will status.', 'Take a manual reading until the sensor is back.', 'Replace the sensor if a power cycle does not fix it.'], esc: 'Raise a ticket for the monitoring team.' },
};

export function createSim() {
  const racks = BASE.map((b, i) => ({
    id: 'R0' + (i + 1), row: i < 4 ? 'A' : 'B', pos: i % 4, base: b, extra: 0, recirc: 0,
    inlet: 21.5 + rnd(.4), outlet: 32, rh: 45, dp: 9, kw: b, feedA: b / 2, feedB: b / 2,
    hist: [], sensors: {}, offline: false, live: false, stale: false, feedAOff: false, doorOpen: false,
  }));
  const cracs = [
    { id: 'CRAC-1', pos: -1, failed: false, supply: 18.5, ret: 29, fan: 60 },
    { id: 'CRAC-2', pos: 4, failed: false, supply: 18.5, ret: 29, fan: 60 },
  ];
  const ups = { mode: 'online', batt: 100, t: 0, load: 0, runtime: 0 };
  const S = { rhT: 45, rh: 45, pue: 1.4, it: 0, pueHist: [], ticks: 0 };
  const alerts = new Map();
  const log = [];
  const listeners = new Set();
  racks[1].recirc = 8.5; racks[1].inlet = 28; // R02 starts with a missing blanking panel: a real ticket to fix

  const addLog = (sev, text) => { log.unshift({ t: new Date(), sev, text }); if (log.length > 150) log.pop(); };
  addLog('info', 'Monitoring started. 8 racks, 32 sensors, 2 CRAC units, UPS online.');
  const lvl = (v, w, c, prev, m) => { const cw = prev ? w - m : w, cc = prev === 'crit' ? c - m : c; return v > cc ? 'crit' : v > cw ? 'warn' : null; };

  function tick() {
    const now = Date.now(); S.ticks++;
    const k = TICK_MS / 2000; // tuned for a 2 s tick originally
    if (ups.mode === 'battery') { ups.batt = Math.max(0, ups.batt - 2.2 * k); if ((ups.t += k) >= 10) { ups.mode = 'generator'; ups.t = 0; addLog('warn', 'Generator on line. ATS transferred the load, UPS recharging.'); } }
    else if (ups.mode === 'generator') { ups.batt = Math.min(100, ups.batt + .6 * k); if ((ups.t += k) >= 20) { ups.mode = 'online'; ups.t = 0; addLog('ok', 'Utility restored. ATS retransfer complete.'); } }
    else ups.batt = Math.min(100, ups.batt + .6 * k);
    const failed = cracs.filter(c => c.failed), running = cracs.filter(c => !c.failed), noCool = ups.mode === 'battery';
    running.forEach(c => { c.fan += ((failed.length ? 100 : 60) - c.fan) * .25 * k; c.supply += ((noCool ? 24 : failed.length ? 17 : 18.5) - c.supply) * .15 * k + rnd(.03); });
    failed.forEach(c => { c.fan *= Math.pow(.4, k); c.supply += (26 - c.supply) * .1 * k; });
    S.rh += (S.rhT - S.rh) * .08 * k;
    const sup = running.length ? running.reduce((a, c) => a + c.supply, 0) / running.length : 25;
    let it = 0;
    racks.forEach(r => {
      const heat = failed.reduce((a, c) => a + Math.max(0, 1 - Math.abs(r.pos - c.pos) / 5) * 13, 0);
      r.kw = Math.max(.5, r.base + r.extra + rnd(.1));
      const target = sup + 2.6 + r.recirc + (r.doorOpen ? .8 : 0) + heat + (r.kw - 4) * .35 + rnd(.2);
      r.inlet += (target - r.inlet) * .09 * k;
      r.outlet = r.inlet + r.kw * 2.4 + rnd(.15);
      const hdp = dew(22, S.rh) + (r.pos - 1.5) * .3 + rnd(.1); r.dp += (hdp - r.dp) * .3 * k;
      r.rh = Math.min(100, 100 * Math.exp(17.62 * r.dp / (243.12 + r.dp) - 17.62 * r.inlet / (243.12 + r.inlet)));
      r.live = false; r.stale = false;
      const ss = Object.entries(r.sensors);
      if (ss.length) {
        const fresh = ss.filter(([, s]) => now - s.at < 30000);
        const cold = fresh.filter(([p]) => p.startsWith('cold')), hot = fresh.find(([p]) => p === 'hot');
        if (cold.length) { r.inlet = Math.max(...cold.map(([, s]) => s.temp)); const m = (cold.find(([p]) => p === 'cold-mid') || cold[0])[1]; if (m.rh != null) { r.rh = m.rh; r.dp = m.dp != null ? m.dp : dew(m.temp, m.rh); } }
        if (hot) r.outlet = hot[1].temp;
        r.live = fresh.length > 0; r.stale = !fresh.length || r.offline;
        if (ss.every(([, s]) => now - s.at > 600000)) { r.sensors = {}; r.offline = false; r.stale = false; addLog('info', 'Live sensor on ' + r.id + ' removed after 10 min silent.'); }
      }
      const split = .5 + rnd(.02);
      if (r.feedAOff) { r.feedA = 0; r.feedB = r.kw; } else { r.feedA = r.kw * split; r.feedB = r.kw - r.feedA; }
      it += r.kw;
      r.hist.push(r.inlet); if (r.hist.length > 120) r.hist.shift();
    });
    const avgOut = racks.reduce((a, r) => a + r.outlet, 0) / racks.length;
    cracs.forEach(c => { c.ret = c.failed ? c.supply + 1 : avgOut - 3 + rnd(.15); });
    const cool = it * (noCool ? .05 : .3) + (failed.length ? it * .04 : 0), loss = it * .06 + 2.5;
    S.it = it; S.pue = (it + cool + loss) / it; S.pueHist.push(S.pue); if (S.pueHist.length > 120) S.pueHist.shift();
    ups.load = it / UPS_KW * 100; ups.runtime = ups.batt / 100 * 20 * (40 / it);
    evaluate();
    listeners.forEach(f => f());
  }

  function evaluate() {
    const seen = new Set();
    const set = (key, sev, type, title, detail, rack) => {
      if (!sev) return; seen.add(key); const a = alerts.get(key);
      if (!a) { alerts.set(key, { key, sev, type, title, detail, rack, at: new Date(), acked: false }); addLog(sev, title + '. ' + detail); }
      else { if (a.sev !== sev) { if (sev === 'crit') { a.acked = false; addLog('crit', 'Escalated: ' + title); } else addLog('warn', 'Downgraded: ' + title); a.sev = sev; } a.detail = detail; }
    };
    const p = k => alerts.get(k)?.sev;
    racks.forEach(r => {
      let k = 'temp:' + r.id; set(k, lvl(r.inlet, 27, 32, p(k), .5), 'hot', 'Inlet temperature high at ' + r.id, r.inlet.toFixed(1) + ' °C inlet, limit 27 °C', r.id);
      k = 'rhlo:' + r.id; set(k, lvl(-r.rh, -20, -8, p(k), 1), 'rh', 'Low humidity at ' + r.id, r.rh.toFixed(0) + '% RH, ESD risk below 20%', r.id);
      k = 'rhhi:' + r.id; set(k, lvl(r.rh, 60, 80, p(k), 1), 'rh', 'High humidity at ' + r.id, r.rh.toFixed(0) + '% RH, limit 60%', r.id);
      const pct = Math.max(r.kw / FEED_KW * 100, r.feedAOff ? 0 : 0);
      k = 'pdu:' + r.id; set(k, lvl(pct, 80, 95, p(k), 2), 'pdu', 'Power redundancy at risk on ' + r.id, r.kw.toFixed(1) + ' kW is ' + pct.toFixed(0) + '% of one ' + FEED_KW + ' kW feed', r.id);
      if (r.feedAOff) set('feed:' + r.id, 'warn', 'pdu', 'Feed A off at ' + r.id, 'Rack running on B feed only (planned work)', r.id);
      if (r.stale) { const last = Math.max(...Object.values(r.sensors).map(s => s.at)); set('stale:' + r.id, 'warn', 'sensor', 'Sensor not reporting at ' + r.id, (r.offline ? 'Device reported offline' : 'No reading for ' + Math.round((Date.now() - last) / 1000) + ' s') + '. Showing simulated values.', r.id); }
    });
    cracs.forEach(c => { const o = cracs.find(x => x !== c); set('crac:' + c.id, c.failed ? 'crit' : null, 'crac', c.id + ' failed', 'Compressor trip. ' + o.id + (o.failed ? ' also down' : ' at ' + o.fan.toFixed(0) + '% fan'), null); });
    if (ups.mode === 'battery') set('ups', 'crit', 'ups', 'UPS on battery', 'Utility lost. Battery ' + ups.batt.toFixed(0) + '%, about ' + ups.runtime.toFixed(0) + ' min runtime', null);
    if (ups.mode === 'generator') set('gen', 'warn', 'gen', 'Running on generator', 'IT load on generator via ATS', null);
    for (const [key, a] of alerts) if (!seen.has(key)) { alerts.delete(key); addLog('ok', 'Cleared: ' + a.title); }
  }

  const drills = {
    crac() { const c = cracs.find(c => !c.failed); if (c) { c.failed = true; addLog('crit', 'Drill: ' + c.id + ' compressor trip.'); } },
    utility() { if (ups.mode === 'online') { ups.mode = 'battery'; ups.t = 0; addLog('crit', 'Drill: utility power lost. UPS on battery, generator starting.'); } },
    hotspot() { const r = racks[2 + Math.floor(Math.random() * 4)]; r.recirc = 11; addLog('warn', 'Drill: blanking panels removed on ' + r.id + ', hot air recirculating.'); return r.id; },
    pdu() { const r = racks[6]; r.extra = 1.9; addLog('warn', 'Drill: new servers installed in ' + r.id + ', load jumped.'); return r.id; },
    dry() { S.rhT = 14; addLog('warn', 'Drill: humidifier fault, humidity falling.'); },
    reset() {
      cracs.forEach(c => c.failed = false); ups.mode = 'online'; ups.t = 0; S.rhT = 45;
      racks.forEach(r => { r.extra = 0; r.recirc = r.id === 'R02' && !r.fixed ? 8.5 : 0; r.feedAOff = false; r.doorOpen = false; });
      addLog('ok', 'All drills cleared. Plant back to normal.');
    },
  };

  function ingest(rack, pos, msg) {
    const r = racks.find(x => x.id === rack); if (!r) return false;
    if (msg === 'online' || msg === 'offline') { r.offline = msg === 'offline'; addLog(r.offline ? 'warn' : 'info', 'Sensor ' + rack + '/' + pos + ' ' + msg); return true; }
    const t = +msg.temp_c; if (!isFinite(t)) return false;
    const first = !r.sensors[pos];
    r.sensors[pos] = { temp: t, rh: msg.humidity_pct != null ? +msg.humidity_pct : null, dp: msg.dewpoint_c != null ? +msg.dewpoint_c : null, device: msg.device || 'sensor', at: Date.now() };
    r.offline = false;
    if (first) addLog('info', 'Live sensor ' + (msg.device || '') + ' reporting on ' + rack + ' ' + pos);
    return true;
  }

  return { racks, cracs, ups, S, alerts, log, tick, drills, ingest, addLog, onTick: f => listeners.add(f) };
}
