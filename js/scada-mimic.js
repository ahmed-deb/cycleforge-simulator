// CycleForge PFD mimic and 5 interactive equipment P&ID modal diagrams.
// Preserves all node IDs, modal keys, and SCADA instrument tags with in-place DOM updates.

import { S, T, sim, cl, f, isSyncWindowOk } from './physics.js';

export const NODES = [
  ['filter', 'Air filters', 10, 30],
  ['chiller', 'Chiller / anti-ice', 120, 30],
  ['gt', 'Compressor', 230, 30],
  ['gt2', 'Combustor', 340, 30],
  ['gt3', 'GT expander', 450, 30],
  ['hrsg', 'HRSG', 620, 30],
  ['stack', 'Stack', 870, 30],
  ['st', 'Steam turbine', 620, 160],
  ['acc', 'ACC', 870, 160],
  ['tank', 'Condensate tank', 870, 260],
  ['da', 'Deaerator', 740, 260],
  ['fwp', 'Feedwater pumps', 620, 260],
  ['cw', 'Cooling water', 490, 260],
  ['gen', 'GT generator', 450, 160],
  ['gcb', 'GT breaker', 340, 160],
  ['gsu', 'GT step-up', 230, 160],
  ['gen2', 'ST generator', 450, 350],
  ['gcb2', 'ST breaker', 340, 350],
  ['gsu2', 'ST step-up', 230, 350],
  ['hv', '400 kV substation', 60, 260],
  ['uat', 'Aux transformers', 230, 430],
  ['mv', 'MV/LV switchgear', 370, 430],
  ['ups', 'UPS / DC battery', 510, 430]
];

export const PIPES = [
  ['air', 'M110 55H120M220 55H230'],
  ['air', 'M330 55H340'],
  ['gas', 'M440 55H450M550 55H620'],
  ['gas', 'M720 55H870'],
  ['steam', 'M670 80V160'],
  ['steam', 'M720 185H870'],
  ['water', 'M920 210V260'],
  ['water', 'M870 285H840'],
  ['water', 'M740 285H720'],
  ['water', 'M670 260V210H700V80'],
  ['elec', 'M500 80V160'],
  ['elec', 'M450 185H440M340 185H330'],
  ['elec', 'M230 185H110V260'],
  ['elec', 'M640 210V375H550'],
  ['elec', 'M450 375H440M340 375H330'],
  ['elec', 'M230 375H110V310'],
  ['elec', 'M280 210V430M330 455H370M470 455H510']
];

const po = (pts, cls = '') => `<polygon points="${pts}"${cls ? ` class="${cls}"` : ''}/>`;
const ci = (x, y, r, cls = '') => `<circle cx="${x}" cy="${y}" r="${r}"${cls ? ` class="${cls}"` : ''}/>`;
const rc = (x, y, w, h, r = 0, cls = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${cls ? ` class="${cls}"` : ''}/>`;
const pa = (d, cls = 'sym-detail') => `<path d="${d}" class="${cls}" fill="none"/>`;

const genSymbol = (rotorId) =>
  ci(50, 25, 24) +
  `<g id="${rotorId}" class="rotor">${pa('M50 8V42M33 25H67', 'sym-detail')}</g>` +
  `<path d="M36 25q7-11 14 0t14 0" fill="none" stroke="#4ade80" stroke-width="2" stroke-linecap="round"/>`;

const brkSymbol = (armId) =>
  rc(28, 5, 44, 40, 4) +
  `<circle cx="40" cy="25" r="3" fill="#e2e8f0" stroke="none"/>` +
  `<circle cx="60" cy="25" r="3" fill="#e2e8f0" stroke="none"/>` +
  `<line id="${armId}" class="breaker-arm" x1="40" y1="25" x2="60" y2="25" stroke="#4ade80" stroke-width="3" stroke-linecap="round"/>`;

const trfSymbol =
  ci(38, 25, 20) +
  ci(62, 25, 20) +
  `<circle cx="38" cy="25" r="20" fill="none" stroke="#4ade80" stroke-width="1.2" opacity="0.65"/>`;

const pumpSymbol = (rotorId) =>
  ci(50, 25, 22) +
  `<g id="${rotorId}" class="rotor"><path d="M38 11L66 25L38 39Z" fill="none" stroke="#2dd4bf" stroke-width="1.8" stroke-linejoin="round"/></g>`;

const box = rc(0, 0, 100, 50, 4);

const SYMBOLS = {
  filter: box + pa('M12 6l19 38l19-38l19 38l19-38'),
  chiller: box + pa('M10 25h15l8-14l12 28l12-28l12 28l8-14h13'),
  gt:
    po('0,0 100,12 100,38 0,50') +
    `<g id="rot-gt" class="rotor">${pa('M35 12V38M52 14V36M69 16V34')}</g>`,
  gt2:
    ci(50, 25, 24) +
    `<path id="flame-outer" d="M50 8q18 19 0 33q-18-14 0-33" fill="#f39c12" stroke="#fde68a" stroke-width="1" opacity="0.85"/>` +
    `<path id="flame-inner" d="M50 18q9 10 0 18q-9-8 0-18" fill="#fef08a" stroke="none" opacity="0.9"/>`,
  gt3:
    po('0,12 100,0 100,50 0,38') +
    `<g id="rot-gt3" class="rotor">${pa('M31 16V34M48 13V37M65 10V40')}</g>`,
  hrsg:
    box +
    `<rect id="duct-glow" x="4" y="4" width="10" height="42" rx="2" fill="#f39c12" opacity="0"/>` +
    pa('M22 6v38M38 6v38M54 6v38M70 6v38M86 6v38') +
    `<g id="mini-drums">` +
    [0, 1, 2]
      .map((i) => {
        const x = 18 + i * 24;
        return (
          `<rect x="${x}" y="30" width="16" height="14" rx="2" fill="#091118" stroke="#475569" stroke-width="1"/>` +
          `<rect id="mini-drum-${i}" x="${x + 1}" y="37" width="14" height="6" rx="1" fill="#1abc9c" opacity="0.85"/>`
        );
      })
      .join('') +
    `</g>`,
  stack:
    `<g id="stack-plume" opacity="0.45">` +
    `<ellipse cx="50" cy="-14" rx="14" ry="5" fill="#94a3b8" stroke="none" opacity="0.45"/>` +
    `<ellipse cx="58" cy="-24" rx="20" ry="6" fill="#cbd5e1" stroke="none" opacity="0.28"/>` +
    `</g>` +
    po('32,50 40,-2 60,-2 68,50') +
    `<rect x="38" y="-3" width="24" height="4" fill="#ef4444" stroke="none" opacity="0.7"/>`,
  st:
    po('0,17 30,8 30,42 0,33') +
    po('32,13 62,4 62,46 32,37') +
    po('64,9 100,0 100,50 64,41') +
    `<g id="rot-st" class="rotor">${pa('M16 14V36M47 10V40M82 6V44')}</g>`,
  acc:
    po('0,35 50,0 100,35') +
    `<g id="acc-fan-l" class="rotor">${ci(28, 44, 9)}<path d="M28 36V52M20 44H36" stroke="#2dd4bf" stroke-width="1.6"/></g>` +
    `<g id="acc-fan-r" class="rotor">${ci(72, 44, 9)}<path d="M72 36V52M64 44H80" stroke="#2dd4bf" stroke-width="1.6"/></g>`,
  tank:
    rc(0, 5, 100, 40, 18) +
    `<rect id="tank-level" x="10" y="24" width="80" height="16" rx="6" fill="#1abc9c" stroke="none" opacity="0.45"/>`,
  da:
    ci(50, 12, 12) +
    rc(0, 22, 100, 28, 14) +
    `<rect x="10" y="34" width="80" height="11" rx="4" fill="#1abc9c" stroke="none" opacity="0.4"/>`,
  fwp: pumpSymbol('rot-fwp'),
  cw: pumpSymbol('rot-cw'),
  gen: genSymbol('rot-gen'),
  gen2: genSymbol('rot-gen2'),
  gcb: brkSymbol('arm-gcb'),
  gcb2: brkSymbol('arm-gcb2'),
  gsu: trfSymbol,
  gsu2: trfSymbol,
  uat: trfSymbol,
  hv: pa('M0 10H100M0 25H100M0 40H100M20 0V50M80 0V50'),
  mv: box + pa('M10 15H90M25 15v25M50 15v25M75 15v25'),
  ups: box + pa('M30 12v26M42 18v14M56 12v26M68 18v14')
};

export function buildPfd(svgEl) {
  const pipesHtml = PIPES.map(
    ([cls, d], i) =>
      `<path d="${d}" class="pfd-pipe-bg"/>` +
      `<path id="p${i}" class="f ${cls}" data-flow-idx="${i}" data-stream="${cls}" d="${d}"/>`
  ).join('');

  const nodesHtml = NODES.map(
    ([id, label, x, y]) =>
      `<g class="n" tabindex="0" role="button" aria-label="${label}" data-i="${id}" transform="translate(${x} ${y})">` +
      `<rect class="halo" x="-8" y="-20" width="116" height="92" rx="10"/>` +
      `<rect class="hit" x="-6" y="-18" width="112" height="88"/>` +
      `<g class="sym">${SYMBOLS[id]}</g>` +
      `<text x="50" y="-7">${label}</text>` +
      `<text class="val" id="s_${id}" x="50" y="65"></text>` +
      `</g>`
  ).join('');

  svgEl.innerHTML = pipesHtml + nodesHtml;
}

export function getFlowSpeeds() {
  const { R, trip } = sim;
  const airRatio = R.air > 0 ? cl(R.air / 650, 0.25, 1.4) : 0;
  const steamRatio = R.steam > 0 ? cl(R.steam / 110, 0.25, 1.5) : 0;
  const gtRatio = R.gt > 0 ? cl(R.gt / 280, 0.25, 1.4) : 0;
  const stRatio = R.st > 0 ? cl(R.st / 140, 0.25, 1.4) : 0;
  const auxRatio = !trip.gt || R.aux > 0 ? cl(R.aux / 18, 0.35, 1.2) : 0.25;

  return [
    airRatio, // p0 air
    airRatio, // p1 air
    airRatio, // p2 gas GT->HRSG
    airRatio, // p3 gas HRSG->stack
    steamRatio, // p4 steam HRSG->ST
    steamRatio, // p5 steam ST->ACC
    steamRatio, // p6 water ACC->tank
    steamRatio, // p7 water tank->DA
    steamRatio, // p8 water DA->FWP
    steamRatio, // p9 water FWP->HRSG
    gtRatio, // p10 elec GT->gen
    gtRatio, // p11 elec gen->gcb->gsu
    gtRatio, // p12 elec gsu->hv
    stRatio, // p13 elec ST->gen2
    stRatio, // p14 elec gen2->gcb2->gsu2
    stRatio, // p15 elec gsu2->hv
    auxRatio // p16 elec aux
  ];
}

export function updatePfd() {
  const { R, trip, lvl } = sim;
  const labels = {
    filter: `${f(0.9 * (R.mex / 650) ** 2, 2)} kPa`,
    gt: `${f(R.air)} kg/s`,
    gt2: `${f(R.fuel, 1)} kg/s fuel`,
    gt3: `${f(R.tex)} °C`,
    hrsg: `${f(R.steam)} kg/s steam`,
    stack: `${f(R.stack)} °C`,
    st: `${f(R.st)} MW`,
    acc: `${f(R.p, 1)} kPa`,
    tank: `${f(R.tc, 1)} °C`,
    cw: sim.O && !sim.O.done.cw ? 'Stby' : 'Run',
    gen: `${f(R.gt)} MW`,
    gen2: `${f(R.st)} MW`,
    gcb: T.gcbGT ? 'Closed' : 'Open',
    gcb2: T.gcbST ? 'Closed' : 'Open',
    hv: `${f(R.net)} MW`,
    chiller: `${f(R.ti)} °C`,
    uat: `${f(R.aux, 1)} MW`,
    mv: sim.O && !sim.O.done.aux ? 'Off' : '6.6 kV',
    ups: '220 V DC',
    fwp: T.pump ? 'Fault' : sim.O && !sim.O.done.fw ? 'Stby' : R.steam > 0 ? 'Run' : 'Stby',
    da: `${f(R.hp, 1)} MPa`
  };

  for (const [id] of NODES) {
    const valEl = document.getElementById(`s_${id}`);
    if (valEl) valEl.textContent = labels[id] || '';
    const nodeEl = document.querySelector(`[data-i="${id}"]`);
    if (!nodeEl) continue;

    const isBad = Boolean(
      (trip.gt && /^(gt|gt2|gt3|gen)$/.test(id)) ||
        (trip.st && /^(st|gen2)$/.test(id)) ||
        (id === 'fwp' && T.pump) ||
        (id === 'acc' && R.p > 50)
    );
    const isWarn = Boolean(
      !isBad &&
        ((id === 'acc' && R.p > 25) ||
          (id === 'hrsg' && lvl.some((v) => Math.abs(v) > 200)) ||
          (id === 'stack' && R.duct > 0.1))
    );
    const isOff = Boolean(
      (id === 'gcb' && !T.gcbGT) ||
        (id === 'gcb2' && !T.gcbST) ||
        (id === 'st' && R.st <= 0) ||
        (id === 'gt' && R.air <= 0)
    );
    nodeEl.classList.toggle('bad', isBad);
    nodeEl.classList.toggle('warn', isWarn);
    nodeEl.classList.toggle('is-off', isOff);
    nodeEl.classList.toggle('is-run', !isBad && !isOff);
  }

  // Breaker arms (0° closed, -32° open)
  const armGcb = document.getElementById('arm-gcb');
  if (armGcb) {
    armGcb.style.transform = T.gcbGT ? 'rotate(0deg)' : 'rotate(-36deg)';
    armGcb.setAttribute('stroke', T.gcbGT ? '#ef4444' : '#4ade80');
  }
  const armGcb2 = document.getElementById('arm-gcb2');
  if (armGcb2) {
    armGcb2.style.transform = T.gcbST ? 'rotate(0deg)' : 'rotate(-36deg)';
    armGcb2.setAttribute('stroke', T.gcbST ? '#ef4444' : '#4ade80');
  }

  // Mini drum level bars on HRSG symbol
  for (let i = 0; i < 3; i++) {
    const bar = document.getElementById(`mini-drum-${i}`);
    if (!bar) continue;
    const h = cl(6.5 + lvl[i] / 60, 1.5, 12.5);
    bar.setAttribute('y', String(43.5 - h));
    bar.setAttribute('height', String(h));
    bar.setAttribute('fill', lvl[i] < -300 ? '#ef4444' : Math.abs(lvl[i]) > 200 ? '#f39c12' : '#1abc9c');
  }

  // Flow active state
  const speeds = getFlowSpeeds();
  speeds.forEach((sp, i) => {
    const pEl = document.getElementById(`p${i}`);
    if (pEl) pEl.classList.toggle('off', sp <= 0);
  });
}

// =========================================================
// Modal P&ID Mimic Symbols (Dark Control-Room ISA-101 HMI)
// =========================================================

const tx = (x, y, s, z = 11, cls = 'pid-tag') =>
  `<text x="${x}" y="${y}" class="${cls}" style="font-size:${z}px">${s}</text>`;

const ln = (d, c, id = '', on = true) =>
  `<path d="${d}" class="pid-pipe ${c}" opacity="0.28"/>` +
  `<path${id ? ` id="${id}"` : ''} d="${d}" class="pid-pipe-flow ${c}${on ? '' : ' off'}"/>`;

const vv = (x, y, tag, on, id = '') =>
  `<path${id ? ` id="${id}"` : ''} class="pid-valve ${on ? 'is-open' : 'is-closed'}" d="M${x - 10} ${y - 7}L${x + 10} ${y + 7}V${y - 7}L${x - 10} ${y + 7}Z"/>` +
  tx(x, y + 20, tag, 9);

const pu = (x, y, tag, on, id = '') =>
  `<g${id ? ` id="${id}"` : ''} class="pid-pump ${on ? 'is-run' : 'is-stop'}">` +
  `<circle cx="${x}" cy="${y}" r="13"/>` +
  `<path class="pid-pump-impeller" d="M${x - 6} ${y - 9}L${x + 11} ${y}L${x - 6} ${y + 9}" fill="none" stroke-width="1.4"/></g>` +
  tx(x, y + 26, tag, 9);

const it = (x, y, tag, val, valId = '') =>
  `<circle cx="${x}" cy="${y}" r="15" class="pid-inst-circle"/>` +
  tx(x, y + 3, tag, 8) +
  `<rect x="${x - 38}" y="${y + 17}" width="76" height="17" rx="3" class="pid-readout-box"/>` +
  `<text${valId ? ` id="${valId}"` : ''} x="${x}" y="${y + 29}" class="pid-val">${val}</text>`;

const bx = (x, y, w, h, s, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" class="pid-box"${extra}/>` +
  (s ? tx(x + w / 2, y + h / 2 + 4, s, 10) : '');

const trap = (x, y, w, a, b, s) =>
  `<path d="M${x} ${y - a / 2}L${x + w} ${y - b / 2}V${y + b / 2}L${x} ${y + a / 2}Z" class="pid-trap"/>` +
  tx(x + w / 2, y + 4, s, 11);

const gn = (x, y, s) =>
  `<circle cx="${x}" cy="${y}" r="21" class="pid-box" stroke="#27ae60"/>` + tx(x, y + 4, s, 12);

const coil = (x, y, s) =>
  `<path d="M${x} ${y}v12l20 8l-20 14l20 14l-20 14l20 14l-20 8v12" fill="none" class="water" stroke-width="2.2" opacity="0.82"/>` +
  tx(x + 10, y + 114, s, 8.5);

const br = (x, y, t, c, id = '') =>
  `<rect${id ? ` id="${id}"` : ''} x="${x - 11}" y="${y - 11}" width="22" height="22" rx="3" class="pid-breaker ${c ? 'is-closed' : 'is-open'}"/>` +
  tx(x + 38, y + 4, t, 9);

const tr = (x, y, t) =>
  `<circle cx="${x}" cy="${y - 9}" r="14" fill="none" stroke="#4ade80" stroke-width="1.5"/>` +
  `<circle cx="${x}" cy="${y + 9}" r="14" fill="none" stroke="#4ade80" stroke-width="1.5"/>` +
  tx(x + 48, y + 4, t, 9);

const sv = (body) =>
  `<svg viewBox="0 0 900 385" class="pid-svg" role="img">${body}</svg>`;

const setVal = (id, text) => {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
};

const setCls = (id, cls, active) => {
  const el = document.getElementById(id);
  if (el) el.classList.toggle(cls, active);
};

// 1. Gas turbine P&ID
export function mGT() {
  const { R } = sim;
  const on = R.fuel > 0;
  const x = R.mex / 650;
  return sv(
    ln('M20 180H250M330 150V100H390M450 100H470V150M550 180H640V300H880', 'air', 'pid-gt-air', R.air > 0) +
      bx(40, 120, 30, 120, '') +
      tx(55, 110, 'FIL-101', 9.5) +
      bx(110, 120, 35, 120, '') +
      tx(128, 110, 'E-102', 9.5) +
      trap(210, 180, 130, 130, 60, 'C-101') +
      bx(390, 75, 60, 50, 'CC-101') +
      `<circle id="pid-gt-flame" cx="420" cy="100" r="18" fill="#f39c12" opacity="${on ? 0.35 : 0}"/>` +
      trap(440, 180, 120, 60, 130, 'T-101') +
      ln('M340 180H440M560 180H670', 'elec', 'pid-gt-elec', R.gt > 0) +
      gn(690, 180, 'G1') +
      ln('M300 30H420V75', 'gas', 'pid-gt-gas', on) +
      vv(350, 30, 'FCV-101', on, 'pid-fcv-101') +
      it(470, 35, 'FT-101', `${f(R.fuel, 1)} kg/s`, 'pv-ft101') +
      it(90, 290, 'PDT-101', `${f(0.9 * x * x, 2)} kPa`, 'pv-pdt101') +
      it(175, 290, 'TT-102', `${f(R.ti, 1)} °C`, 'pv-tt102') +
      it(350, 290, 'PT-103', `${f(1 + 16.5 * x * (on ? 1 : 0), 1)} bar`, 'pv-pt103') +
      it(580, 290, 'TT-104', `${f(R.tex)} °C`, 'pv-tt104') +
      it(730, 250, 'JT-101', `${f(R.gt, 1)} MW`, 'pv-jt101') +
      it(830, 230, 'FT-105', `${f(R.mex)} kg/s`, 'pv-ft105') +
      tx(800, 326, 'To HRSG →', 10.5)
  );
}

// 2. HRSG & feedwater P&ID
export function mHR() {
  const { R, lvl, trip } = sim;
  const on = R.steam > 0;
  const pm = !T.pump && !trip.gt;
  const coils = ['HPSH/RH', 'HPEVAP', 'HPECO2', 'IPSH/EV', 'LPSH', 'ECO1', 'LPEVAP', 'LPECO'];

  return sv(
    `<rect x="80" y="200" width="740" height="120" rx="4" fill="#131f2b" stroke="#64748b" stroke-width="1.5"/>` +
      `<rect id="pid-duct-thermal" x="82" y="202" width="120" height="116" rx="2" fill="#f39c12" opacity="${R.duct > 0 ? 0.25 : 0.04}"/>` +
      coils.map((s, i) => coil(115 + i * 90, 200, s)).join('') +
      ['HP', 'IP', 'LP']
        .map((n, i) => {
          const x = [205, 385, 655][i];
          const h = cl(20 + lvl[i] / 22, 2, 38);
          const color = lvl[i] < -300 ? '#ef4444' : Math.abs(lvl[i]) > 200 ? '#f39c12' : '#1abc9c';
          return (
            `<rect x="${x - 52}" y="70" width="104" height="44" rx="22" fill="#0d1720" stroke="#94a3b8" stroke-width="1.6"/>` +
            `<clipPath id="clip-drum-${i}"><rect x="${x - 50}" y="72" width="100" height="40" rx="20"/></clipPath>` +
            `<g clip-path="url(#clip-drum-${i})">` +
            `<rect id="pid-drum-water-${i}" x="${x - 50}" y="${112 - h}" width="100" height="${h}" fill="${color}" opacity="0.62"/>` +
            `<line id="pid-drum-surf-${i}" x1="${x - 50}" y1="${112 - h}" x2="${x + 50}" y2="${112 - h}" stroke="#e2e8f0" stroke-width="1.4" opacity="0.8"/>` +
            `</g>` +
            tx(x, 96, `${n} drum`, 10) +
            ln(`M${x} 114V200`, 'water', `pid-hr-w-${i}`, pm) +
            ln(`M${x} 70V45H${x + 60}`, 'steam', `pid-hr-s-${i}`, on) +
            vv(x + 35, 45, `MOV-${n}`, on, `pid-mov-${n}`) +
            it(x - 76, 75, `LT-${n}`, `${f(lvl[i])} mm`, `pv-lt-${n}`) +
            vv(x, 150, `LCV-${n}`, pm, `pid-lcv-${n}`)
          );
        })
        .join('') +
      it(56, 30, 'TT-201', `${f(R.mst)} °C`, 'pv-tt201') +
      it(315, 30, 'PT-201', `${f(R.hp, 1)} MPa`, 'pv-pt201') +
      it(495, 30, 'FT-201', `${f(R.steam)} kg/s`, 'pv-ft201') +
      it(40, 230, 'TT-202', `${f(R.tfire)} °C`, 'pv-tt202') +
      it(860, 230, 'TT-203', `${f(R.stack)} °C`, 'pv-tt203') +
      ln('M80 345H30V260H80', 'gas', 'pid-hr-duct', R.duct > 0) +
      vv(50, 345, 'FCV-201', R.duct > 0, 'pid-fcv-201') +
      pu(770, 355, 'P-201A', pm, 'pid-p201a') +
      pu(715, 355, 'P-201B stby', false, 'pid-p201b') +
      ln('M758 355H730', 'water', 'pid-hr-fw', pm) +
      bx(820, 340, 70, 30, 'DA-201') +
      ln('M820 355H782', 'water', 'pid-hr-da', pm)
  );
}

// 3. Steam turbine and bypass P&ID
export function mST() {
  const { R } = sim;
  const on = R.st > 0;
  const by = !on && R.steam > 0;

  return sv(
    ln('M20 120H150M230 130V60H330V130M410 140V90H450V140M560 210V300H700', 'steam', 'pid-st-main', on) +
      vv(70, 120, 'MSV-301', on, 'pid-msv-301') +
      vv(125, 120, 'CV-301', on, 'pid-cv-301') +
      trap(150, 160, 80, 50, 100, 'HP') +
      trap(330, 160, 80, 70, 120, 'IP') +
      trap(450, 160, 110, 80, 180, 'LP') +
      bx(245, 45, 70, 30, 'Reheater') +
      ln('M230 160H330M410 160H450M560 160H640', 'elec', 'pid-st-shaft', on) +
      gn(660, 160, 'G2') +
      ln('M40 120V300H560', 'steam', 'pid-st-bypass', by) +
      vv(180, 300, 'PCV-302 byp', by, 'pid-pcv-302') +
      bx(330, 285, 50, 30, 'DSH') +
      ln('M355 240V285', 'water', 'pid-st-dsh', by) +
      vv(355, 250, 'TCV-303', by, 'pid-tcv-303') +
      tx(755, 304, 'To ACC →', 10.5) +
      it(45, 45, 'PT-301', `${f(R.hp, 1)} MPa`, 'pv-pt301') +
      it(125, 45, 'TT-301', `${f(R.mst)} °C`, 'pv-tt301') +
      it(660, 45, 'JT-302', `${f(R.st, 1)} MW`, 'pv-jt302') +
      it(760, 150, 'ST-301', `${f(sim.O ? sim.O.srpm : on ? S.gf * 60 : 0)} rpm`, 'pv-st301') +
      it(510, 320, 'PT-304', `${f(R.p, 1)} kPa`, 'pv-pt304')
  );
}

// 4. Air-cooled condenser P&ID
export function mAC() {
  const { R } = sim;
  return sv(
    ln('M20 40H840', 'steam', 'pid-ac-hdr', R.steam > 0) +
      tx(98, 28, 'Exhaust steam header', 10) +
      [0, 1, 2, 3, 4, 5]
        .map((i) => {
          const x = 110 + i * 130;
          const streetOn = R.steam > 0;
          const fans = [0, 1, 2, 3, 4]
            .map((j) => {
              const idx = i * 5 + j;
              const cx = x - 44 + j * 22;
              const run = idx < S.fans;
              return (
                `<g id="pid-fan-${idx}" class="rotor">` +
                `<circle cx="${cx}" cy="175" r="9" class="acc-fan-cell ${run ? 'is-run' : 'is-stop'}"/>` +
                `<path d="M${cx - 5} 175H${cx + 5}M${cx} 170V180" stroke="${run ? '#2dd4bf' : '#475569'}" stroke-width="1.2"/>` +
                `</g>`
              );
            })
            .join('');
          return (
            ln(`M${x} 40L${x - 45} 150M${x} 40L${x + 45} 150`, 'steam', `pid-ac-s-${i}`, streetOn) +
            ln(`M${x - 45} 150H${x + 45}`, 'water', `pid-ac-w-${i}`, streetOn) +
            fans +
            tx(x, 204, `Street ${i + 1}`, 9.5)
          );
        })
        .join('') +
      ln('M65 150V290H360', 'water', 'pid-ac-cond', R.steam > 0) +
      bx(360, 260, 130, 60, 'TK-401 condensate') +
      ln('M490 290H720', 'water', 'pid-ac-cep', R.steam > 0 || Boolean(sim.O && sim.O.done.cw)) +
      pu(580, 290, 'CEP-401A', sim.O ? Boolean(sim.O.done.cw) : R.steam > 0, 'pid-cep-401a') +
      pu(640, 330, 'CEP-401B stby', false, 'pid-cep-401b') +
      tx(766, 294, 'To DA-201 →', 10) +
      ln('M840 40V250', 'steam', 'pid-ac-vac', !T.vac && (!sim.O || Boolean(sim.O.done.vac))) +
      pu(840, 265, 'VP-401 vac', !T.vac && (!sim.O || Boolean(sim.O.done.vac)), 'pid-vp-401') +
      it(230, 230, 'PT-401', `${f(R.p, 1)} kPa`, 'pv-pt401') +
      it(320, 330, 'TT-402', `${f(R.tc, 1)} °C`, 'pv-tt402') +
      it(110, 330, 'TT-403', `${S.ta} °C amb`, 'pv-tt403') +
      it(520, 330, 'FT-404', `${f(R.steam)} kg/s`, 'pv-ft404') +
      it(750, 230, 'SC-401', `${S.spd} %`, 'pv-sc401') +
      it(440, 210, 'JT-405', `${f(R.fan, 1)} MW`, 'pv-jt405')
  );
}

// 5. Electrical single-line diagram
export function mEL() {
  const { R } = sim;
  return sv(
    ln('M40 30H860', 'elec', 'pid-el-bus', true) +
      tx(102, 20, '400 kV bus', 10) +
      [
        [200, 'T1 GSU', '52G1', 'G1', T.gcbGT, R.gt, 19, 'pid-el-gt', 'pid-52g1', 'pid-52h1', 'pv-el-gt'],
        [650, 'T2 GSU', '52G2', 'G2', T.gcbST, R.st, 15.75, 'pid-el-st', 'pid-52g2', 'pid-52h2', 'pv-el-st']
      ]
        .map(
          ([x, t, b, g, c, p, kv, lineId, brkId, hvBrkId, valId]) =>
            ln(`M${x} 30V285`, 'elec', lineId, c && p > 0) +
            br(x, 55, '52H', !sim.O || Boolean(sim.O.done.aux), hvBrkId) +
            tr(x, 110, t) +
            br(x, 200, b, c, brkId) +
            gn(x, 300, g) +
            `<text id="${valId}" x="${x}" y="343" class="pid-val">${kv} kV, ${f(p, 1)} MW</text>` +
            bx(x - 105, 285, 60, 30, 'AVR') +
            ln(`M${x - 45} 300H${x - 20}`, 'elec', '', true)
        )
        .join('') +
      ln('M200 165H360V220M300 250H580', 'elec', 'pid-el-mv', !sim.O || Boolean(sim.O.done.aux)) +
      tr(360, 205, 'UAT') +
      br(360, 240, '52A', !sim.O || Boolean(sim.O.done.aux), 'pid-52a') +
      tx(512, 243, '6.6 kV MV bus', 9.5) +
      ln('M450 250V330H580', 'elec', 'pid-el-lv', true) +
      tr(450, 285, 'LVT') +
      tx(545, 323, '400 V LV', 9.5) +
      bx(520, 345, 96, 28, 'UPS + 220 V DC') +
      ln('M565 330V345', 'elec', '', true) +
      it(420, 70, 'JT-501', `${f(R.net, 1)} MW`, 'pv-jt501') +
      it(520, 70, 'ST-501', `${f(S.gf, 2)} Hz`, 'pv-st501') +
      it(75, 160, 'SYN-25', `${f(S.df, 2)} Hz`, 'pv-syn25') +
      it(75, 220, 'PHA-25', `${f(S.ph)}°`, 'pv-pha25') +
      it(775, 160, 'VDT-25', `${f(S.dv, 1)} %`, 'pv-vdt25') +
      it(775, 220, 'JT-502', `${f(R.aux, 1)} MW`, 'pv-jt502') +
      `<rect id="pid-sync-badge" x="320" y="135" width="210" height="22" rx="4" fill="${
        isSyncWindowOk() ? 'rgba(39,174,96,0.22)' : 'rgba(243,156,18,0.18)'
      }" stroke="${isSyncWindowOk() ? '#27ae60' : '#f39c12'}"/>` +
      `<text id="pid-sync-text" x="425" y="150" style="font:600 10.5px var(--font-mono);fill:${
        isSyncWindowOk() ? '#86efac' : '#fde68a'
      }">${isSyncWindowOk() ? 'SYNC WINDOW OK' : 'OUT OF SYNCHRONISM'}</text>`
  );
}

export const MODALS = {
  gt: ['Gas turbine P&ID', mGT, 'Limits: exhaust 650 °C · filter ΔP 1.5 kPa'],
  hrsg: ['HRSG and feedwater P&ID', mHR, 'Drum level ±200 mm alarm · −300 mm trip'],
  st: ['Steam turbine and bypass P&ID', mST, 'Exhaust pressure 25 kPa alarm · 50 kPa trip'],
  acc: ['Air-cooled condenser P&ID', mAC, '5 kPa minimum backpressure · 30 fan cells'],
  el: ['Electrical single-line diagram', mEL, 'Sync window: |Δf| ≤ 0.1 Hz · |ΔV| ≤ 5 % · |φ| ≤ 10° · Freq trip 47.5 / 51.5 Hz']
};

export function modalKeyFor(id) {
  if (/^(gt[23]?|filter|chiller)$/.test(id)) return 'gt';
  if (/^(hrsg|stack|da|fwp)$/.test(id)) return 'hrsg';
  if (id === 'st') return 'st';
  if (/^(acc|tank|cw)$/.test(id)) return 'acc';
  return 'el';
}

export function updateModalInPlace(mKey) {
  const { R, lvl, trip } = sim;
  if (mKey === 'gt') {
    const on = R.fuel > 0;
    const x = R.mex / 650;
    setVal('pv-ft101', `${f(R.fuel, 1)} kg/s`);
    setVal('pv-pdt101', `${f(0.9 * x * x, 2)} kPa`);
    setVal('pv-tt102', `${f(R.ti, 1)} °C`);
    setVal('pv-pt103', `${f(1 + 16.5 * x * (on ? 1 : 0), 1)} bar`);
    setVal('pv-tt104', `${f(R.tex)} °C`);
    setVal('pv-jt101', `${f(R.gt, 1)} MW`);
    setVal('pv-ft105', `${f(R.mex)} kg/s`);
    setCls('pid-gt-air', 'off', R.air <= 0);
    setCls('pid-gt-gas', 'off', !on);
    setCls('pid-gt-elec', 'off', R.gt <= 0);
    setCls('pid-fcv-101', 'is-open', on);
    setCls('pid-fcv-101', 'is-closed', !on);
    const flame = document.getElementById('pid-gt-flame');
    if (flame) flame.setAttribute('opacity', on ? String(cl(0.2 + R.fuel / 30, 0.25, 0.65)) : '0');
  } else if (mKey === 'hrsg') {
    const on = R.steam > 0;
    const pm = !T.pump && !trip.gt;
    ['HP', 'IP', 'LP'].forEach((n, i) => {
      setVal(`pv-lt-${n}`, `${f(lvl[i])} mm`);
      setCls(`pid-mov-${n}`, 'is-open', on);
      setCls(`pid-mov-${n}`, 'is-closed', !on);
      setCls(`pid-lcv-${n}`, 'is-open', pm);
      setCls(`pid-lcv-${n}`, 'is-closed', !pm);
      setCls(`pid-hr-w-${i}`, 'off', !pm);
      setCls(`pid-hr-s-${i}`, 'off', !on);
    });
    setVal('pv-tt201', `${f(R.mst)} °C`);
    setVal('pv-pt201', `${f(R.hp, 1)} MPa`);
    setVal('pv-ft201', `${f(R.steam)} kg/s`);
    setVal('pv-tt202', `${f(R.tfire)} °C`);
    setVal('pv-tt203', `${f(R.stack)} °C`);
    setCls('pid-hr-duct', 'off', R.duct <= 0);
    setCls('pid-fcv-201', 'is-open', R.duct > 0);
    setCls('pid-fcv-201', 'is-closed', R.duct <= 0);
    setCls('pid-p201a', 'is-run', pm);
    setCls('pid-p201a', 'is-stop', !pm);
    setCls('pid-hr-fw', 'off', !pm);
    setCls('pid-hr-da', 'off', !pm);
    const duct = document.getElementById('pid-duct-thermal');
    if (duct) duct.setAttribute('opacity', String(R.duct > 0 ? cl(0.15 + R.duct * 0.12, 0.15, 0.55) : 0.04));
  } else if (mKey === 'st') {
    const on = R.st > 0;
    const by = !on && R.steam > 0;
    setVal('pv-pt301', `${f(R.hp, 1)} MPa`);
    setVal('pv-tt301', `${f(R.mst)} °C`);
    setVal('pv-jt302', `${f(R.st, 1)} MW`);
    setVal('pv-st301', `${f(sim.O ? sim.O.srpm : on ? S.gf * 60 : 0)} rpm`);
    setVal('pv-pt304', `${f(R.p, 1)} kPa`);
    setCls('pid-st-main', 'off', !on);
    setCls('pid-st-shaft', 'off', !on);
    setCls('pid-st-bypass', 'off', !by);
    setCls('pid-st-dsh', 'off', !by);
    setCls('pid-msv-301', 'is-open', on);
    setCls('pid-msv-301', 'is-closed', !on);
    setCls('pid-cv-301', 'is-open', on);
    setCls('pid-cv-301', 'is-closed', !on);
    setCls('pid-pcv-302', 'is-open', by);
    setCls('pid-pcv-302', 'is-closed', !by);
    setCls('pid-tcv-303', 'is-open', by);
    setCls('pid-tcv-303', 'is-closed', !by);
  } else if (mKey === 'acc') {
    setVal('pv-pt401', `${f(R.p, 1)} kPa`);
    setVal('pv-tt402', `${f(R.tc, 1)} °C`);
    setVal('pv-tt403', `${S.ta} °C amb`);
    setVal('pv-ft404', `${f(R.steam)} kg/s`);
    setVal('pv-sc401', `${S.spd} %`);
    setVal('pv-jt405', `${f(R.fan, 1)} MW`);
    setCls('pid-ac-hdr', 'off', R.steam <= 0);
    setCls('pid-ac-cond', 'off', R.steam <= 0);
    const cepOn = sim.O ? Boolean(sim.O.done.cw) : R.steam > 0;
    const vacOn = !T.vac && (!sim.O || Boolean(sim.O.done.vac));
    setCls('pid-ac-cep', 'off', !(R.steam > 0 || (sim.O && sim.O.done.cw)));
    setCls('pid-cep-401a', 'is-run', cepOn);
    setCls('pid-cep-401a', 'is-stop', !cepOn);
    setCls('pid-ac-vac', 'off', !vacOn);
    setCls('pid-vp-401', 'is-run', vacOn);
    setCls('pid-vp-401', 'is-stop', !vacOn);
    for (let idx = 0; idx < 30; idx++) {
      const fanG = document.getElementById(`pid-fan-${idx}`);
      if (!fanG) continue;
      const circle = fanG.querySelector('circle');
      const blades = fanG.querySelector('path');
      const run = idx < S.fans;
      if (circle) {
        circle.classList.toggle('is-run', run);
        circle.classList.toggle('is-stop', !run);
      }
      if (blades) {
        blades.setAttribute('stroke', run ? '#2dd4bf' : '#475569');
      }
    }
    for (let i = 0; i < 6; i++) {
      setCls(`pid-ac-s-${i}`, 'off', R.steam <= 0);
      setCls(`pid-ac-w-${i}`, 'off', R.steam <= 0);
    }
  } else if (mKey === 'el') {
    setVal('pv-el-gt', `19 kV, ${f(R.gt, 1)} MW`);
    setVal('pv-el-st', `15.75 kV, ${f(R.st, 1)} MW`);
    setVal('pv-jt501', `${f(R.net, 1)} MW`);
    setVal('pv-st501', `${f(S.gf, 2)} Hz`);
    setVal('pv-syn25', `${f(S.df, 2)} Hz`);
    setVal('pv-pha25', `${f(S.ph)}°`);
    setVal('pv-vdt25', `${f(S.dv, 1)} %`);
    setVal('pv-jt502', `${f(R.aux, 1)} MW`);
    const auxOn = !sim.O || Boolean(sim.O.done.aux);
    setCls('pid-52g1', 'is-closed', T.gcbGT);
    setCls('pid-52g1', 'is-open', !T.gcbGT);
    setCls('pid-52g2', 'is-closed', T.gcbST);
    setCls('pid-52g2', 'is-open', !T.gcbST);
    setCls('pid-52h1', 'is-closed', auxOn);
    setCls('pid-52h1', 'is-open', !auxOn);
    setCls('pid-52h2', 'is-closed', auxOn);
    setCls('pid-52h2', 'is-open', !auxOn);
    setCls('pid-52a', 'is-closed', auxOn);
    setCls('pid-52a', 'is-open', !auxOn);
    setCls('pid-el-mv', 'off', !auxOn);
    setCls('pid-el-gt', 'off', !(T.gcbGT && R.gt > 0));
    setCls('pid-el-st', 'off', !(T.gcbST && R.st > 0));
    const ok = isSyncWindowOk();
    const badge = document.getElementById('pid-sync-badge');
    const txt = document.getElementById('pid-sync-text');
    if (badge) {
      badge.setAttribute('fill', ok ? 'rgba(39,174,96,0.22)' : 'rgba(243,156,18,0.18)');
      badge.setAttribute('stroke', ok ? '#27ae60' : '#f39c12');
    }
    if (txt) {
      txt.setAttribute('style', `font:600 10.5px var(--font-mono);fill:${ok ? '#86efac' : '#fde68a'}`);
      txt.textContent = ok ? 'SYNC WINDOW OK' : 'OUT OF SYNCHRONISM';
    }
  }
}
