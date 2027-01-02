# CycleForge SCADA Simulator

An interactive, browser-based educational simulator of a combined-cycle power plant control room.

**Live demo:** https://ahmed-deb.github.io/cycleforge-simulator/


## Features
- Process flow diagram with animated air, gas, steam, water and power streams
- P&ID views for the main equipment
- Operator mode: start-up from cold
- Generator synchronisation checks
- Trips, fault injection and an alarm journal
- Live gauges and trends

## Selected limits
| Condition | Result |
| --- | --- |
| Grid frequency below 47.5 Hz or above 51.5 Hz | GT and ST trip |
| Condenser pressure above 50 kPa | ST trip (ignored during cold start until the ST is loading) |
| A drum level below -300 mm | GT and ST trip |
| Sync window | \|Δf\| ≤ 0.1 Hz, \|ΔV\| ≤ 5 %, \|φ\| ≤ 10° |

## Model limitations
This is a simplified model for learning. It is not validated against a real plant and must not be used for design or operator qualification.

## Built with
JavaScript, SVG, CSS, ECharts, GSAP and Vite.

## Run locally
```bash
npm install
npm run dev
```

## License
This project is licensed under the GNU General Public License v3.0 or later (GPL-3.0-or-later). See [LICENSE](./LICENSE) for the full text.
