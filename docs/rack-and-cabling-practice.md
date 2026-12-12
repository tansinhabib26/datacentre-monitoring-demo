# Rack installation and cabling: hands-on practice plan

A practice plan for the physical side of a data centre technician job: rack and stack, structured cabling, power and fibre. Each exercise matches a procedure in the [Data Hall 3D](https://tansinhabib26.github.io/datacentre-monitoring-demo/datahall-3d/) demo. Do it in 3D first (Technician and Practice tabs), then with real kit.

## Kit for a home or lab bench

You don't need a full rack. A small wall-mount or open-frame rack (6U–12U) or a spare shelf will do.

| Item | Used for |
|---|---|
| Small 19" rack or open frame, cage nuts, M6 screws, cage nut tool | Rack units, mounting |
| An old 1U/2U server or any rack-mount device (switch, patch panel), with a rail kit if you can get one | Rack and stack |
| Unmanaged or managed switch | Patching, link lights |
| 24-port Cat6 patch panel, keystone jacks, punch-down tool | Structured cabling |
| Bulk Cat6 cable, RJ45 plugs, crimper, cable stripper, cable tester | Making and testing cables |
| Velcro straps, cable labels or a label maker | Dressing and labelling |
| ESD wrist strap and mat | Handling components |
| Optional: LC duplex fibre patch lead, fibre cleaning pen, a cheap inspection scope | Fibre handling |

Safety: wear safety shoes and gloves for lifting, use two people for anything heavy, and never open powered equipment or work on mains wiring. Only qualified electricians work on distribution boards.

## Exercises

### 1. Count rack units and fit cage nuts (15 min)
- Find U1 at the bottom. One U is 44.45 mm and has three holes; the U boundary is between the closely spaced holes.
- Fit four cage nuts for a 2U device at U10–U11 with the cage nut tool. Remove them again without damaging the rail.
- **Goal:** fit and remove a set in under 2 minutes, at the right U every time.

### 2. Rack and stack a device (20 min)
Follow the order from the Practice tab:
1. Read the work order: rack, U position, weight, power draw.
2. Check the rack elevation and the A/B power headroom.
3. Clear the aisle, wear PPE.
4. Remove the blanking panel at the target U.
5. Fit the rails level at the right U.
6. Two-person lift onto the rails, slide in until it latches.
7. Fit the retaining screws, check it slides freely.
8. Power cord 1 to PDU A, cord 2 to PDU B.
9. Power on, check the LEDs.
10. Record serial, asset tag and U position, take a photo.
- **Goal:** do it from memory, then say each step out loud as you go, as you would explain it in an interview.

### 3. Make and test a Cat6 patch lead (30 min)
- Strip about 25 mm of jacket, untwist as little as possible, order the pairs to **T568B**: white-orange, orange, white-green, blue, white-blue, green, white-brown, brown.
- Trim square, push the conductors to the end of the plug, crimp.
- Test with the tester: all 8 lights in order. Fix and repeat until 3 in a row pass.
- **Goal:** a passing cable in under 5 minutes.

### 4. Punch down a patch panel port (20 min)
- Terminate a cable onto a patch panel or keystone jack using the colour code printed on the jack (T568B).
- Keep the twists to within about 13 mm of the termination. Use the punch-down tool with the cutting side facing out.
- Test from the panel to a patch lead.

### 5. Patch to a port map (20 min)
Write a small port map, for example:

| From | To | Cable | Label |
|---|---|---|---|
| web-07 NIC1 | ToR switch port 12 | Cat6A 1 m blue | R07-U33-NIC1 / SW-P12 |
| web-07 iDRAC | Mgmt switch port 3 | Cat6A 1 m grey | R07-U33-MGMT / MSW-P3 |
| ToR switch SFP+ 25 | Overhead tray to MDA | OS2 LC duplex | R07-UPL1 |

- Patch exactly as the map says. Check the link light on both ends.
- Label both ends of every cable.
- **Goal:** someone else can check every cable against the map without asking you anything.

### 6. Dress the cables (15 min)
- Route through the vertical manager, never across server fronts or exhaust.
- Velcro, not tight zip ties. Leave a gentle bend, no kinks; for fibre keep the bend radius (as a rule of thumb, at least 10× the cable diameter).
- Leave just enough slack to pull a server out on its rails.

### 7. Fibre handling (15 min)
- Keep dust caps on until the moment you connect.
- Inspect, clean with the pen, inspect again, then connect. Never touch the ferrule, never blow on it.
- Learn the colours: yellow jacket = single-mode (OS2), aqua/violet = multi-mode (OM3/OM4).

### 8. Full timed drill (30 min)
Run exercises 2, 5 and 6 back to back with a timer, as a ticket: read the order, do it, test, record, close. Then do the same ticket in Data Hall 3D and compare your order with the Practice tab.

## Interview talking points
- Why both PSUs go to different feeds (2N redundancy, the 80% rule).
- Why blanking panels matter (hot air recirculation, inlet temperature).
- How you verify you have the right server before touching it (ticket, authorisation, serial, LEDs).
- Why labelling and DCIM records matter (wrong-server mistakes, faster incident response).
- How you handle fibre (inspect, clean, inspect, bend radius).
