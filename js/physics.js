// CycleForge thermodynamic model, trips, interlocks, and operator cold-start engine.
// Preserves 100% of the original equations, limits, and metric SI units.

export const cl = (v, a, b) => Math.min(b, Math.max(a, v));
export const f = (v, d = 0) => Number(v).toFixed(d);

export const S = {
  ta: 25,
  load: 85,
  duct: 0,
  fans: 30,
  spd: 90,
  gf: 50,
  df: 0,
  dv: 0,
  ph: 0
};

export const T = {
  chill: false,
  anti: false,
  bypass: false,
  pump: false,
  vac: false,
  gcbGT: true,
  gcbST: true
};

export const SLIDERS = [
  ['ta', 'Ambient temperature', '°C', -20, 50, 1],
  ['load', 'GT load', '%', 30, 100, 1],
  ['fuel', 'GT fuel flow', 'kg/s', 4, 19, 0.1],
  ['duct', 'HRSG duct firing fuel', 'kg/s', 0, 4, 0.1],
  ['fans', 'ACC fan cells running', '', 0, 30, 1],
  ['spd', 'ACC fan speed', '%', 20, 110, 1],
  ['gf', 'Grid frequency', 'Hz', 47, 52, 0.05],
  ['df', 'Generator slip Δf', 'Hz', -0.5, 0.5, 0.01],
  ['dv', 'Voltage mismatch ΔV', '%', -10, 10, 0.5],
  ['ph', 'Phase angle', '°', -180, 180, 1]
];

export const TOGGLES = {
  chill: 'Inlet chiller',
  anti: 'Anti-icing',
  bypass: 'Steam bypass',
  pump: 'Feedwater pump fault',
  vac: 'Air extraction fault'
};

export const SYNC_LIMITS = {
  df: 0.1,
  dv: 5,
  ph: 10
};

export const sim = {
  trip: {},
  lvl: [0, 0, 0],
  last: 85,
  R: {},
  O: null,
  note: ''
};

export function inlet() {
  let t = S.ta;
  if (T.chill && t > 15) t = Math.max(10, t - 15);
  if (T.anti && S.ta < 5) t += 5;
  return t;
}

export const cap = () => 300 * (1 - 0.007 * (inlet() - 15));

export const eta = (L) => 0.39 * (1 - 0.0015 * (inlet() - 15)) * (1 - 0.7 * (1 - L) ** 2);

export const fuelAt = (L) => (cap() * L) / (eta(L) * 50);

export function loadForFuel(targetFuel) {
  let a = 0.3;
  let b = 1;
  for (let i = 0; i < 30; i++) {
    const c = (a + b) / 2;
    if (fuelAt(c) < targetFuel) a = c;
    else b = c;
  }
  return Math.round(a * 100);
}

export function isSyncWindowOk() {
  return (
    Math.abs(S.df) <= SYNC_LIMITS.df &&
    Math.abs(S.dv) <= SYNC_LIMITS.dv &&
    Math.abs(S.ph) <= SYNC_LIMITS.ph
  );
}

export function solve() {
  const { trip, O } = sim;
  const ti = inlet();
  const L = S.load / 100;
  const run = !trip.gt && (!O || O.fire);
  const on = run && T.gcbGT;

  const gt = on ? cap() * L : 0;
  const fuel = !run ? 0 : on ? fuelAt(L) : 3;
  const duct = on ? S.duct : 0;

  const mex = run
    ? 650 * (1 - 0.004 * (ti - 15)) * (on ? 0.6 + 0.4 * L : 0.55)
    : O
      ? (O.rpm / 3000) * 350
      : 0;

  const tex = run ? (on ? 610 + 0.6 * (ti - 15) - 60 * (1 - L) ** 2 : 380) : S.ta;
  const tfire = tex + (duct && mex > 0 ? (duct * 5e4) / (mex * 1.15) : 0);
  const Q = ((mex * 1.1 * Math.max(0, tfire - 90)) / 1000) * (O ? O.warm : 1);

  const m = [Q * 0.21, Q * 0.05, Q * 0.04];
  const steam = m[0] + m[1] + m[2];
  const stOn = !trip.st && !T.bypass && T.gcbST && Q > 100;

  const air = Math.max(0.08, ((S.fans / 30) * (S.spd / 100)) ** 0.6);
  const Qc = Q * (stOn ? 0.63 : 0.97);
  const tc = S.ta + ((Qc / 235) * 25) / air;

  let p = Math.max(
    5,
    0.133322 * 10 ** (8.07131 - 1730.63 / (233.426 + Math.min(tc, 100))) + (T.vac ? 8 : 0)
  );
  if (O) p += (101 - p) * (1 - O.vac);

  const st = (O ? O.stl : 1) * (stOn ? Q * 0.37 * (1 - Math.max(0, p - 10) * 0.006) : 0);
  const fan = S.fans * (S.spd / 100) ** 3 * 0.12;
  const aux =
    4 +
    0.012 * (gt + st) +
    fan +
    (T.chill && S.ta > 15 ? 4 : 0) +
    (T.anti && S.ta < 5 ? 1 : 0);
  const net = (gt + st) * 0.996 - aux;
  const heat = 50 * (fuel + duct);
  const eff = heat && net > 0 ? net / heat : 0;

  sim.R = {
    ti,
    gt,
    st,
    fuel,
    duct,
    mex,
    tex,
    tfire,
    Q,
    m,
    steam,
    tc,
    p,
    fan,
    aux,
    net,
    eff,
    hr: eff ? 3600 / eff : 0,
    hp: Math.max(run ? 5 : 0, (12.5 * m[0]) / 78),
    stack: run ? 90 + (duct ? 5 : 0) : S.ta,
    air: run ? mex - fuel : 0,
    mst: Math.min(565, tfire - 30)
  };
  return sim.R;
}

export function step() {
  if (S.gf < 47.5 || S.gf > 51.5) {
    sim.trip.gt = true;
    sim.trip.st = true;
  }
  solve();

  if (sim.R.p > 50 && (!sim.O || sim.O.stl > 0)) {
    sim.trip.st = true;
  }

  sim.lvl = sim.lvl.map((v, i) => {
    const next = v + (S.load - sim.last) * 1.5;
    return cl(
      T.pump && !sim.trip.gt ? next - 12 * (1 + i * 0.2) : next * 0.85 + (Math.random() - 0.5) * 6,
      -400,
      400
    );
  });

  if (sim.O && !sim.O.done.fw) {
    sim.lvl = [-220, -220, -220];
  }

  sim.last = S.load;

  if (sim.lvl.some((v) => v < -300)) {
    sim.trip.gt = true;
    sim.trip.st = true;
  }

  solve();
}

export function toggleBreaker(key) {
  sim.note = '';
  if (T[key]) {
    T[key] = false;
  } else {
    const unitKey = key === 'gcbGT' ? 'gt' : 'st';
    if (isSyncWindowOk() && !sim.trip[unitKey]) {
      T[key] = true;
    } else {
      sim.note =
        'Breaker close blocked: need |Δf| ≤ 0.1 Hz, |ΔV| ≤ 5 %, |phase| ≤ 10° and no unit trip';
    }
  }
  step();
}

export function resetTrips() {
  sim.trip = {};
  T.pump = false;
  sim.lvl = [0, 0, 0];
  T.gcbGT = false;
  T.gcbST = false;
  sim.note = 'Trips reset. Close the breakers to resynchronize.';
  step();
}

export function getAlarms() {
  const { trip, R, lvl, O, note } = sim;
  const alarms = [];
  if (trip.gt) alarms.push({ text: 'Gas turbine tripped', severity: 'crit' });
  if (trip.st) alarms.push({ text: 'Steam turbine tripped, steam bypassed', severity: 'crit' });
  if (R.p > 25) alarms.push({ text: 'High ACC backpressure: steam turbine derated', severity: 'warn' });
  if (lvl.some((v) => Math.abs(v) > 200)) {
    alarms.push({ text: 'Drum level outside ±200 mm', severity: 'warn' });
  }
  if (S.ta < 0 && R.tc < 35) {
    alarms.push({ text: 'ACC freeze risk: reduce fan speed', severity: 'warn' });
  }
  if (S.ta < 5 && !T.anti) {
    alarms.push({ text: 'Icing risk: enable anti-icing', severity: 'warn' });
  }
  if (!O && !isSyncWindowOk()) {
    alarms.push({ text: 'Synchronization mismatch', severity: 'warn' });
  }
  if (note) {
    alarms.push({
      text: note,
      severity: note.startsWith('Trips reset') ? 'info' : 'warn'
    });
  }
  const order = { crit: 0, warn: 1, info: 2 };
  return alarms.sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));
}

export function getPlantStatus() {
  if (sim.trip.gt || sim.trip.st) {
    return { label: 'Tripped', cls: 'status-tripped', glyph: '✖' };
  }
  if (sim.R.gt > 0) {
    return { label: 'Generating', cls: 'status-generating', glyph: '●' };
  }
  if (sim.O) {
    return { label: 'Starting up', cls: 'status-starting', glyph: '▲' };
  }
  return { label: 'Offline', cls: 'status-offline', glyph: '○' };
}

// Operator cold-start sequence & interlocks
const need = (cond, msg) => (cond ? '' : msg);
const done = (k) => Boolean(sim.O && sim.O.done[k]);
const syncCheck = () =>
  need(
    isSyncWindowOk(),
    'out of synchronism: need |Δf| ≤ 0.1 Hz, |ΔV| ≤ 5 %, |phase| ≤ 10° (needle at 12 o’clock)'
  );

export const OPERATOR_ACTIONS = [
  ['aux', 'Energize station auxiliaries', () => '', () => {}],
  ['cw', 'Start cooling water and condensate pumps', () => need(done('aux'), 'no auxiliary power'), () => {}],
  [
    'fw',
    'Start feedwater pumps and fill drums',
    () => need(done('cw'), 'no cooling water or condensate'),
    () => {}
  ],
  [
    'vac',
    'Start ACC fans and air extraction',
    () => need(done('cw'), 'start condensate pumps first'),
    () => {}
  ],
  [
    'purge',
    'Crank GT and purge',
    () => need(done('fw') && done('vac'), 'drums and vacuum system must be in service'),
    () => {
      sim.O.t = 0;
    }
  ],
  [
    'ign',
    'Ignite GT and accelerate',
    () => need(sim.O.purged, 'purge not complete'),
    () => {
      sim.O.fire = true;
    }
  ],
  [
    'gcb',
    'Close GT breaker',
    () => need(sim.O.rpm >= 3000, 'turbine not at 3000 rpm') || syncCheck(),
    () => {
      T.gcbGT = true;
      S.load = 30;
    }
  ],
  [
    'roll',
    'Roll steam turbine',
    () =>
      need(done('gcb') && sim.O.warm >= 0.6, 'HRSG warm-up below 60 %') ||
      need(sim.R.p < 25, 'vacuum not established'),
    () => {}
  ],
  [
    'gcb2',
    'Close ST breaker',
    () => need(sim.O.srpm >= 3000, 'steam turbine not at speed') || syncCheck(),
    () => {
      T.gcbST = true;
    }
  ],
  ['stl', 'Load steam turbine and close bypass', () => need(done('gcb2'), 'ST not synchronized'), () => {}]
];

export function isOperatorActionReady(key) {
  const O = sim.O;
  if (!O || sim.trip.gt || O.done[key]) return false;
  const action = OPERATOR_ACTIONS.find((a) => a[0] === key);
  return action ? !action[2]() : false;
}

export function say(msg) {
  if (sim.O) sim.O.log = msg;
}

export function startOperatorMode() {
  sim.O = {
    rpm: 0,
    srpm: 0,
    fire: false,
    warm: 0,
    stl: 0,
    vac: 0,
    stress: 0,
    score: 100,
    sec: 0,
    t: -1,
    purged: false,
    ready: false,
    finished: false,
    done: {},
    log: 'Plant is cold. Put it in service in the correct order.'
  };
  sim.trip = {};
  sim.note = '';
  Object.assign(T, {
    gcbGT: false,
    gcbST: false,
    bypass: false,
    pump: false,
    vac: false
  });
  Object.assign(S, {
    load: 30,
    duct: 0,
    fans: 30,
    spd: 90,
    gf: 50,
    df: 0.3,
    dv: -7,
    ph: 120
  });
  step();
}

export function stopOperatorMode() {
  sim.O = null;
  sim.trip = {};
  sim.note = '';
  sim.lvl = [0, 0, 0];
  T.gcbGT = true;
  T.gcbST = true;
  Object.assign(S, {
    load: 85,
    df: 0,
    dv: 0,
    ph: 0
  });
  step();
}

export function handleOperatorCommand(key) {
  const O = sim.O;
  if (!O) return;
  if (sim.trip.gt) {
    say('Unit tripped. Press Restart.');
    return;
  }
  if (key === 'df-' || key === 'df+' || key === 'dv-' || key === 'dv+') {
    const v = key.slice(0, 2);
    const dir = key[2] === '+' ? 1 : -1;
    S[v] = +(S[v] + dir * (v === 'df' ? 0.05 : 1)).toFixed(2);
    S.df = cl(S.df, -0.5, 0.5);
    S.dv = cl(S.dv, -10, 10);
  } else if (key === 'ld-' || key === 'ld+') {
    if (!done('gcb')) {
      say('Close the GT breaker before loading.');
      return;
    }
    S.load = cl(S.load + (key[2] === '+' ? 5 : -5), 30, 100);
  } else {
    const action = OPERATOR_ACTIONS.find((a) => a[0] === key);
    if (!action) return;
    if (done(key)) {
      say('Already done.');
      return;
    }
    const reason = action[2]();
    if (reason) {
      O.score -= 5;
      say(`Interlock: ${reason} (−5 points)`);
    } else {
      O.done[key] = 1;
      action[3]();
      say(`Done: ${action[1]}`);
    }
  }
  step();
}

export function tickOperatorSecond() {
  const O = sim.O;
  if (!O) return;
  const up = (k, rate, max) => {
    O[k] = Math.min(max, O[k] + rate);
  };

  if (!O.finished && !sim.trip.gt) O.sec += 1;
  if (done('vac')) up('vac', 0.07, 1);
  if (done('purge') && !O.purged) {
    up('rpm', 100, 700);
    if (++O.t >= 12) {
      O.purged = true;
      say('Purge complete. Ready to ignite.');
    }
  }
  if (O.fire) up('rpm', 230, 3000);
  if (done('gcb')) {
    up('warm', S.load <= 50 ? 0.025 : 0.035, 1);
    O.stress = cl(O.stress + (S.load > 50 && O.warm < 0.8 ? 8 : -4), 0, 100);
    if (O.stress >= 100) {
      sim.trip.gt = true;
      sim.trip.st = true;
      say('Trip: HRSG thermal stress. Hold GT at 50 % or less until warm-up reaches 80 %.');
    }
  }
  if (done('roll')) up('srpm', 200, 3000);
  if (done('roll') && !done('gcb2') && O.srpm >= 3000 && !O.ready) {
    O.ready = true;
    Object.assign(S, { df: -0.25, dv: 6, ph: -100 });
    say('ST at speed. Synchronize it.');
  }
  if (done('stl')) up('stl', 0.05, 1);
  if (!O.finished && O.stl >= 1 && S.load >= 95 && !sim.trip.st) {
    O.finished = true;
    say(`Plant at full load in ${O.sec} s. Score ${Math.max(0, O.score)} of 100.`);
  }
}

export function tickSynchroscopePhase() {
  if (!sim.O) return;
  S.ph = ((S.ph + S.df * 18 + 540) % 360) - 180;
}
