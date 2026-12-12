// Three.js data hall: racks, containment, CRACs, UPS, airflow particles,
// IoT probes, alarm beacons and an animated technician.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from '../vendor/CSS2DRenderer.js';

const CYAN = 0x00f0ff;
const RW = 0.62, RH = 2.0, RD = 1.1, PITCH = 0.64;
const FRONT_Z = 0.6, BACK_Z = FRONT_Z + RD; // row A at negative z, row B mirrored
export const rackX = pos => (pos - 1.5) * PITCH;
const rowSign = row => (row === 'A' ? -1 : 1);
const CORRIDOR = 2.15, CRAC_X = 3.25;
const SERVERS = 10, U_H = 0.15, SLOT0 = 0.22;
export const GAP_SLOT = 5; // R02's missing blanking panel sits at this slot
export const NEW_SLOT = 7, NEW_RACK = 'R07'; // empty U (covered by a blanking panel) for the rack-and-stack ticket

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function tempColor(t, out = new THREE.Color()) {
  // 18 °C cyan -> 24 green -> 27 amber -> 32+ red
  const stops = [[16, 0x00b8ff], [20, 0x00f0ff], [24, 0x2bff88], [27, 0xffc400], [30, 0xff6a00], [33, 0xff1f3d]];
  if (t <= stops[0][0]) return out.setHex(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
    return out.setHex(c0).lerp(new THREE.Color(c1), (t - t0) / (t1 - t0));
  }
  return out.setHex(stops[stops.length - 1][1]);
}

export function createScene(container, sim, opts) {
  const lite = !!opts.lite;
  const renderer = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1 : 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(container.clientWidth, container.clientHeight);
  labelRenderer.domElement.className = 'labels';
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050811);
  scene.fog = new THREE.Fog(0x050811, 10, 22);

  const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.05, 60);
  camera.position.set(5.6, 7.6, 6.0);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, .4, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 1.2; controls.maxDistance = 16;
  controls.update();

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0xb5e6ff, 0x101828, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(4, 8, 5); key.castShadow = !lite;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 });
  scene.add(key);
  const rim = new THREE.PointLight(CYAN, 6, 9, 1.6); rim.position.set(0, 2.6, 0); scene.add(rim);

  // ---------- materials ----------
  const M = {
    floor: new THREE.MeshStandardMaterial({ color: 0x0b1222, roughness: .85, metalness: .2 }),
    tile: new THREE.MeshStandardMaterial({ color: 0x0f1a2e, roughness: .6, metalness: .4, emissive: 0x002a33, emissiveIntensity: .6 }),
    rack: new THREE.MeshStandardMaterial({ color: 0x27324a, roughness: .42, metalness: .6 }),
    rackEdge: new THREE.MeshStandardMaterial({ color: 0x1d2638, roughness: .4, metalness: .8 }),
    server: new THREE.MeshStandardMaterial({ color: 0x3a4760, roughness: .45, metalness: .55 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x66e9ff, transparent: true, opacity: .12, roughness: .1, metalness: 0, side: THREE.DoubleSide, depthWrite: false }),
    door: new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: .2, metalness: .3, transparent: true, opacity: .1, depthWrite: false }),
    crac: new THREE.MeshStandardMaterial({ color: 0xc9d3e0, roughness: .5, metalness: .35 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0a0f1a, roughness: .7, metalness: .5 }),
    ups: new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: .45, metalness: .6 }),
    tray: new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: .5, metalness: .3, emissive: 0x332600 }),
    blank: new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: .6, metalness: .4 }),
  };

  const edgeM = new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: .35 });

  // ---------- room ----------
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9.4, .1, 7.6), M.floor);
  floor.position.y = -.05; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(9.6, 16, 0x0f3b4a, 0x0c2433); grid.position.y = .002; scene.add(grid);
  // perforated tiles in the cold aisle
  const perf = new THREE.Mesh(new THREE.PlaneGeometry(PITCH * 4, FRONT_Z * 2 - .04), M.tile);
  perf.rotation.x = -Math.PI / 2; perf.position.y = .004; scene.add(perf);
  // two back walls for depth
  const wallM = new THREE.MeshStandardMaterial({ color: 0x0a1020, roughness: .9 });
  const wall1 = new THREE.Mesh(new THREE.BoxGeometry(9.4, 3.2, .08), wallM); wall1.position.set(0, 1.6, -3.84); wall1.receiveShadow = true; scene.add(wall1);
  const wall2 = new THREE.Mesh(new THREE.BoxGeometry(.08, 3.2, 7.6), wallM); wall2.position.set(-4.74, 1.6, 0); scene.add(wall2);
  const stripeM = new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: .5 });
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(9.4, .02, .01), stripeM); s1.position.set(0, 2.9, -3.79); scene.add(s1);
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(.01, .02, 7.6), stripeM); s2.position.set(-4.69, 2.9, 0); scene.add(s2);

  // cold aisle containment: glass roof + sliding doors at each end
  const roof = new THREE.Mesh(new THREE.BoxGeometry(PITCH * 4, .02, FRONT_Z * 2), M.glass); roof.position.set(0, RH + .06, 0); scene.add(roof);
  for (const sx of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(.03, RH, FRONT_Z * 2), M.glass); d.position.set(sx * (PITCH * 2 + .02), RH / 2, 0); scene.add(d);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, FRONT_Z * 2), stripeM); frame.position.set(sx * (PITCH * 2 + .02), RH + .02, 0); scene.add(frame);
  }

  // overhead fibre tray over both rows + cross tray
  const trayY = 2.45;
  for (const row of ['A', 'B']) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(PITCH * 4 + .3, .05, .22), M.tray);
    t.position.set(0, trayY, rowSign(row) * (FRONT_Z + .25)); scene.add(t);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(.22, .05, (FRONT_Z + .25) * 2), M.tray); cross.position.set(-PITCH * 2 - .1, trayY, 0); scene.add(cross);

  // ---------- racks ----------
  const pickables = [];
  const R = sim.racks.map((r, i) => {
    const s = rowSign(r.row), x = rackX(r.pos), zc = s * (FRONT_Z + RD / 2);
    const g = new THREE.Group(); g.position.set(x, 0, zc);
    if (s > 0) g.rotation.y = Math.PI; // row B faces -z; local +z is always the front
    scene.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(RW, RH, RD - .16), M.rack);
    body.position.set(0, RH / 2, -.08);
    for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(.025, RH, RD), M.rackEdge); side.position.set(sx * (RW / 2 - .0125), RH / 2, 0); side.castShadow = true; g.add(side); }
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(RW, SLOT0 - .02, RD), M.rackEdge); plinth.position.y = (SLOT0 - .02) / 2; g.add(plinth); body.castShadow = body.receiveShadow = true; body.userData.rack = r.id; g.add(body); pickables.push(body);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(RW, RH, RD)), edgeM); edges.position.y = RH / 2; g.add(edges);
    const top = new THREE.Mesh(new THREE.BoxGeometry(RW + .01, .03, RD + .01), M.rackEdge); top.position.y = RH; g.add(top);
    // inner dark cavity at the front so servers read clearly
    
    // heat glow planes (front = inlet, back = outlet)
    const glowF = new THREE.Mesh(new THREE.PlaneGeometry(RW - .04, RH - .08), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false }));
    glowF.position.set(0, RH / 2, RD / 2 + .07); g.add(glowF);
    const glowB = new THREE.Mesh(new THREE.PlaneGeometry(RW - .04, RH - .08), new THREE.MeshBasicMaterial({ color: 0xff6a00, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false }));
    glowB.position.set(0, RH / 2, -RD / 2 - .02); glowB.rotation.y = Math.PI; g.add(glowB);
    // hinged front door (pivot on the left edge)
    const hinge = new THREE.Group(); hinge.position.set(-RW / 2, 0, RD / 2 + .03); g.add(hinge);
    const door = new THREE.Mesh(new THREE.BoxGeometry(RW, RH - .02, .015), M.door); door.position.set(RW / 2, RH / 2, 0); hinge.add(door);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(.015, .18, .02), M.rackEdge); handle.position.set(RW - .05, RH / 2, .015); hinge.add(handle);
    // rack PDUs on the back: A (red tag) left, B (blue tag) right
    const pdus = ['A', 'B'].map((f, k) => {
      const p = new THREE.Group(); p.position.set((k ? 1 : -1) * (RW / 2 - .05), RH / 2, -RD / 2 - .03); g.add(p);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(.05, RH - .3, .04), M.ups); p.add(strip);
      const tag = new THREE.Mesh(new THREE.BoxGeometry(.052, .08, .042), new THREE.MeshBasicMaterial({ color: k ? 0x2f7bff : 0xff2f4f })); tag.position.y = RH / 2 - .2; p.add(tag);
      const led = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, .01), new THREE.MeshBasicMaterial({ color: 0x2bff88 })); led.position.set(0, RH / 2 - .32, -.025); p.add(led);
      return { group: p, led, home: p.position.clone() };
    });
    // alarm beacon
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .07, 16), new THREE.MeshBasicMaterial({ color: 0x1b3a2a }));
    beacon.position.set(RW / 2 - .08, RH + .05, RD / 2 - .1); g.add(beacon);
    // IoT probes: three on the front (cold), one on the back (hot)
    const probes = {};
    [['cold-top', 1.75, 1], ['cold-mid', 1.05, 1], ['cold-bot', .35, 1], ['hot', 1.4, -1]].forEach(([pos, y, f]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 8), new THREE.MeshBasicMaterial({ color: CYAN }));
      m.position.set(RW / 2 - .06, y, f * (RD / 2 + .045)); g.add(m); probes[pos] = m;
    });
    // label
    const el = document.createElement('div'); el.className = 'rlabel'; el.innerHTML = '<b>' + r.id + '</b><span>--</span><i>LIVE</i>';
    el.addEventListener('click', () => opts.onSelect?.(r.id));
    const label = new CSS2DObject(el); label.position.set(0, RH + .32, 0); g.add(label);
    return { r, g, body, glowF, glowB, hinge, pdus, beacon, probes, el, doorT: 0, x, s };
  });
  const rackById = id => R.find(o => o.r.id === id);

  // servers + LEDs as instanced meshes (all racks in one draw call each)
  const srvGeo = new THREE.BoxGeometry(RW - .06, U_H - .02, .3);
  const servers = new THREE.InstancedMesh(srvGeo, M.server, R.length * SERVERS);
  const ledGeo = new THREE.BoxGeometry(.022, .022, .01);
  const leds = new THREE.InstancedMesh(ledGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), R.length * SERVERS * 2);
  const bezel = new THREE.InstancedMesh(new THREE.BoxGeometry(RW - .1, .012, .005), new THREE.MeshBasicMaterial({ color: 0x1f6f86 }), R.length * SERVERS);
  servers.castShadow = true; scene.add(servers); scene.add(leds); scene.add(bezel);
  const tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpC = new THREE.Color();
  const ledState = []; // {rack, slot, k, fault}
  R.forEach((o, ri) => {
    o.g.updateMatrixWorld(true);
    for (let s = 0; s < SERVERS; s++) {
      const idx = ri * SERVERS + s;
      const y = SLOT0 + s * U_H + U_H / 2;
      const hidden = (o.r.id === 'R02' && s === GAP_SLOT) || (o.r.id === NEW_RACK && s === NEW_SLOT);
      tmpM.makeTranslation(0, y, RD / 2 - .04 - .15); if (hidden) tmpM.scale(tmpV.set(0, 0, 0));
      servers.setMatrixAt(idx, tmpM.premultiply(o.g.matrixWorld));
      tmpM.makeTranslation(0, y + U_H / 2 - .03, RD / 2 - .039); if (hidden) tmpM.scale(tmpV.set(0, 0, 0));
      bezel.setMatrixAt(idx, tmpM.premultiply(o.g.matrixWorld));
      for (let k = 0; k < 2; k++) {
        tmpM.makeTranslation(-RW / 2 + .09 + k * .05, y, RD / 2 - .035); if (hidden) tmpM.scale(tmpV.set(0, 0, 0));
        leds.setMatrixAt(idx * 2 + k, tmpM.premultiply(o.g.matrixWorld));
        leds.setColorAt(idx * 2 + k, tmpC.setHex(0x2bff88));
        ledState.push({ ri, s, k, phase: Math.random() * 6, fault: false });
      }
    }
  });
  pickables.push(servers); servers.instanceMatrix.needsUpdate = true; leds.instanceMatrix.needsUpdate = true; bezel.instanceMatrix.needsUpdate = true;

  // R02 gap marker + blanking panel (hidden until fitted)
  const r02 = rackById('R02');
  const gapY = SLOT0 + GAP_SLOT * U_H + U_H / 2;
  const blank = new THREE.Mesh(new THREE.BoxGeometry(RW - .07, U_H - .01, .02), M.blank);
  blank.position.set(0, gapY, RD / 2 + .35); blank.visible = false; r02.g.add(blank);
  // R07: an empty U covered by a blanking panel, ready for a new server
  const r07 = rackById(NEW_RACK), newY = SLOT0 + NEW_SLOT * U_H + U_H / 2;
  const blank7 = new THREE.Mesh(new THREE.BoxGeometry(RW - .07, U_H - .01, .02), M.blank); blank7.position.set(0, newY, RD / 2 - .02); r07.g.add(blank7);
  const tor = 9; // top slot of every rack is the top-of-rack switch
  const torY = SLOT0 + tor * U_H + U_H / 2;
  // ---- detailed front panels on R07 for the cabling close-up ----
  const FP_W = RW - .06, FP_H = U_H - .02;
  function plate(draw, w = 1120, h = 260) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const SW_PORTS = {};
  const swTex = plate((x, w, h) => {
    x.fillStyle = '#1b2230'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#7f8ea3'; x.font = 'bold 22px monospace'; x.fillText('ToR-SW-R07  48x? 24x1G + 2xSFP+', 16, 28);
    x.font = 'bold 20px monospace';
    for (let i = 1; i <= 24; i++) {
      const col = Math.floor((i - 1) / 2), row = (i - 1) % 2, cx = 70 + col * 56, cy = row ? 190 : 110;
      x.fillStyle = '#05070b'; x.fillRect(cx - 22, cy - 20, 44, 40); x.fillStyle = '#2b3446'; x.fillRect(cx - 10, cy + 12, 20, 8);
      x.fillStyle = '#9fb3c8'; x.fillText(String(i), cx - (i > 9 ? 12 : 6), row ? cy + 42 : cy - 26);
      SW_PORTS[i] = [cx / w, cy / h];
    }
    [[25, 880], [26, 980]].forEach(([n, cx]) => { const cy = 150; x.strokeStyle = '#ffe14d'; x.lineWidth = 3; x.strokeRect(cx - 34, cy - 18, 68, 36); x.fillStyle = '#05070b'; x.fillRect(cx - 30, cy - 14, 60, 28); x.fillStyle = '#ffe14d'; x.fillText('SFP+ ' + n, cx - 46, cy - 28); SW_PORTS[n] = [cx / w, cy / h]; });
  });
  const swPlate = new THREE.Mesh(new THREE.PlaneGeometry(FP_W, FP_H), new THREE.MeshBasicMaterial({ map: swTex }));
  swPlate.position.set(0, torY, RD / 2 - .028); r07.g.add(swPlate);
  const swPort = n => { const [u, v] = SW_PORTS[n]; return new THREE.Vector3((u - .5) * FP_W, torY + (.5 - v) * FP_H, RD / 2 - .026); };
  const NIC = { NIC1: [.62, .55], NIC2: [.74, .55], iDRAC: [.88, .55] };
  const srvTex = plate((x, w, h) => {
    x.fillStyle = '#2b3446'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#c9d6e6'; x.font = 'bold 26px monospace'; x.fillText('web-07  R07-U33', 40, 70); x.fillStyle = '#7f8ea3'; x.font = '20px monospace'; x.fillText('SN 7Q2K-9XA', 40, 110);
    for (let k = 0; k < 6; k++) { x.fillStyle = '#1a202b'; x.fillRect(40 + k * 70, 140, 60, 90); x.fillStyle = '#3a4558'; x.fillRect(46 + k * 70, 150, 48, 70); }
    x.font = 'bold 22px monospace';
    for (const [n, [u, v]] of Object.entries(NIC)) { const cx = u * w, cy = v * h; x.fillStyle = '#05070b'; x.fillRect(cx - 24, cy - 20, 48, 40); x.fillStyle = n === 'iDRAC' ? '#8af' : '#9fb3c8'; x.fillText(n, cx - (n.length * 6.5), cy + 48); }
  });
  const nicPort = n => { const [u, v] = NIC[n]; return new THREE.Vector3((u - .5) * FP_W, newY + (.5 - v) * FP_H, RD / 2 - .026); };

  // a simple stylised hand holding a connector; the plug points along local -z
  const skinM = new THREE.MeshStandardMaterial({ color: 0xd9a27a, roughness: .7 });
  const gloveM = new THREE.MeshStandardMaterial({ color: 0x2b3a55, roughness: .8 });
  function makeHand(plugColor = 0x3d8bff, kind = 'rj45') {
    const h = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(.055, .02, .07), skinM); palm.position.set(.0, .03, .06); h.add(palm);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.03, .032, .06, 12), gloveM); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, .03, .12); h.add(cuff);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(.0075, .03, 3, 6), skinM); f.position.set(-.02 + i * .0135, .018, .02); f.rotation.x = 1.2; h.add(f); }
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(.008, .028, 3, 6), skinM); th.position.set(-.032, .012, .035); th.rotation.set(.9, 0, .7); h.add(th);
    const plug = new THREE.Mesh(kind === 'lc' ? new THREE.BoxGeometry(.016, .009, .03) : kind === 'c13' ? new THREE.BoxGeometry(.024, .016, .03) : new THREE.BoxGeometry(.013, .011, .026),
      new THREE.MeshStandardMaterial({ color: kind === 'lc' ? 0x2f7bff : kind === 'c13' ? 0x15181e : 0xe8f4ff, transparent: kind === 'rj45', opacity: .85, roughness: .3 }));
    plug.position.set(0, 0, 0); h.add(plug);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(.005, .006, .03, 8), new THREE.MeshStandardMaterial({ color: plugColor })); boot.rotation.x = Math.PI / 2; boot.position.z = .028; h.add(boot);
    h.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return h;
  }
  let follow = null; // { obj, off: Vector3 world offset }
  const callouts = [];
  function callout(parent, pos, text) {
    const el = document.createElement('div'); el.className = 'rlabel callout'; el.innerHTML = '<b>' + text + '</b>';
    const o = new CSS2DObject(el); o.position.copy(pos).add(new THREE.Vector3(0, .05, .02)); parent.add(o); callouts.push(o);
    const ring = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.05, .045, .01)), new THREE.LineBasicMaterial({ color: CYAN })); ring.position.copy(pos); parent.add(ring); o.userData.ring = ring;
    return o;
  }
  function clearCallouts() { callouts.splice(0).forEach(o => { o.parent.remove(o.userData.ring); o.parent.remove(o); o.element.remove(); }); }
  const frontDir = o => new THREE.Vector3(0, 0, -o.s); // world direction a rack front faces


  // ---------- CRAC units ----------
  const C = sim.cracs.map((c, i) => {
    const sx = i ? 1 : -1;
    const g = new THREE.Group(); g.position.set(sx * CRAC_X, 0, 0); scene.add(g);
    const body = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.95, 2.2), M.crac); body.position.y = .975; body.castShadow = body.receiveShadow = true; g.add(body);
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .9), M.dark); grille.rotation.y = -sx * Math.PI / 2; grille.position.set(-sx * .451, 1.3, 0); g.add(grille);
    const fans = [];
    for (const z of [-.55, .55]) {
      const fan = new THREE.Group(); fan.position.set(-sx * .46, 1.3, z); fan.rotation.y = -sx * Math.PI / 2; g.add(fan);
      for (let b = 0; b < 5; b++) { const blade = new THREE.Mesh(new THREE.BoxGeometry(.34, .07, .01), M.crac); blade.rotation.z = b * Math.PI * 2 / 5; blade.position.set(0, 0, .01); fan.add(blade); }
      fans.push(fan);
    }
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(.3, .18), new THREE.MeshBasicMaterial({ color: 0x2bff88 }));
    panel.rotation.y = -sx * Math.PI / 2; panel.position.set(-sx * .452, .55, .6); g.add(panel);
    const el = document.createElement('div'); el.className = 'rlabel crac'; el.innerHTML = '<b>' + c.id + '</b><span>--</span>';
    el.addEventListener('click', () => opts.onCrac?.(c.id));
    const label = new CSS2DObject(el); label.position.set(0, 2.25, 0); g.add(label);
    return { c, g, fans, panel, el, sx };
  });

  // ---------- UPS / battery line-up along the back wall ----------
  const upsG = new THREE.Group(); upsG.position.set(1.2, 0, -3.35); scene.add(upsG);
  const upsLeds = [];
  for (let i = 0; i < 5; i++) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(.6, 1.9, .8), M.ups); cab.position.set(i * .62, .95, 0); cab.castShadow = true; upsG.add(cab);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.3, i ? .5 : .22), new THREE.MeshBasicMaterial({ color: i ? 0x0b2a33 : 0x2bff88 }));
    screen.position.set(i * .62, i ? 1.0 : 1.45, .401); upsG.add(screen); upsLeds.push(screen);
  }
  const upsEl = document.createElement('div'); upsEl.className = 'rlabel ups'; upsEl.innerHTML = '<b>UPS + batteries</b><span>--</span>';
  upsEl.addEventListener('click', () => opts.onUps?.());
  const upsLabel = new CSS2DObject(upsEl); upsLabel.position.set(1.24, 2.2, 0); upsG.add(upsLabel);

  // ---------- airflow particles ----------
  const N = lite ? 500 : 2600;
  const P = new Float32Array(N * 3), COL = new Float32Array(N * 3);
  const st = Array.from({ length: N }, () => ({ kind: 0, vx: 0, vy: 0, vz: 0, life: 0, ri: 0 }));
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(COL, 3));
  const pTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const pMat = new THREE.PointsMaterial({ size: lite ? .07 : .055, map: pTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; scene.add(points);
  const COLD = new THREE.Color(CYAN), WARMCOLD = new THREE.Color(0xc8ff6a), RECIRC = new THREE.Color(0xff8a00);
  let flow = { cold: 1, speed: 1, supply: 18.5 };
  function spawnCold(p, i) {
    p.kind = 1; p.life = 0;
    const live = sim.cracs.filter(c => !c.failed).length;
    // fewer cold particles from the side of a failed CRAC
    let x = (Math.random() * 2 - 1) * PITCH * 2;
    if (live === 1) { const ok = sim.cracs.find(c => !c.failed); const sx = ok.pos < 0 ? -1 : 1; if (Math.random() < .55) x = sx * Math.abs(x); }
    P[i * 3] = x; P[i * 3 + 1] = .02; P[i * 3 + 2] = (Math.random() * 2 - 1) * (FRONT_Z - .08);
    p.vx = 0; p.vy = (.5 + Math.random() * .35); p.vz = 0;
  }
  function park(p, i) { p.kind = 0; p.life = -Math.random() * 2.5; P[i * 3 + 1] = -5; }
  for (let i = 0; i < N; i++) park(st[i], i);

  function updateParticles(dt) {
    const sp = flow.speed;
    const cold = tempColor(flow.supply, new THREE.Color()).lerp(COLD, .4);
    for (let i = 0; i < N; i++) {
      const p = st[i], j = i * 3;
      if (p.kind === 0) { p.life += dt; if (p.life > 0 && Math.random() < flow.cold) spawnCold(p, i); else if (p.life > 0) p.life = -Math.random(); continue; }
      p.life += dt;
      let x = P[j], y = P[j + 1], z = P[j + 2];
      if (p.kind === 1) { // cold: rise from tiles, drawn into rack fronts
        const s = z < 0 ? -1 : 1;
        p.vz = lerp(p.vz, s * (.35 + y * .35), dt * 2);
        p.vy = lerp(p.vy, .15, dt * .8);
        if (Math.abs(z) >= FRONT_Z) {
          const pos = Math.max(0, Math.min(3, Math.round(x / PITCH + 1.5))), ri = (s < 0 ? 0 : 4) + pos, rr = sim.racks[ri];
          p.ri = ri;
          if (rr.recirc > 3 && Math.abs(y - gapY) < .5 && Math.random() < .55) { p.kind = 3; y = gapY + (Math.random() - .5) * .1; z = s * BACK_Z; p.vz = -s * .9; p.vy = 0; }
          else { p.kind = 2; z = s * (BACK_Z + .02); p.vz = s * .7; p.vy = .1; }
          p.vx = 0; p.life = 0;
        }
        tempColor(flow.supply, tmpC).lerp(COLD, .45); COL[j] = tmpC.r * .8; COL[j + 1] = tmpC.g * .8; COL[j + 2] = tmpC.b * .8;
      } else if (p.kind === 2) { // hot exhaust: out the back, up, to the nearest running CRAC
        const s = z < 0 ? -1 : 1, rr = sim.racks[p.ri];
        if (Math.abs(z) < 2.4) { p.vz = lerp(p.vz, s * .55, dt); p.vy = lerp(p.vy, .25, dt); }
        else { p.vz = lerp(p.vz, 0, dt * 2); p.vy = lerp(p.vy, y < 2.6 ? .7 : 0, dt * 2); }
        if (y > 2.3) {
          const live = sim.cracs.filter(c => !c.failed);
          const tx = live.length === 1 ? (live[0].pos < 0 ? -1 : 1) * CRAC_X : (x < 0 ? -1 : 1) * CRAC_X;
          p.vx = lerp(p.vx, Math.sign(tx - x) * 1.1, dt * 1.5); p.vz = lerp(p.vz, -z * .3, dt);
          if (Math.abs(x - tx) < .35) p.vy = -1.2;
          if (y < 1.95 && Math.abs(x - tx) < .45) { park(p, i); continue; }
        }
        tempColor(rr.outlet - 9, tmpC); const f = Math.max(.25, 1 - p.life * .12); COL[j] = tmpC.r * f; COL[j + 1] = tmpC.g * f; COL[j + 2] = tmpC.b * f;
        if (p.life > 14 || y > 3.2) { park(p, i); continue; }
      } else { // recirculation through the open U gap back into the cold aisle
        const s = z < 0 ? -1 : 1;
        if (Math.abs(z) < FRONT_Z - .15) { p.vz = lerp(p.vz, s * .8, dt * 3); }
        COL[j] = RECIRC.r; COL[j + 1] = RECIRC.g * .8; COL[j + 2] = RECIRC.b;
        if (p.life > 3) { park(p, i); continue; }
      }
      x += p.vx * dt * sp; y += p.vy * dt * sp; z += p.vz * dt * sp;
      P[j] = x; P[j + 1] = y; P[j + 2] = z;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
  }

  // ---------- technician ----------
  const tech = new THREE.Group(); scene.add(tech);
  const vest = new THREE.MeshStandardMaterial({ color: 0xff7a00, emissive: 0x401800, roughness: .6 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc58c62, roughness: .8 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: .8 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .42, 6, 12), vest); torso.position.y = 1.18; tech.add(torso);
  const reflect = new THREE.Mesh(new THREE.TorusGeometry(.172, .015, 6, 24), new THREE.MeshBasicMaterial({ color: 0xe9ffff })); reflect.rotation.x = Math.PI / 2; reflect.position.y = 1.12; tech.add(reflect);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 12), skin); head.position.y = 1.62; tech.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: CYAN, emissive: 0x004450, roughness: .3 })); helmet.position.y = 1.66; tech.add(helmet);
  const legs = [-1, 1].map(s => { const l = new THREE.Mesh(new THREE.CapsuleGeometry(.065, .62, 4, 8), pants); l.geometry.translate(0, -.38, 0); l.position.set(s * .08, .82, 0); tech.add(l); return l; });
  const arms = [-1, 1].map(s => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(.05, .45, 4, 8), vest); a.geometry.translate(0, -.26, 0); a.position.set(s * .23, 1.42, 0); tech.add(a); return a; });
  tech.traverse(o => { if (o.isMesh) o.castShadow = true; });
  tech.position.set(-CORRIDOR, 0, 3.2);
  const techEl = document.createElement('div'); techEl.className = 'rlabel tech'; techEl.innerHTML = '<b>Technician</b><span>on shift</span>';
  const techLabel = new CSS2DObject(techEl); techLabel.position.y = 2.05; tech.add(techLabel);
  let walk = null, work = 0;

  const spot = {
    front: id => { const o = rackById(id); return new THREE.Vector3(o.x - .45, 0, o.s * (FRONT_Z - .36)); },
    back: id => { const o = rackById(id); return new THREE.Vector3(o.x - .32, 0, o.s * (BACK_Z + .42)); },
    crac: id => { const o = C.find(c => c.c.id === id); return new THREE.Vector3(o.sx * (CRAC_X - .85), 0, .9); },
    ups: () => new THREE.Vector3(1.6, 0, -2.6),
    door: () => new THREE.Vector3(-CORRIDOR, 0, 3.2),
    goods: () => new THREE.Vector3(-CORRIDOR, 0, 2.6),
  };
  function techTo(target) {
    const p = tech.position.clone(), pts = [];
    const aisle = z => (Math.abs(z) < FRONT_Z ? 0 : z < 0 ? -1 : 1);
    const inRows = v => Math.abs(v.x) < PITCH * 2 + .1;
    if (aisle(p.z) !== aisle(target.z) || !inRows(p) || !inRows(target)) {
      const cx = (p.x + target.x) <= 0 ? -CORRIDOR : CORRIDOR;
      if (inRows(p) || Math.abs(p.x - cx) > .05) pts.push(new THREE.Vector3(cx, 0, p.z));
      pts.push(new THREE.Vector3(cx, 0, target.z));
    }
    pts.push(target.clone());
    return new Promise(res => { walk = { pts, res, speed: 1.5 }; });
  }
  function faceRack(id, back) { const o = rackById(id); const tgt = new THREE.Vector3(o.x, 0, o.s * (back ? BACK_Z : FRONT_Z)); tech.lookAt(tgt.x, 0, tgt.z); }

  // ---------- camera fly ----------
  let fly = null;
  function flyTo(pos, tgt, ms = 1100) {
    fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, t: 0, d: ms / 1000 };
  }
  const narrowView = () => container.clientWidth < 700;
  const VIEWS = {
    overview: () => flyTo(new THREE.Vector3(narrowView() ? 6.6 : 5.6, narrowView() ? 10.5 : 7.6, narrowView() ? 8.0 : 6.0), new THREE.Vector3(0, .4, 0)),
    cold: () => flyTo(new THREE.Vector3(-2.6, 1.55, 0), new THREE.Vector3(1.2, 1.0, 0)),
    hot: () => flyTo(new THREE.Vector3(-3.0, 2.2, -3.0), new THREE.Vector3(.5, 1.0, -1.9)),
    top: () => flyTo(new THREE.Vector3(0, 10.5, .01), new THREE.Vector3(0, 0, 0)),
    power: () => flyTo(new THREE.Vector3(3.6, 2.4, -.6), new THREE.Vector3(2.4, 1.0, -3.3)),
  };
  function focusFront(id) { const o = rackById(id); flyTo(narrowView() ? new THREE.Vector3(o.x + .6, 3.9, -o.s * .2) : new THREE.Vector3(o.x + .9, 2.85, -o.s * .3), new THREE.Vector3(o.x - .05, 1.0, o.s * FRONT_Z)); }
  function focusBack(id) { const o = rackById(id); flyTo(new THREE.Vector3(o.x + 1.3, 2.3, o.s * (BACK_Z + 1.6)), new THREE.Vector3(o.x - .1, 1.0, o.s * BACK_Z)); }

  // ---------- selection ----------
  let selected = null;
  const selRing = new THREE.Mesh(new THREE.RingGeometry(.48, .52, 48), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: .9, side: THREE.DoubleSide }));
  selRing.rotation.x = -Math.PI / 2; selRing.position.y = .01; selRing.visible = false; scene.add(selRing);
  function select(id) {
    selected = id; const o = rackById(id); if (!o) { selRing.visible = false; return; }
    selRing.visible = true; selRing.position.x = o.x; selRing.position.z = o.s * (FRONT_Z + RD / 2);
    R.forEach(x => x.el.classList.toggle('sel', x.r.id === id));
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const b = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit) opts.onSelect?.(hit.object === servers ? sim.racks[Math.floor(hit.instanceId / SERVERS)].id : hit.object.userData.rack);
  });

  // ---------- animations used by technician tickets ----------
  let installed = null;
  async function drawTube(parent, pts, color, r, ms) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .3);
    const geo = new THREE.TubeGeometry(curve, 80, r, 6, false);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .5, emissive: color, emissiveIntensity: .25 }));
    parent.add(mesh); const total = geo.index.count; geo.setDrawRange(0, 0);
    await tween(ms, t => geo.setDrawRange(0, Math.floor(total * ease(t))));
    return mesh;
  }
  function tags(parent, at) { at.forEach(p => { const m = new THREE.Mesh(new THREE.BoxGeometry(.03, .018, .004), new THREE.MeshBasicMaterial({ color: 0xffffff })); m.position.copy(p).add(new THREE.Vector3(0, -.025, .02)); parent.add(m); }); }
  const tweens = [];
  function tween(ms, fn) { return new Promise(res => tweens.push({ t: 0, d: ms / 1000, fn, res })); }
  const anim = {
    walkTo: techTo, faceRack, spot,
    async door(id, open) { const o = rackById(id); const a = o.doorT, b = open ? 1 : 0; await tween(700, t => { o.doorT = lerp(a, b, ease(t)); }); },
    async work(ms = 1200) { work = 1; await sleep(ms); work = 0; },
    async fitBlank() {
      blank.visible = true; const z0 = RD / 2 + .35, z1 = RD / 2 - .02;
      await tween(900, t => { blank.position.z = lerp(z0, z1, ease(t)); });
    },
    async disk(id, slot) {
      const o = rackById(id); const y = SLOT0 + slot * U_H + U_H / 2;
      const d = new THREE.Mesh(new THREE.BoxGeometry(.09, .025, .18), new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: .7, roughness: .3, emissive: 0x442200 }));
      d.position.set(.12, y - .03, RD / 2 - .07); o.g.add(d);
      await tween(800, t => { d.position.z = RD / 2 - .07 + ease(t) * .22; });
      d.material.emissive.setHex(0x003322); await sleep(500);
      await tween(800, t => { d.position.z = RD / 2 + .15 - ease(t) * .22; });
      o.g.remove(d);
      ledState.filter(l => l.ri === R.indexOf(o) && l.s === slot).forEach(l => (l.fault = false));
    },
    setFault(id, slot, on) { const ri = R.indexOf(rackById(id)); ledState.filter(l => l.ri === ri && l.s === slot).forEach(l => (l.fault = on)); },
    async cable(fromId, toId) {
      const a = rackById(fromId), b = rackById(toId);
      const pa = new THREE.Vector3(a.x, RH - .05, a.s * (FRONT_Z + .2)), pb = new THREE.Vector3(b.x, RH - .05, b.s * (FRONT_Z + .2));
      const tx = -PITCH * 2 - .1;
      const curve = new THREE.CatmullRomCurve3([pa, new THREE.Vector3(a.x, trayY + .04, pa.z), new THREE.Vector3(tx, trayY + .04, a.s * (FRONT_Z + .25)), new THREE.Vector3(tx, trayY + .04, b.s * (FRONT_Z + .25)), new THREE.Vector3(b.x, trayY + .04, pb.z), pb], false, 'catmullrom', .1);
      const geo = new THREE.TubeGeometry(curve, 160, .012, 6, false);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe14d })); scene.add(mesh);
      const total = geo.index.count; geo.setDrawRange(0, 0);
      await tween(2200, t => geo.setDrawRange(0, Math.floor(total * ease(t))));
      return mesh;
    },
    async swapPdu(id, feed) {
      const o = rackById(id), p = o.pdus[feed === 'A' ? 0 : 1];
      p.led.material.color.setHex(0x333333);
      await tween(900, t => { p.group.position.z = p.home.z - ease(t) * .5; p.group.position.y = p.home.y - ease(t) * .2; });
      await sleep(350);
      await tween(900, t => { p.group.position.z = p.home.z - .5 + ease(t) * .5; p.group.position.y = p.home.y - .2 + ease(t) * .2; });
    },
    async installServer() {
      const g = r07.g;
      await tween(700, t => { blank7.position.z = RD / 2 - .02 + ease(t) * .45; blank7.material.opacity = 1; }); blank7.visible = false;
      const rails = [-1, 1].map(sx => { const m = new THREE.Mesh(new THREE.BoxGeometry(.02, .03, RD - .1), M.rackEdge); m.position.set(sx * (RW / 2 - .04), newY - U_H / 2 + .02, 0); m.scale.z = .01; g.add(m); return m; });
      await tween(800, t => rails.forEach(m => (m.scale.z = Math.max(.01, ease(t)))));
      const srv = new THREE.Mesh(new THREE.BoxGeometry(RW - .06, U_H - .02, .7), M.server); srv.castShadow = true;
      const face = new THREE.Mesh(new THREE.BoxGeometry(RW - .1, .012, .005), new THREE.MeshBasicMaterial({ color: 0x1f6f86 })); face.position.set(0, U_H / 2 - .03, .351); srv.add(face);
      const l1 = new THREE.Mesh(ledGeo, new THREE.MeshBasicMaterial({ color: 0x333333 })); l1.position.set(-RW / 2 + .09, 0, .355); srv.add(l1);
      const l2 = l1.clone(); l2.material = l1.material.clone(); l2.position.x += .05; srv.add(l2);
      srv.userData.leds = [l1, l2]; installed = srv;
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(FP_W, FP_H), new THREE.MeshBasicMaterial({ map: srvTex })); fp.position.z = .3531; srv.add(fp);
      const hands = [-1, 1].map(sx => { const h = makeHand(0x333333); h.children.slice(-2).forEach(m => (m.visible = false)); h.rotation.set(0, sx * Math.PI / 2, sx * Math.PI / 2); h.position.set(sx * (RW / 2 - .01), 0, .2); srv.add(h); return h; });
      const zEnd = RD / 2 - .04 - .35, zStart = zEnd + .9;
      srv.position.set(0, newY, zStart); g.add(srv);
      await tween(1600, t => { srv.position.z = lerp(zStart, zEnd, ease(t)); });
      hands.forEach(h => srv.remove(h));
    },
    // hand carries a plug along a cable route, cable draws behind it, camera follows like a video
    async handCable({ rackId = NEW_RACK, pts, color, kind, from, to, back = false, ms = 2600 }) {
      const o = rackById(rackId), g = o.g, dir = back ? -1 : 1; // dir: which way the ports face (local z)
      const hand = makeHand(color, kind); if (back) hand.rotation.y = Math.PI; g.add(hand);
      const wdir = frontDir(o).multiplyScalar(dir);
      const side = new THREE.Vector3(wdir.z, 0, -wdir.x);
      follow = { obj: hand, off: wdir.clone().multiplyScalar(.42).add(new THREE.Vector3(0, .16, 0)).add(side.multiplyScalar(.16)) };
      const c1 = from ? callout(g, pts[0], from) : null;
      // 1) plug into the source port
      const p0 = pts[0].clone();
      if (from) { await tween(700, t => hand.position.copy(p0).add(new THREE.Vector3(0, 0, dir * (.08 - ease(t) * .075)))); await sleep(250); }
      // 2) carry the cable along its route
      const curve = new THREE.CatmullRomCurve3(pts.map((p, i) => (i === pts.length - 1 ? p.clone().add(new THREE.Vector3(0, 0, dir * .07)) : p)), false, 'catmullrom', .3);
      const geo = new THREE.TubeGeometry(curve, 120, kind === 'c13' ? .008 : .0055, 6, false);
      const cable = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .45, emissive: color, emissiveIntensity: .25 })); g.add(cable);
      const total = geo.index.count; geo.setDrawRange(0, 0);
      const c2 = callout(g, pts[pts.length - 1], to);
      await tween(ms, t => { const k = ease(t); hand.position.copy(curve.getPoint(k)); geo.setDrawRange(0, Math.floor(total * k)); });
      // 3) push it home: click
      const pe = pts[pts.length - 1];
      await tween(600, t => hand.position.copy(pe).add(new THREE.Vector3(0, 0, dir * (.07 - ease(t) * .065))));
      c2.element.classList.add('done'); c2.element.querySelector('b').textContent = to + ' ✓';
      const led = new THREE.Mesh(new THREE.BoxGeometry(.01, .008, .004), new THREE.MeshBasicMaterial({ color: 0x2bff88 })); led.position.copy(pe).add(new THREE.Vector3(.016, .022, dir * .004)); g.add(led);
      await sleep(700);
      await tween(450, t => hand.position.copy(pe).add(new THREE.Vector3(0, ease(t) * .05, dir * (.005 + ease(t) * .2))));
      g.remove(hand); follow = null; void c1;
      return cable;
    },
    async cords() {
      const y = newY, z = -RD / 2 - .012;
      // PSU inlets on the server's rear
      const g = r07.g;
      [-.12, .12].forEach((x, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.05, .04, .01), new THREE.MeshStandardMaterial({ color: 0x111418 })); m.position.set(x, y, z); g.add(m); });
      for (const [k, col, x] of [[0, 0xff2f4f, -.12], [1, 0x2f7bff, .12]]) {
        const px = (k ? 1 : -1) * (RW / 2 - .05), outlet = new THREE.Vector3(px, y - .25, -RD / 2 - .053);
        const ol = new THREE.Mesh(new THREE.BoxGeometry(.03, .02, .006), new THREE.MeshStandardMaterial({ color: 0x05070b })); ol.position.copy(outlet); g.add(ol);
        await this.handCable({ pts: [new THREE.Vector3(x, y, z - .012), new THREE.Vector3(x * 1.3, y - .06, z - .12), new THREE.Vector3(px * .9, y - .2, -RD / 2 - .14), outlet.clone()], color: col, kind: 'c13', from: 'PSU' + (k + 1), to: 'PDU ' + (k ? 'B' : 'A') + ' outlet 7', back: true, ms: 2000 });
      }
      installed?.userData.leds.forEach((l, i) => l.material.color.setHex(i ? 0x00f0ff : 0x2bff88));
      await sleep(600); clearCallouts();
    },
    async patch() {
      const s0 = nicPort('NIC1'), d = swPort(12), mx = RW / 2 - .03;
      const pts = [s0, s0.clone().add(new THREE.Vector3(.04, .03, .07)), new THREE.Vector3(mx, newY + .12, RD / 2 + .07), new THREE.Vector3(mx, torY - .1, RD / 2 + .07), d.clone().add(new THREE.Vector3(.05, -.02, .06)), d];
      await this.handCable({ pts, color: 0x3d8bff, kind: 'rj45', from: 'Server NIC1', to: 'Switch port 12' });
      tags(r07.g, [s0, d]); await sleep(500); clearCallouts();
    },
    async uplink() {
      const s0 = swPort(25);
      const pts = [s0, s0.clone().add(new THREE.Vector3(.02, .05, .07)), new THREE.Vector3(.2, RH + .03, RD / 2 + .04), new THREE.Vector3(.12, trayY - .03, .34), new THREE.Vector3(-.5, trayY + .03, .3)];
      await this.handCable({ pts: pts.slice().reverse(), color: 0xffe14d, kind: 'lc', from: null, to: 'SFP+ port 25 (uplink)', ms: 2600 });
      tags(r07.g, [s0]); await sleep(500); clearCallouts();
    },
    async velcro() {
      const g = r07.g;
      for (let i = 0; i < 4; i++) {
        const v = new THREE.Mesh(new THREE.TorusGeometry(.02, .006, 6, 14), new THREE.MeshBasicMaterial({ color: 0x111111 }));
        v.position.set(RW / 2 - .02, newY + .15 + i * .2, RD / 2 + .06); v.rotation.x = Math.PI / 2; v.scale.setScalar(.01); g.add(v);
        await tween(220, t => v.scale.setScalar(Math.max(.01, ease(t))));
      }
    },
    pduLed(id, feed, on) { const o = rackById(id); o.pdus[feed === 'A' ? 0 : 1].led.material.color.setHex(on ? 0x2bff88 : 0x333333); },
    focusFront, focusBack, view: v => VIEWS[v]?.(),
    techLabel: txt => { techEl.querySelector('span').textContent = txt; },
  };

  // ---------- per-frame update ----------
  const clock = new THREE.Clock();
  let tour = null;
  function setTour(on) { tour = on ? { a: 0 } : null; }
  const tmpCol = new THREE.Color();
  function frame() {
    const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime;
    if (follow && !fly) {
      follow.obj.getWorldPosition(tmpV);
      const k = 1 - Math.exp(-dt * 5);
      controls.target.lerp(tmpV, k); camera.position.lerp(tmpV.clone().add(follow.off), k);
    } else if (fly) {
      fly.t += dt / fly.d; const k = ease(Math.min(1, fly.t));
      camera.position.lerpVectors(fly.p0, fly.p1, k); controls.target.lerpVectors(fly.t0, fly.t1, k);
      if (fly.t >= 1) fly = null;
    } else if (tour) {
      tour.a += dt * .12; const rad = 7.6;
      camera.position.set(Math.cos(tour.a) * rad, 3.4 + Math.sin(tour.a * .7) * 1.2, Math.sin(tour.a) * rad);
      controls.target.set(0, .8, 0);
    }
    controls.update();
    for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt / w.d; w.fn(Math.min(1, w.t)); if (w.t >= 1) { tweens.splice(i, 1); w.res(); } }

    // flow strength from CRAC fans and UPS state
    const live = sim.cracs.filter(c => !c.failed);
    const fan = live.reduce((a, c) => a + c.fan, 0) / 120;
    flow.speed = sim.ups.mode === 'battery' ? .45 : Math.max(.35, Math.min(1.3, fan + .2));
    flow.cold = live.length ? (sim.ups.mode === 'battery' ? .15 : .9) : .05;
    flow.supply = live.length ? live.reduce((a, c) => a + c.supply, 0) / live.length : 26;
    updateParticles(dt);

    // racks
    const worst = id => { let w = null; for (const a of sim.alerts.values()) if (a.rack === id) { if (a.sev === 'crit') return 'crit'; w = 'warn'; } return w; };
    R.forEach(o => {
      const r = o.r;
      tempColor(r.inlet, o.glowF.material.color); o.glowF.material.opacity = .05 + Math.max(0, r.inlet - 22) * .025;
      tempColor(r.outlet - 9, o.glowB.material.color); o.glowB.material.opacity = .12 + Math.max(0, r.outlet - 30) * .02;
      o.hinge.rotation.y = -o.doorT * 1.75;
      const w = worst(r.id), pulse = .5 + .5 * Math.sin(t * (w === 'crit' ? 9 : 5));
      o.beacon.material.color.setHex(w === 'crit' ? 0xff1f3d : w === 'warn' ? 0xffb000 : 0x1b3a2a).multiplyScalar(w ? .4 + .6 * pulse : 1);
      for (const [pos, m] of Object.entries(o.probes)) {
        const s = r.sensors[pos], fresh = s && Date.now() - s.at < 30000;
        m.material.color.setHex(fresh ? 0xff2bd6 : CYAN); m.scale.setScalar(fresh ? 1.3 + .4 * Math.sin(t * 6) : 1);
      }
      o.pdus[0].led.visible = !r.feedAOff || Math.sin(t * 8) > 0;
    });
    // LEDs: blinking activity, amber fault
    for (let i = 0; i < ledState.length; i++) {
      const l = ledState[i];
      if (l.fault && l.k === 1) tmpCol.setHex(Math.sin(t * 10) > 0 ? 0xffa000 : 0x331a00);
      else if (l.k === 0) tmpCol.setHex(0x2bff88).multiplyScalar(.6 + .4 * Math.sin(t * 2 + l.phase));
      else tmpCol.setHex(0x00f0ff).multiplyScalar(Math.sin(t * (7 + l.phase) + l.phase * 3) > .3 ? 1 : .15);
      leds.setColorAt(i, tmpCol);
    }
    leds.instanceColor.needsUpdate = true;
    // CRACs
    C.forEach(o => {
      const spin = o.c.failed ? 0 : o.c.fan / 100 * 14;
      o.fans.forEach(f => (f.rotation.z += spin * dt * (o.sx)));
      o.panel.material.color.setHex(o.c.failed ? (Math.sin(t * 8) > 0 ? 0xff1f3d : 0x330008) : 0x2bff88);
    });
    // UPS screen
    upsLeds[0].material.color.setHex(sim.ups.mode === 'battery' ? (Math.sin(t * 7) > 0 ? 0xffb000 : 0x332400) : sim.ups.mode === 'generator' ? 0xffd84d : 0x2bff88);
    for (let i = 1; i < 5; i++) upsLeds[i].material.color.setHex(sim.ups.batt / 25 >= i - .5 ? 0x0a4a40 : 0x200810);

    // technician walking
    if (walk) {
      const tgt = walk.pts[0], d = tgt.clone().sub(tech.position); d.y = 0;
      const step = walk.speed * dt;
      if (d.length() <= step) { tech.position.copy(tgt); walk.pts.shift(); if (!walk.pts.length) { const r = walk.res; walk = null; r(); } }
      else { d.setLength(step); tech.position.add(d); tech.rotation.y = Math.atan2(d.x, d.z); }
      const sw = Math.sin(t * 9) * .5; legs[0].rotation.x = sw; legs[1].rotation.x = -sw; arms[0].rotation.x = -sw * .8; arms[1].rotation.x = sw * .8;
      tech.position.y = Math.abs(Math.sin(t * 9)) * .03;
    } else {
      legs.forEach(l => (l.rotation.x *= .8));
      arms[0].rotation.x = work ? -1.2 + Math.sin(t * 8) * .25 : arms[0].rotation.x * .85;
      arms[1].rotation.x = work ? -1.1 + Math.cos(t * 8) * .25 : arms[1].rotation.x * .85;
      tech.position.y = 0;
    }
    tech.getWorldPosition(tmpV); tmpV.y += 1.1; tech.visible = camera.position.distanceTo(tmpV) > 1.5 || !!tour;
    if (selRing.visible) selRing.material.opacity = .55 + .35 * Math.sin(t * 3);

    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  }

  // labels are refreshed on each sim tick, not each frame
  function refreshLabels() {
    R.forEach(o => {
      const r = o.r; o.el.querySelector('span').textContent = r.inlet.toFixed(1) + '°';
      o.el.classList.toggle('live', r.live);
      const w = [...sim.alerts.values()].filter(a => a.rack === r.id);
      o.el.dataset.sev = w.some(a => a.sev === 'crit') ? 'crit' : w.length ? 'warn' : '';
    });
    C.forEach(o => { o.el.querySelector('span').textContent = o.c.failed ? 'FAILED' : 'supply ' + o.c.supply.toFixed(1) + '° · fan ' + o.c.fan.toFixed(0) + '%'; o.el.dataset.sev = o.c.failed ? 'crit' : ''; });
    upsEl.querySelector('span').textContent = (sim.ups.mode === 'online' ? 'Online' : sim.ups.mode === 'battery' ? 'ON BATTERY' : 'On generator') + ' · ' + sim.ups.batt.toFixed(0) + '%';
    upsEl.dataset.sev = sim.ups.mode === 'battery' ? 'crit' : sim.ups.mode === 'generator' ? 'warn' : '';
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h); labelRenderer.setSize(w, h);
    if (w < 700 && !fly) { camera.fov = 58; camera.updateProjectionMatrix(); }
  }
  window.addEventListener('resize', resize); resize();
  if (container.clientWidth < 700) camera.position.set(6.6, 10.5, 8.0);

  renderer.setAnimationLoop(frame);
  return { select, refreshLabels, anim, views: VIEWS, setTour, focusFront, focusBack, renderer, get selected() { return selected; } };
}
