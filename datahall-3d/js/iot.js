// IoT link: MQTT over secure WebSocket, same topics and payload as the
// ESP32 / Raspberry Pi firmware in ../iot-sensor. Includes a "virtual ESP32"
// that publishes realistic readings so the full device -> broker -> dashboard
// loop can be shown without hardware.
import { dew } from './sim.js';

export const DEFAULTS = { url: 'wss://broker.hivemq.com:8884/mqtt', prefix: 'dcops-demo/lab1/rack' };

function loadLib() {
  if (window.mqtt) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/mqtt.min.js';
    s.onload = ok; s.onerror = () => no(new Error('could not load the MQTT library')); document.head.appendChild(s);
  });
}

export function createIot(sim, ui) {
  let client = null, connected = false, prefix = DEFAULTS.prefix, rx = 0, tx = 0;
  let virt = null; // { rack, timer, device }
  const feed = [];
  const pushFeed = (dir, topic, payload) => {
    feed.unshift({ dir, topic, payload, at: new Date() }); if (feed.length > 8) feed.pop(); ui.feed(feed);
  };

  function handle(topic, raw) {
    const rest = topic.slice(prefix.length + 1).split('/'); // R01/cold-mid/env
    if (rest.length !== 3) return;
    const [rack, pos, kind] = rest; let msg;
    if (kind === 'status') msg = raw.trim();
    else { try { msg = JSON.parse(raw); } catch { return; } }
    if (sim.ingest(msg.rack || rack, msg.pos || pos, msg)) { rx++; ui.stats({ connected, rx, tx }); }
    pushFeed('in', topic, raw);
  }

  async function connect(url, pre) {
    prefix = (pre || DEFAULTS.prefix).replace(/\/+$/, '');
    try { localStorage.setItem('dc3d-mqtt', JSON.stringify({ url, prefix })); } catch {}
    ui.status('Loading MQTT client…');
    await loadLib();
    if (client) client.end(true);
    ui.status('Connecting to ' + url + '…');
    return new Promise(res => {
      let opened = false;
      client = window.mqtt.connect(url, { clientId: 'dc3d-' + Math.random().toString(16).slice(2, 10), connectTimeout: 8000, reconnectPeriod: 0, clean: true });
      client.on('connect', () => {
        opened = true; connected = true;
        client.subscribe([prefix + '/+/+/env', prefix + '/+/+/status']);
        ui.status('Connected. Subscribed to ' + prefix + '/+/+/env');
        ui.stats({ connected, rx, tx });
        sim.addLog('info', 'MQTT connected to ' + url);
        res(true);
      });
      client.on('message', (t, p) => handle(t, p.toString()));
      const fail = () => {
        connected = false; ui.stats({ connected, rx, tx });
        if (opened) { ui.status('Disconnected from broker.'); sim.addLog('warn', 'MQTT connection closed'); }
        else ui.status('Could not reach the broker. The virtual sensor will run in local loopback instead.');
        try { client.end(true); } catch {}
        res(false);
      };
      client.on('error', fail); client.on('close', () => { if (connected || !opened) fail(); });
    });
  }

  function disconnect() { if (client) { connected = false; client.end(true); client = null; ui.status('Disconnected. Using the simulator.'); ui.stats({ connected, rx, tx }); } }

  // ---- virtual ESP32: four probes on one rack, every 2 s ----
  function startVirtual(rackId) {
    stopVirtual();
    const r = sim.racks.find(x => x.id === rackId); if (!r) return;
    const device = 'esp32-' + rackId.toLowerCase() + '-virt';
    let heat = 0; // a "hand warmer" the user can apply to the sensor
    const pub = (pos, t, rh) => {
      const dp = dew(t, rh);
      const payload = JSON.stringify({ site: 'lab1', rack: rackId, pos, aisle: pos === 'hot' ? 'hot' : 'cold', device, temp_c: +t.toFixed(2), humidity_pct: +rh.toFixed(1), dewpoint_c: +dp.toFixed(1), pressure_hpa: 1012.6, rssi: -55 - Math.round(Math.random() * 10), ts: Math.floor(Date.now() / 1000) });
      const topic = prefix + '/' + rackId + '/' + pos + '/env';
      if (connected && client) { client.publish(topic, payload, { qos: 0 }); tx++; pushFeed('out', topic, payload); }
      else { handle(topic, payload); tx++; } // local loopback when no broker
      ui.stats({ connected, rx, tx });
    };
    const baseIn = 21.2 + Math.random();
    const step = () => {
      heat *= .9;
      const inlet = baseIn + heat + Math.sin(Date.now() / 20000) * .4 + (Math.random() - .5) * .2;
      const rh = 44 + (Math.random() - .5) * 1.5;
      pub('cold-top', inlet + .6, rh - 1); pub('cold-mid', inlet, rh); pub('cold-bot', inlet - .7, rh + 1);
      pub('hot', inlet + r.kw * 2.4 + (Math.random() - .5) * .3, rh * .55);
    };
    if (connected && client) client.publish(prefix + '/' + rackId + '/cold-mid/status', 'online', { retain: false });
    step();
    virt = { rack: rackId, timer: setInterval(step, 2000), warm: () => { heat = Math.min(14, heat + 6); } };
    sim.addLog('info', 'Virtual ESP32 started on ' + rackId + (connected ? ' (publishing to the broker)' : ' (local loopback)'));
    ui.virtual(virt.rack); ui.stats({ connected, rx, tx });
  }
  function stopVirtual() {
    if (!virt) return;
    clearInterval(virt.timer);
    if (connected && client) client.publish(prefix + '/' + virt.rack + '/cold-mid/status', 'offline');
    sim.addLog('info', 'Virtual ESP32 on ' + virt.rack + ' stopped. Rack falls back to simulated values after 30 s.');
    virt = null; ui.virtual(null); ui.stats({ connected, rx, tx });
  }
  const warm = () => virt?.warm();

  return { connect, disconnect, startVirtual, stopVirtual, warm, get connected() { return connected; }, get virtual() { return virt?.rack || null; } };
}
