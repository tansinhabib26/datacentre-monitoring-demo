// Practice mode: put the steps of real data centre procedures in the right order.
export const PROCEDURES = [
  { id: 'rack', title: 'Rack and stack a server', ticket: 'REQ-2240', steps: [
    ['Read the work order: rack, U position, weight and power draw', 'Everything starts from the work order.'],
    ['Check the rack elevation and PDU A/B headroom', 'Confirm the space and power exist before you lift anything.'],
    ['Wear safety shoes and gloves, clear the aisle', 'Make the work area safe before moving heavy kit.'],
    ['Remove the blanking panel at the target U', 'The space must be open before rails go in.'],
    ['Fit the rails at the right U and check they are level', 'Rails go in before the server, never after.'],
    ['Two-person lift onto the rails, slide in until it latches', 'Heavy kit is a two-person (or lift) job.'],
    ['Fit the retaining screws and check it slides freely', 'Secure it once it is on the rails.'],
    ['Power: cord 1 to PDU A, cord 2 to PDU B', 'Power comes after the server is mounted, one cord per feed.'],
    ['Power on and check the status LEDs', 'Only power on once both cords are in.'],
    ['Update DCIM with serial, asset tag and U position, then close with a photo', 'Records are always the last step.'],
  ] },
  { id: 'cabling', title: 'Structured cabling and patching', ticket: 'CHG-5531', steps: [
    ['Read the port map / cable schedule', 'Know where every cable goes before touching one.'],
    ['Pick the right cable type and length (Cat6A copper, OS2/OM4 fibre)', 'Choose the cable after reading the plan.'],
    ['Inspect and clean the fibre ends with a scope and cleaner', 'Clean fibre before it is connected.'],
    ['Connect copper: server NIC1 to the switch port in the port map', 'Patch copper after the plan and cable are ready.'],
    ['Connect the fibre uplink, keeping the bend radius', 'Fibre goes in after it is cleaned.'],
    ['Route cables through the vertical manager and overhead tray', 'Route once both ends are known.'],
    ['Secure with velcro, no tight zip ties', 'Dress cables after routing them.'],
    ['Label both ends with the port or circuit ID', 'Label before you walk away.'],
    ['Check link lights and get the network team to confirm port and VLAN', 'Test before closing.'],
    ['Update records and close the change', 'Records last.'],
  ] },
  { id: 'disk', title: 'Hot-swap a failed disk (smart hands)', ticket: 'REQ-2231', steps: [
    ['Verify the ticket, customer authorisation and server serial', 'Never touch customer kit without authorisation.'],
    ['Put on a grounded ESD wrist strap', 'ESD protection before handling components.'],
    ['Identify the drive by its amber fault LED and the slot in the ticket', 'Identify before you pull anything.'],
    ['Pull the failed drive', 'Only after it is positively identified.'],
    ['Insert the replacement drive', 'Replace after removing.'],
    ['Confirm with the customer that the RAID rebuild started', 'Verify the fix.'],
    ['Close the rack door and update the ticket', 'Close out last.'],
  ] },
  { id: 'xconnect', title: 'Fibre cross-connect', ticket: 'CHG-5517', steps: [
    ['Check the work order / LOA: both ports, fibre type, circuit ID', 'Plan first.'],
    ['Pick the right patch cord (single-mode LC duplex)', 'Match the fibre type in the order.'],
    ['Scope and clean both connector ends', 'Clean before connecting.'],
    ['Patch the A-side port', 'Start at one end.'],
    ['Route through the overhead tray', 'Route between the two ends.'],
    ['Patch the Z-side port', 'Finish at the other end.'],
    ['Label both ends with the circuit ID', 'Label before testing and leaving.'],
    ['Light-level test, then the customer confirms the link', 'Test and confirm before closing.'],
  ] },
  { id: 'pdu', title: 'Replace a rack PDU under a MOP', ticket: 'CHG-5520', steps: [
    ['Confirm the MOP is approved and the change window is open', 'No work outside an approved change.'],
    ['Confirm every device in the rack is dual-corded', 'Single-corded kit would drop.'],
    ['Check feed B alone can carry the rack (under 80% of rating)', 'Prove the other feed has headroom.'],
    ['Switch off breaker A at the panel and verify it is dead', 'Isolate before touching.'],
    ['Swap the PDU', 'Only once it is dead.'],
    ['Power feed A back on', 'Restore power after the swap.'],
    ['Verify both feeds share the load; roll back if anything drops', 'Verify before closing.'],
    ['Update records and close the change', 'Records last.'],
  ] },
  { id: 'hotspot', title: 'Respond to a hot spot alarm', ticket: 'INC-4102', steps: [
    ['Confirm with a handheld at the top, middle and bottom of the rack front', 'Confirm the alarm first.'],
    ['Check for missing blanking panels and open U spaces', 'Most common cause.'],
    ['Check floor tiles and containment doors', 'Then check the air path.'],
    ['Check the nearest CRAC is running normally', 'Then the cooling unit.'],
    ['Fit blanking panels / fix the air path', 'Fix once the cause is found.'],
    ['Recheck the inlet after 10 minutes and log readings', 'Verify and record.'],
  ] },
];

const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export function startPractice(id) {
  const p = PROCEDURES.find(x => x.id === id);
  const order = p.steps.map((s, i) => ({ i, t: s[0], why: s[1] }));
  let pool = shuffle(order); while (order.length > 2 && pool.every((s, k) => s.i === k)) pool = shuffle(order);
  return { p, pool, done: [], mistakes: 0, t0: performance.now(), last: null };
}

// returns 'ok' | 'wrong' | 'finished'
export function pick(state, i) {
  const next = state.done.length;
  if (i !== next) { state.mistakes++; state.last = { ok: false, hint: state.p.steps[next][1] }; return 'wrong'; }
  state.done.push(state.pool.find(s => s.i === i)); state.pool = state.pool.filter(s => s.i !== i);
  state.last = { ok: true };
  return state.pool.length ? 'ok' : 'finished';
}
