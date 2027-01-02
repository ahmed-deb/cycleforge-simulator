// CycleForge main application controller.
// Wires physics solver, PFD/P&ID mimics, GSAP animation engine, ECharts trends,
// controls, breaker sync interlocks, and operator cold-start console.

import {
  S,
  T,
  SLIDERS,
  TOGGLES,
  OPERATOR_ACTIONS,
  sim,
  f,
  loadForFuel,
  isSyncWindowOk,
  solve,
  step,
  toggleBreaker,
  resetTrips,
  getAlarms,
  getPlantStatus,
  startOperatorMode,
  stopOperatorMode,
  handleOperatorCommand,
  isOperatorActionReady,
  tickOperatorSecond,
  tickSynchroscopePhase
} from './physics.js';
import { buildPfd, updatePfd, MODALS, modalKeyFor, updateModalInPlace } from './scada-mimic.js';
import {
  startAnimationLoop,
  syncStateAnimations,
  setActiveModalKey,
  setManualReducedMotion,
  isReducedMotion,
  animateModalOpen
} from './animations.js';
import { initCharts, updateTrendsAndJournal, clearTrends, clearJournal } from './charts.js';

const $ = (sel) => document.querySelector(sel);

let openNodeId = '';
let openModalKey = '';
let motionMode = 'auto'; // 'auto' | 'reduced' | 'full'

const KPI_DEFS = [
  ['net', 'Net power', 'MW'],
  ['split', 'GT / ST', 'MW'],
  ['eff', 'Net efficiency (LHV)', '%'],
  ['hr', 'Heat rate', 'kJ/kWh'],
  ['p', 'Vacuum (abs)', 'kPa'],
  ['drums', 'Drums HP/IP/LP', 'mm'],
  ['hv', 'HV bus', 'kV'],
  ['gf', 'Frequency', 'Hz']
];

function buildKpiGrid() {
  const container = $('#kpi');
  if (!container) return;
  container.innerHTML = KPI_DEFS.map(
    ([id, label, unit]) =>
      `<div class="kpi-card" id="kc_${id}">` +
      `<span class="kpi-label">${label}</span>` +
      `<div class="kpi-value-row">` +
      `<b class="kpi-value" id="kv_${id}">–</b>` +
      `<span class="kpi-unit">${unit}</span>` +
      `</div></div>`
  ).join('');
}

function updateKpiGrid() {
  const { R, lvl, trip } = sim;
  const values = {
    net: f(R.net, 1),
    split: `${f(R.gt)} / ${f(R.st)}`,
    eff: f(R.eff * 100, 1),
    hr: R.hr ? f(R.hr) : '–',
    p: f(R.p, 1),
    drums: lvl.map((v) => f(v)).join('/'),
    hv: '400',
    gf: f(S.gf, 2)
  };
  const states = {
    net: trip.gt || trip.st ? 'is-crit' : R.net > 0 ? 'is-ok' : '',
    split: trip.gt || trip.st ? 'is-crit' : '',
    eff: R.eff > 0.55 ? 'is-ok' : '',
    hr: '',
    p: R.p > 50 ? 'is-crit' : R.p > 25 ? 'is-warn' : '',
    drums: lvl.some((v) => v < -300) ? 'is-crit' : lvl.some((v) => Math.abs(v) > 200) ? 'is-warn' : '',
    hv: '',
    gf: S.gf < 47.5 || S.gf > 51.5 ? 'is-crit' : Math.abs(S.gf - 50) > 0.5 ? 'is-warn' : ''
  };

  for (const [id] of KPI_DEFS) {
    const valEl = document.getElementById(`kv_${id}`);
    const cardEl = document.getElementById(`kc_${id}`);
    if (valEl && valEl.textContent !== values[id]) {
      valEl.textContent = values[id];
    }
    if (cardEl) {
      cardEl.classList.remove('is-ok', 'is-warn', 'is-crit');
      if (states[id]) cardEl.classList.add(states[id]);
    }
  }
}

function buildControls() {
  const ctl = $('#ctl');
  if (!ctl) return;

  const slidersHtml = SLIDERS.map(
    ([key, label, unit, min, max, stepSize]) =>
      `<div class="slider-item">` +
      `<div class="slider-head">` +
      `<label class="slider-name" for="${key}">${label}</label>` +
      `<span class="slider-readout"><span id="v_${key}"></span>${unit ? `<span class="slider-unit">${unit}</span>` : ''}</span>` +
      `</div>` +
      `<input type="range" id="${key}" min="${min}" max="${max}" step="${stepSize}" />` +
      `</div>`
  ).join('');

  const togglesHtml = Object.entries(TOGGLES)
    .map(
      ([key, label]) =>
        `<label class="toggle-chip"><input type="checkbox" data-t="${key}" /><span>${label}</span></label>`
    )
    .join('');

  ctl.innerHTML =
    `<div class="ctl-grid">${slidersHtml}</div>` +
    `<div class="ctl-bottom">` +
    `<div class="toggles-row">${togglesHtml}</div>` +
    `<div class="sync-checks" id="sync-readout" aria-live="polite"></div>` +
    `<div class="breakers-row">` +
    `<button type="button" data-b="gcbGT" id="btn-gcb-gt"></button>` +
    `<button type="button" data-b="gcbST" id="btn-gcb-st"></button>` +
    `<button type="button" id="rs" class="btn-danger">Reset trips</button>` +
    `</div>` +
    `</div>`;

  ctl.addEventListener('input', (e) => {
    const target = e.target;
    if (target.dataset && target.dataset.t) {
      T[target.dataset.t] = target.checked;
    } else if (target.id === 'fuel') {
      if (!sim.trip.gt) S.load = loadForFuel(+target.value);
    } else if (target.id && target.id in S) {
      S[target.id] = +target.value;
    }
    solve();
    draw();
  });

  ctl.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset && btn.dataset.b) {
      toggleBreaker(btn.dataset.b);
      draw();
    } else if (btn.id === 'rs') {
      resetTrips();
      draw();
    }
  });
}

function updateControls() {
  const { R, trip } = sim;
  for (const [key] of SLIDERS) {
    const val = key === 'fuel' ? +R.fuel.toFixed(1) : S[key];
    const input = document.getElementById(key);
    const out = document.getElementById(`v_${key}`);
    if (input) input.value = String(val);
    if (out) {
      out.textContent =
        key === 'gf' || key === 'df' ? f(val, 2) : key === 'fuel' ? f(val, 1) : String(val);
    }
  }

  for (const key of ['gcbGT', 'gcbST']) {
    const btn = document.querySelector(`[data-b="${key}"]`);
    if (!btn) continue;
    const isClosed = T[key];
    const unitTripped = trip[key === 'gcbGT' ? 'gt' : 'st'];
    btn.textContent = `${isClosed ? 'Open' : 'Close'} ${key === 'gcbGT' ? 'GT' : 'ST'} breaker`;
    btn.setAttribute('aria-pressed', String(isClosed));
    btn.className = isClosed
      ? 'btn-breaker-closed'
      : !unitTripped && isSyncWindowOk()
        ? 'btn-breaker-ready'
        : 'btn-breaker-open';
  }

  for (const key of Object.keys(TOGGLES)) {
    document.querySelectorAll(`[data-t="${key}"]`).forEach((c) => {
      c.checked = Boolean(T[key]);
    });
  }

  const syncEl = document.getElementById('sync-readout');
  if (syncEl) {
    const okDf = Math.abs(S.df) <= 0.1;
    const okDv = Math.abs(S.dv) <= 5;
    const okPh = Math.abs(S.ph) <= 10;
    syncEl.innerHTML =
      `<span class="sync-item ${okDf ? 'ok' : 'bad'}">${okDf ? '✓' : '×'} |Δf| ${f(Math.abs(S.df), 2)} Hz</span>` +
      `<span class="sync-item ${okDv ? 'ok' : 'bad'}">${okDv ? '✓' : '×'} |ΔV| ${f(Math.abs(S.dv), 1)} %</span>` +
      `<span class="sync-item ${okPh ? 'ok' : 'bad'}">${okPh ? '✓' : '×'} |φ| ${f(Math.abs(S.ph))}°</span>`;
  }
}

function updateStatusPill() {
  const pill = $('#pill');
  const pillText = $('#pill-text');
  if (!pill || !pillText) return;
  const st = getPlantStatus();
  pill.className = `status-pill ${st.cls}`;
  const glyph = pill.querySelector('.status-glyph');
  if (glyph) glyph.textContent = st.glyph;
  pillText.textContent = st.label;
}

function updateAlarmsBanner() {
  const alarms = getAlarms();
  const alEl = $('#al');
  if (!alEl) return;
  alEl.innerHTML = alarms
    .map((a) => {
      const glyph = a.severity === 'crit' ? '✖' : a.severity === 'info' ? '●' : '▲';
      return `<div class="alarm-banner severity-${a.severity}"><span class="alarm-glyph" aria-hidden="true">${glyph}</span><span>${a.text}</span></div>`;
    })
    .join('');
  return alarms;
}

function renderOperatorUi() {
  const op = $('#op');
  const ctl = $('#ctl');
  const toggleBtn = $('#btn-op-toggle');
  if (!op || !ctl) return;

  const O = sim.O;
  ctl.hidden = Boolean(O);
  op.hidden = !O;

  if (toggleBtn) {
    toggleBtn.hidden = Boolean(O);
    if (!O) {
      toggleBtn.textContent = 'Operator mode: start from cold';
      toggleBtn.dataset.o = 'start';
      toggleBtn.className = 'btn-primary-op';
    }
  }

  if (!O) {
    op.innerHTML = '';
    return;
  }

  const stepsHtml = OPERATOR_ACTIONS.map(
    ([key, label], idx) =>
      `<button type="button" class="op-step-btn" data-o="${key}">` +
      `<span class="op-step-num">${idx + 1}</span>` +
      `<span>${label}</span>` +
      `</button>`
  ).join('');

  op.innerHTML =
    `<div class="op-head">` +
    `<div><h2>Control Room: Cold Start</h2><p id="om" class="op-msg" role="status"></p></div>` +
    `<div class="op-btn-group">` +
    `<button type="button" data-o="start">Restart</button>` +
    `<button type="button" class="btn-ghost" data-o="stop">Leave operator mode</button>` +
    `</div>` +
    `</div>` +
    `<div class="op-stats" id="os"></div>` +
    `<div class="op-steps">${stepsHtml}</div>` +
    `<div class="op-sync-deck">` +
    `<div class="synchro-box">` +
    `<svg class="synchro-svg" viewBox="-56 -56 112 112" aria-label="Synchroscope">` +
    `<circle r="48" fill="#0d1720" stroke="#324961" stroke-width="2"/>` +
    `<circle r="41" fill="none" stroke="#1e293b" stroke-width="1" stroke-dasharray="2 5"/>` +
    `<path id="sync-window-arc" d="M-8.3 -47.3 A48 48 0 0 1 8.3 -47.3" fill="none" stroke="#27ae60" stroke-width="6" stroke-linecap="round"/>` +
    `<text x="0" y="-31" style="fill:#86efac;font:600 8px var(--font-mono);text-anchor:middle">SYNC</text>` +
    `<text x="-30" y="3" style="fill:#64748b;font:500 7px var(--font-mono);text-anchor:middle">SLOW</text>` +
    `<text x="30" y="3" style="fill:#64748b;font:500 7px var(--font-mono);text-anchor:middle">FAST</text>` +
    `<g id="needle">` +
    `<line x1="0" y1="10" x2="0" y2="-38" stroke="#f39c12" stroke-width="3.5" stroke-linecap="round"/>` +
    `<polygon points="0,-43 -4,-33 4,-33" fill="#fde68a"/>` +
    `</g>` +
    `<circle r="5" fill="#cbd5e1" stroke="#0a1016" stroke-width="1.5"/>` +
    `</svg>` +
    `<span class="synchro-caption">Synchroscope</span>` +
    `</div>` +
    `<div class="op-sync-controls">` +
    `<div class="op-btn-group">` +
    [
      ['df-', 'Speed lower'],
      ['df+', 'Speed raise'],
      ['dv-', 'Volts lower'],
      ['dv+', 'Volts raise'],
      ['ld-', 'GT load −5 %'],
      ['ld+', 'GT load +5 %']
    ]
      .map(([k, lbl]) => `<button type="button" data-o="${k}">${lbl}</button>`)
      .join('') +
    `</div>` +
    `<p id="oy" class="op-sync-readout"></p>` +
    `</div>` +
    `</div>`;

  updateOperatorStats();
}

function updateOperatorStats() {
  const O = sim.O;
  if (!O) return;
  const om = $('#om');
  const os = $('#os');
  const oy = $('#oy');

  if (om) om.textContent = O.log;
  if (os) {
    os.innerHTML = [
      ['Time', `${O.sec} s`],
      ['Score', `${Math.max(0, O.score)} / 100`],
      ['GT speed', `${f(O.rpm)} rpm`],
      ['ST speed', `${f(O.srpm)} rpm`],
      ['HRSG warm-up', `${f(O.warm * 100)} %`],
      ['Thermal stress', `${f(O.stress)} %`],
      ['Vacuum', `${f(sim.R.p, 1)} kPa`]
    ]
      .map(
        ([label, val]) =>
          `<div class="op-stat"><span class="op-stat-label">${label}</span><span class="op-stat-val">${val}</span></div>`
      )
      .join('');
  }
  if (oy) {
    oy.textContent = `Synchronizing: Δf ${f(S.df, 2)} Hz · ΔV ${f(S.dv, 1)} % · φ ${f(S.ph)}° · GT load ${S.load} %. Goal: ST fully loaded and GT ≥ 95 %.`;
  }

  OPERATOR_ACTIONS.forEach(([key]) => {
    const btn = document.querySelector(`#op [data-o="${key}"]`);
    if (!btn) return;
    const isDone = Boolean(O.done[key]);
    const isReady = isOperatorActionReady(key);
    btn.classList.toggle('is-done', isDone);
    btn.classList.toggle('is-next', isReady);
    btn.classList.toggle('is-locked', !isDone && !isReady);
  });
}

function openEquipmentModal(nodeId) {
  const dlg = $('#dlg');
  const dc = $('#dc');
  const dt = $('#dt');
  const dl = $('#dl');
  const ds = $('#ds');
  if (!dlg || !dc || !dt || !dl || !ds) return;

  openNodeId = nodeId;
  const mKey = modalKeyFor(nodeId);
  const [title, builder, limits] = MODALS[mKey];

  dt.textContent = title;
  dl.textContent = limits;

  if (openModalKey !== mKey || !dc.firstElementChild) {
    openModalKey = mKey;
    dc.innerHTML = builder();
    setActiveModalKey(mKey);
  } else {
    updateModalInPlace(mKey);
  }

  ds.innerHTML =
    `<span>Click outside or press Esc to close.</span>` +
    `<span class="pid-legend-key">Valves/Pumps: bright green/teal = open/running · Breakers: red = closed, green = open</span>`;

  if (!dlg.open) {
    dlg.showModal();
    animateModalOpen(dlg);
  }
  syncStateAnimations();
}

function draw() {
  updateKpiGrid();
  updateControls();
  const alarms = updateAlarmsBanner() || [];
  updateStatusPill();
  updatePfd();
  if (sim.O) updateOperatorStats();
  if (openModalKey) updateModalInPlace(openModalKey);
  syncStateAnimations();
  return alarms;
}

function bindGlobalEvents() {
  // Top nav equipment buttons
  const nav = document.querySelector('.topbar-nav');
  if (nav) {
    nav.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-i]');
      if (btn) openEquipmentModal(btn.dataset.i);
    });
  }

  // PFD click & keyboard
  const pfd = $('#pfd');
  if (pfd) {
    const pick = (e) => {
      const node = e.target.closest('.n');
      if (node && node.dataset.i) openEquipmentModal(node.dataset.i);
    };
    pfd.addEventListener('click', pick);
    pfd.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick(e);
      }
    });
  }

  // Modal close & backdrop click
  const dlg = $('#dlg');
  if (dlg) {
    dlg.addEventListener('close', () => {
      openNodeId = '';
      openModalKey = '';
      setActiveModalKey('');
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }

  // Operator mode toggle button in intro strip
  const opToggle = $('#btn-op-toggle');
  if (opToggle) {
    opToggle.addEventListener('click', () => {
      if (opToggle.dataset.o === 'start') {
        startOperatorMode();
      } else {
        stopOperatorMode();
      }
      renderOperatorUi();
      draw();
    });
  }

  // Operator control room actions
  const op = $('#op');
  if (op) {
    op.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-o]');
      if (!btn) return;
      const k = btn.dataset.o;
      if (k === 'start') {
        startOperatorMode();
        renderOperatorUi();
      } else if (k === 'stop') {
        stopOperatorMode();
        renderOperatorUi();
      } else {
        handleOperatorCommand(k);
      }
      draw();
    });
  }

  // Motion toggle button
  const motionBtn = $('#btn-motion-status');
  if (motionBtn) {
    const updateLabel = () => {
      const label =
        motionMode === 'auto'
          ? `Motion: Auto${isReducedMotion() ? ' (off)' : ''}`
          : motionMode === 'reduced'
            ? 'Motion: Reduced'
            : 'Motion: Full';
      motionBtn.textContent = label;
    };
    updateLabel();
    motionBtn.addEventListener('click', () => {
      if (motionMode === 'auto') {
        motionMode = 'reduced';
        setManualReducedMotion(true);
      } else if (motionMode === 'reduced') {
        motionMode = 'full';
        setManualReducedMotion(false);
      } else {
        motionMode = 'auto';
        setManualReducedMotion(null);
      }
      updateLabel();
      syncStateAnimations();
    });
  }

  // Clear trends / clear journal buttons
  const clearTrendsBtn = $('#btn-clear-trends');
  if (clearTrendsBtn) clearTrendsBtn.addEventListener('click', clearTrends);

  const clearJournalBtn = $('#btn-clear-journal');
  if (clearJournalBtn) clearJournalBtn.addEventListener('click', clearJournal);
}

function boot() {
  buildKpiGrid();
  buildControls();
  buildPfd($('#pfd'));
  renderOperatorUi();
  bindGlobalEvents();

  step();
  const initialAlarms = draw();
  initCharts();
  updateTrendsAndJournal(initialAlarms);
  startAnimationLoop();

  // 100 ms synchroscope phase slip integrator
  setInterval(() => {
    tickSynchroscopePhase();
  }, 100);

  // 1 s simulation, operator state machine, trends, and journal tick
  setInterval(() => {
    if (sim.O) tickOperatorSecond();
    step();
    const alarms = draw();
    updateTrendsAndJournal(alarms);
  }, 1000);
}

boot();
