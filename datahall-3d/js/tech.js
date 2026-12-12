// Technician shift: tickets play out in 3D. Each step asks one decision;
// the technician then performs the correct action on the data hall model.

export const TICKETS = [
  {
    id: 'INC-4102', pri: 'P2', sla: 240, title: 'Hot spot on R02', kind: 'Incident',
    brief: 'Monitoring raised an inlet temperature alarm on rack R02. Find the cause and fix it.',
    steps: [
      { go: a => a.walkTo(a.spot.front('R02')).then(() => { a.faceRack('R02'); a.focusFront('R02'); }),
        q: 'You are at the front of R02 in the cold aisle. First action?',
        opts: [
          { t: 'Confirm the inlet with a handheld at the top, middle and bottom of the rack front', ok: true, cat: 'accuracy' },
          { t: 'Turn the CRAC setpoint down by 3 °C to cool the room', ok: false, cat: 'accuracy', why: 'Changing the whole room masks the root cause and wastes energy. Confirm the reading first.' },
        ], after: a => a.work(1400) },
      { go: a => a.door('R02', true),
        q: 'With the door open you see an empty 2U gap in the middle of the rack. What next?',
        opts: [
          { t: 'Fit blanking panels in the gap, following site procedure', ok: true, cat: 'accuracy' },
          { t: 'Leave it open, gaps help the servers breathe', ok: false, cat: 'accuracy', why: 'Open U spaces let hot exhaust flow back to the server inlets. That recirculation is the hot spot.' },
        ], after: async (a, sim) => { await a.work(600); await a.fitBlank(); sim.racks[1].recirc = 0; sim.racks[1].fixed = true; sim.addLog('ok', 'Blanking panels fitted on R02. Recirculation stopped.'); await a.door('R02', false); } },
      { q: 'Watch the orange recirculation stop. When do you close the ticket?',
        opts: [
          { t: 'After rechecking the inlet in 10 minutes and logging the readings', ok: true, cat: 'accuracy' },
          { t: 'Right away, the panel is fitted', ok: false, cat: 'accuracy', why: 'Always verify the fix worked and record before/after readings in the ticket.' },
        ] },
    ],
  },
  {
    id: 'REQ-2231', pri: 'P3', sla: 300, title: 'Smart hands: replace failed disk in R03', kind: 'Remote hands',
    brief: 'Customer requests a hot-swap of a failed drive in their server in R03, slot U14. A replacement drive is in the goods-in cage.',
    setup: a => a.setFault('R03', 7, true),
    steps: [
      { go: a => a.walkTo(a.spot.front('R03')).then(() => { a.faceRack('R03'); a.focusFront('R03'); }),
        q: 'Before you touch the customer\'s equipment?',
        opts: [
          { t: 'Verify the ticket, the customer\'s authorisation and the server serial number', ok: true, cat: 'safety' },
          { t: 'Go by the rack position in the email', ok: false, cat: 'safety', why: 'Working on the wrong server can take down a customer. Always match serial and authorisation.' },
        ] },
      { q: 'Electrostatic discharge protection?',
        opts: [
          { t: 'Put on a grounded ESD wrist strap', ok: true, cat: 'safety' },
          { t: 'Not needed, drives are hot-swappable', ok: false, cat: 'safety', why: 'Hot-swap is about power, not static. ESD can still damage the drive and backplane.' },
        ], after: a => a.work(900) },
      { go: a => a.door('R03', true),
        q: 'Which drive do you pull?',
        opts: [
          { t: 'The one with the blinking amber fault LED, after matching slot and serial to the ticket', ok: true, cat: 'accuracy' },
          { t: 'Bay 0, failed drives are usually the first one', ok: false, cat: 'accuracy', why: 'Pulling a healthy drive from a degraded RAID array can destroy the customer\'s data.' },
        ], after: a => a.disk('R03', 7) },
      { q: 'New drive is in. What next?',
        opts: [
          { t: 'Ask the customer to confirm the RAID rebuild started, then close the door and update the ticket', ok: true, cat: 'accuracy' },
          { t: 'Power-cycle the server so it detects the drive', ok: false, cat: 'safety', why: 'Never power-cycle customer equipment without explicit permission. Hot-swap drives are detected live.' },
        ], after: a => a.door('R03', false) },
    ],
  },
  {
    id: 'CHG-5517', pri: 'P3', sla: 360, title: 'Fibre cross-connect R02 to R06', kind: 'Change',
    brief: 'Install a single-mode LC duplex cross-connect from the R02 patch panel port 12 to R06 port 4.',
    steps: [
      { go: a => a.walkTo(a.spot.front('R02')).then(() => a.faceRack('R02')),
        q: 'Before patching?',
        opts: [
          { t: 'Check the work order: both ports, fibre type and circuit ID', ok: true, cat: 'accuracy' },
          { t: 'Grab whichever patch cord is long enough', ok: false, cat: 'accuracy', why: 'Single-mode and multi-mode fibre are not interchangeable. Wrong cord, no link.' },
        ] },
      { q: 'The connector ends?',
        opts: [
          { t: 'Inspect with a fibre scope and clean both ends', ok: true, cat: 'accuracy' },
          { t: 'Blow on them to remove dust', ok: false, cat: 'accuracy', why: 'Breath adds moisture and oil. Dirty ends are the top cause of fibre faults.' },
        ], after: async a => { a.view('overview'); await a.work(800); await a.cable('R02', 'R06'); } },
      { go: a => a.walkTo(a.spot.front('R06')).then(() => a.faceRack('R06')),
        q: 'The cable is routed through the overhead tray. Labels?',
        opts: [
          { t: 'Label both ends with the circuit ID', ok: true, cat: 'accuracy' },
          { t: 'Skip labels, the ports are in the ticket', ok: false, cat: 'accuracy', why: 'Unlabelled cables cause outages during later work. Label both ends every time.' },
        ], after: a => a.work(900) },
      { q: 'How do you hand it over?',
        opts: [
          { t: 'Light-level test, then the customer confirms the link is up', ok: true, cat: 'accuracy' },
          { t: 'Close the ticket, it was plugged in correctly', ok: false, cat: 'accuracy', why: 'Test and get confirmation before closing. A failed link found later costs far more.' },
        ] },
    ],
  },
  {
    id: 'CHG-5520', pri: 'P2', sla: 420, title: 'Replace PDU A on R04 (MOP)', kind: 'Change',
    brief: 'Rack PDU A on R04 has a failing outlet bank. Replace it under the approved method of procedure (MOP) without dropping any server.',
    steps: [
      { go: a => a.walkTo(a.spot.back('R04')).then(() => { a.faceRack('R04', true); a.focusBack('R04'); }),
        q: 'You are behind R04 in the hot aisle. Before starting?',
        opts: [
          { t: 'Confirm the MOP is approved, the change window is open and every device is dual-corded', ok: true, cat: 'safety' },
          { t: 'Start now, it\'s only a power strip', ok: false, cat: 'safety', why: 'A single-corded device on PDU A would go down. The MOP and checks exist for this.' },
        ] },
      { q: s => 'R04 draws ' + s.racks[3].kw.toFixed(1) + ' kW. One feed is rated 7.4 kW. Can feed B carry the rack alone?',
        opts: [
          { t: s => 'Yes: ' + (s.racks[3].kw / 7.4 * 100).toFixed(0) + '% of one feed, under the 80% limit', ok: true, cat: 'accuracy' },
          { t: 'Doesn\'t matter, the breaker will cope', ok: false, cat: 'safety', why: 'Above 80% of rating a single feed may trip and drop the whole rack.' },
        ] },
      { q: 'Removing PDU A?',
        opts: [
          { t: 'Switch off breaker A at the panel, verify it is dead, then unplug and swap', ok: true, cat: 'safety' },
          { t: 'Pull it while live, it\'s faster', ok: false, cat: 'safety', why: 'Never work on live power distribution. Isolate and verify dead first.' },
        ], after: async (a, sim) => { sim.racks[3].feedAOff = true; sim.addLog('info', 'CHG-5520: breaker A off for R04. Rack on feed B.'); await a.work(500); await a.swapPdu('R04', 'A'); } },
      { q: 'New PDU fitted. Finish the change?',
        opts: [
          { t: 'Power on A, check both feeds share the load, update records. Roll back if anything drops', ok: true, cat: 'accuracy' },
          { t: 'Leave feed A off until next week', ok: false, cat: 'safety', why: 'Running on one feed removes redundancy. Restore 2N before closing the change.' },
        ], after: async (a, sim) => { sim.racks[3].feedAOff = false; a.pduLed('R04', 'A', true); sim.addLog('ok', 'CHG-5520: feed A restored on R04. Both feeds sharing load.'); await a.work(600); } },
    ],
  },
];

export function createShift(sim, anim, ui) {
  const score = { safety: [0, 0], accuracy: [0, 0], done: [], slaMiss: 0 };
  let cur = null, busy = false;

  async function start(id) {
    if (busy || cur) return;
    const tk = TICKETS.find(t => t.id === id); if (!tk || score.done.includes(id)) return;
    cur = { tk, i: 0, t0: performance.now() };
    tk.setup?.(anim);
    anim.techLabel(tk.id);
    sim.addLog('info', 'Technician started ' + tk.id + ': ' + tk.title);
    ui.ticket(cur); await runStep();
  }
  async function runStep() {
    const st = cur.tk.steps[cur.i];
    busy = true; ui.step(cur, st, true);
    if (st.go) await st.go(anim, sim);
    busy = false; ui.step(cur, st, false);
  }
  async function answer(k) {
    if (busy || !cur) return;
    const st = cur.tk.steps[cur.i], o = st.opts[k];
    score[o.cat][1]++; if (o.ok) score[o.cat][0]++;
    busy = true;
    ui.feedback(o.ok, o.ok ? null : o.why);
    if (st.after) await st.after(anim, sim);
    else await new Promise(r => setTimeout(r, o.ok ? 500 : 900));
    busy = false;
    cur.i++;
    if (cur.i < cur.tk.steps.length) return runStep();
    const secs = (performance.now() - cur.t0) / 1000, miss = secs > cur.tk.sla;
    if (miss) score.slaMiss++;
    score.done.push(cur.tk.id);
    sim.addLog('ok', cur.tk.id + ' closed in ' + Math.round(secs) + ' s' + (miss ? ' (SLA missed)' : ''));
    const done = cur; cur = null;
    anim.techLabel('on shift');
    ui.closed(done, secs, miss, report());
    if (score.done.length === TICKETS.length) ui.shiftEnd(report());
  }
  const pct = ([a, b]) => (b ? Math.round(a / b * 100) : 100);
  const report = () => ({ safety: pct(score.safety), accuracy: pct(score.accuracy), done: score.done.length, total: TICKETS.length, slaMiss: score.slaMiss });
  return { start, answer, report, get active() { return cur; }, get busy() { return busy; }, isDone: id => score.done.includes(id) };
}
