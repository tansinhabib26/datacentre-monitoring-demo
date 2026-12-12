# Data centre technician shift simulator

An interactive, browser-based night shift for a data centre operations technician. You work a live ticket queue in a fictional data hall, make the calls a technician makes on the floor, and get scored on **safety**, **accuracy** and **SLA**, ending with an end-of-shift report and a handover note.

**Play it:** https://tansinhabib26.github.io/datacentre-monitoring-demo/technician-sim/

![A smart-hands ticket: finding the right server by serial number in a rack elevation](docs/screenshot.png)

## Why I built it

Monitoring screens show what a data hall is doing. This shows how I would *work* one: prioritising a queue, checking redundancy before touching power, following LOTO and MOPs, and writing tickets someone else can rely on. Every scenario is based on standard industry practice for colo and enterprise data centres.

## The shift

Eight tickets, five waiting at 19:00 and three that land as the night goes on:

| Ticket | Type | What it tests |
|---|---|---|
| VIS-1102 | Physical security | Unlisted vendor at reception: access approval, photo ID, badge and sign-in, escort, media control, no tailgating |
| INC-48211 | Smart hands | Disk swap: customer confirmation, ESD, finding the server by **serial, not label** in a clickable rack elevation, hot-swap, ticket notes, chain of custody for the failed drive |
| INC-48230 | Power and redundancy | "PSU failure" that is really a tripped PDU bank: A/B feed checks, root cause, 80% breaker rule, honest customer comms |
| INST-7731 | Rack and stack | Choosing a rack against power, contiguous U and weight budgets, two-person lift, A/B cabling, redundancy check, DCIM |
| XC-5520 | Fibre and cabling | OS2 vs OM4, port map discrepancy, inspect-clean-inspect, Tx/Rx polarity, labelling and light levels |
| ALM-9014 (P1) | Cooling | Hot spot over ASHRAE limits: verify, find recirculation (open containment, missing blanking panels, blocked tile), close on evidence |
| ALM-9031 (P1) | Critical power | Mains failure, UPS on battery: follow the EOP, escalate to the authorised person, know your single-corded loads, post-event floor walk |
| CHG-2291 | Change management | PDU replacement under a MOP: pre-checks catch a single-corded device, LOTO and test-before-touch, executing the rollback, closing the change honestly |

## Scoring

- **Safety** starts at 100 and drops for unsafe calls. A serious breach (operating switchgear without authorisation, skipping LOTO) is a *stop-work event* that caps the overall grade.
- **Accuracy**: each decision scores 2 for best practice, 1 for acceptable, 0 for wrong. Starting a lower-priority ticket while a higher one waits also costs points.
- **SLA**: each ticket has a response time from when it lands. Every action moves the shift clock, and wrong calls cost extra time.
- **Overall** = 40% safety + 35% accuracy + 25% SLA.

The end-of-shift report breaks accuracy down by skill, lists every ticket's response time, explains each mistake, and generates a handover note you can copy.

![End-of-shift report](docs/report.png)

## How it's built

One self-contained `index.html`: plain HTML, CSS and JavaScript, no build step and no dependencies apart from a Google Font. Scenarios are data (an array of tickets, each with steps and scored options), so adding a new ticket is a matter of writing it, not code. Progress is saved in the browser's local storage. Works on phones.

Run it locally by opening `index.html` in a browser.

## Related

- [dashboard/](../dashboard/): live data hall monitoring console with alarms, runbooks and fault drills
- [iot-sensor/](../iot-sensor/): ESP32 / Raspberry Pi MQTT rack sensor that feeds the dashboard

Site, customers, tickets and equipment are fictional. Always follow your own site's SOPs.
