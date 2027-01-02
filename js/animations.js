// CycleForge animation engine using GSAP 3 (when loaded) + requestAnimationFrame.
// Drives mass-flow-scaled dashes, spinning rotors, thermal cues, drum water levels,
// alarm pulses, and damped synchroscope needle motion with prefers-reduced-motion support.

import { S, T, sim, cl, isSyncWindowOk } from './physics.js';
import { getFlowSpeeds } from './scada-mimic.js';

const mediaReduced = window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false, addEventListener: () => {} };

let manualReduced = null; // null = auto, true = reduced, false = full
let rafId = null;
let lastFrameTime = 0;

// Continuous phase accumulators so speed changes never stutter or jump
const pipeOffsets = new Array(17).fill(0);
let modalPipeOffset = 0;

const rotorAngles = {
  gt: 0,
  gt3: 0,
  st: 0,
  gen: 0,
  gen2: 0,
  fwp: 0,
  cw: 0,
  accL: 0,
  accR: 0
};
const accModalFanAngle = { value: 0 };

// Damped synchroscope needle state
let needleAngle = 0;
let needleVel = 0;
let openModalKey = '';
let wasTripped = false;

const hasGsap = () => typeof window !== 'undefined' && Boolean(window.gsap);

export function isReducedMotion() {
  if (manualReduced !== null) return manualReduced;
  return Boolean(mediaReduced.matches);
}

export function setManualReducedMotion(mode) {
  manualReduced = mode;
  document.documentElement.classList.toggle('reduced-motion', isReducedMotion());
  if (isReducedMotion()) {
    resetAmbientMotion();
  }
}

export function setActiveModalKey(key) {
  openModalKey = key || '';
}

function resetAmbientMotion() {
  const gs = hasGsap() ? window.gsap : null;
  document.querySelectorAll('.n .halo').forEach((el) => {
    if (gs) gs.killTweensOf(el);
    el.style.opacity = '';
  });
}

function animateFrame(now) {
  const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
  lastFrameTime = now;

  const reduced = isReducedMotion();
  const { R, trip, O } = sim;

  if (!reduced) {
    // 1. Directional animated flow on main #pfd scaled to mass/power flow
    const speeds = getFlowSpeeds();
    for (let i = 0; i < speeds.length; i++) {
      const sp = speeds[i];
      if (sp > 0) {
        pipeOffsets[i] = (pipeOffsets[i] - sp * 52 * dt) % 16;
        const pEl = document.getElementById(`p${i}`);
        if (pEl) pEl.setAttribute('stroke-dashoffset', pipeOffsets[i].toFixed(2));
      }
    }

    // 2. Modal P&ID directional flow dashes
    if (openModalKey) {
      const modalSpeed =
        openModalKey === 'gt'
          ? cl(R.air / 600, 0.3, 1.4)
          : openModalKey === 'hrsg' || openModalKey === 'st' || openModalKey === 'acc'
            ? cl(R.steam / 100, 0.3, 1.4)
            : cl(R.net / 350, 0.3, 1.3);
      modalPipeOffset = (modalPipeOffset - modalSpeed * 42 * dt) % 14;
      const pidPaths = document.querySelectorAll('#dc .pid-pipe-flow:not(.off)');
      for (let i = 0; i < pidPaths.length; i++) {
        pidPaths[i].setAttribute('stroke-dashoffset', modalPipeOffset.toFixed(2));
      }
    }

    // 3. Rotating equipment proportional to operating speed / load
    const gtSpeed = !trip.gt && (R.air > 0 || (O && O.rpm > 0))
      ? (O ? O.rpm / 3000 : cl(0.65 + (S.load / 100) * 0.55, 0.4, 1.3))
      : 0;
    const stSpeed = !trip.st && (R.st > 0 || (O && O.srpm > 0))
      ? (O ? O.srpm / 3000 : cl(R.st / 120, 0.4, 1.3))
      : 0;
    const accSpeed =
      S.fans > 0 && (!O || O.done.vac) ? cl((S.spd / 100) * (S.fans / 30), 0.15, 1.5) : 0;
    const fwpSpeed = !T.pump && !trip.gt && R.steam > 0 ? 1 : 0;

    rotorAngles.gt = (rotorAngles.gt + gtSpeed * 180 * dt) % 360;
    rotorAngles.gt3 = (rotorAngles.gt3 + gtSpeed * 220 * dt) % 360;
    rotorAngles.gen = (rotorAngles.gen + (R.gt > 0 ? 160 : gtSpeed * 40) * dt) % 360;
    rotorAngles.st = (rotorAngles.st + stSpeed * 200 * dt) % 360;
    rotorAngles.gen2 = (rotorAngles.gen2 + (R.st > 0 ? 160 : stSpeed * 40) * dt) % 360;
    rotorAngles.fwp = (rotorAngles.fwp + fwpSpeed * 240 * dt) % 360;
    rotorAngles.cw = (rotorAngles.cw + (O && !O.done.cw ? 0 : 190) * dt) % 360;
    rotorAngles.accL = (rotorAngles.accL + accSpeed * 260 * dt) % 360;
    rotorAngles.accR = (rotorAngles.accR + accSpeed * 260 * dt) % 360;

    const setRot = (id, angle) => {
      const el = document.getElementById(id);
      if (el) el.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    };
    setRot('rot-gt', rotorAngles.gt);
    setRot('rot-gt3', rotorAngles.gt3);
    setRot('rot-gen', rotorAngles.gen);
    setRot('rot-st', rotorAngles.st);
    setRot('rot-gen2', rotorAngles.gen2);
    setRot('rot-fwp', rotorAngles.fwp);
    setRot('rot-cw', rotorAngles.cw);
    setRot('acc-fan-l', rotorAngles.accL);
    setRot('acc-fan-r', rotorAngles.accR);

    // ACC modal fans (all active cells out of 30)
    if (openModalKey === 'acc' && S.fans > 0 && (!O || O.done.vac)) {
      accModalFanAngle.value = (accModalFanAngle.value + (S.spd / 100) * 320 * dt) % 360;
      const rotStr = `rotate(${accModalFanAngle.value.toFixed(1)}deg)`;
      for (let i = 0; i < S.fans; i++) {
        const fg = document.getElementById(`pid-fan-${i}`);
        if (fg) fg.style.transform = rotStr;
      }
    }

    // 4. Combustor flame flicker & exhaust plume subtle breathing
    const flameOuter = document.getElementById('flame-outer');
    const flameInner = document.getElementById('flame-inner');
    if (flameOuter && flameInner) {
      if (R.fuel > 0) {
        const pulse = 0.88 + Math.sin(now * 0.018) * 0.1 + Math.cos(now * 0.031) * 0.05;
        const scale = cl(0.65 + (R.fuel / 18) * 0.42, 0.65, 1.15) * pulse;
        flameOuter.style.transformOrigin = '50px 36px';
        flameOuter.style.transform = `scale(${scale.toFixed(3)})`;
        flameOuter.setAttribute('opacity', cl(0.6 + R.fuel / 25, 0.6, 0.96).toFixed(2));
        flameInner.style.transformOrigin = '50px 34px';
        flameInner.style.transform = `scale(${(scale * 0.95).toFixed(3)})`;
        flameInner.setAttribute('opacity', '0.9');
      } else {
        flameOuter.setAttribute('opacity', '0');
        flameInner.setAttribute('opacity', '0');
      }
    }

    const plume = document.getElementById('stack-plume');
    if (plume) {
      if (R.air > 0) {
        const drift = Math.sin(now * 0.0024) * 3.5;
        const op = cl(0.28 + R.duct * 0.12 + R.air / 1400, 0.25, 0.72);
        plume.style.transform = `translate(${drift.toFixed(2)}px, ${(-Math.abs(drift) * 0.4).toFixed(2)}px)`;
        plume.setAttribute('opacity', op.toFixed(2));
      } else {
        plume.setAttribute('opacity', '0');
      }
    }
  }

  // 5. Damped synchroscope needle (always runs so operator sees real angle)
  const needle = document.getElementById('needle');
  if (needle) {
    // Shortest-arc difference on [-180, 180]
    let diff = ((S.ph - needleAngle + 540) % 360) - 180;
    if (reduced) {
      needleAngle = S.ph;
      needleVel = 0;
    } else {
      const stiffness = 110;
      const damping = 16;
      needleVel += (diff * stiffness - needleVel * damping) * dt;
      needleAngle += needleVel * dt;
      needleAngle = ((needleAngle + 540) % 360) - 180;
    }
    needle.setAttribute('transform', `rotate(${needleAngle.toFixed(2)})`);

    const syncArc = document.getElementById('sync-window-arc');
    if (syncArc) {
      const ok = isSyncWindowOk();
      syncArc.setAttribute('stroke', ok ? '#4ade80' : '#27ae60');
      syncArc.setAttribute('opacity', ok ? '1' : '0.45');
    }
  }

  rafId = requestAnimationFrame(animateFrame);
}

export function startAnimationLoop() {
  if (rafId !== null) return;
  document.documentElement.classList.toggle('reduced-motion', isReducedMotion());
  mediaReduced.addEventListener('change', () => {
    document.documentElement.classList.toggle('reduced-motion', isReducedMotion());
  });
  lastFrameTime = 0;
  rafId = requestAnimationFrame(animateFrame);
}

export function syncStateAnimations() {
  const { R, lvl, trip } = sim;
  const reduced = isReducedMotion();
  const gs = hasGsap() ? window.gsap : null;

  // Duct burner thermal glow on main PFD
  const ductGlow = document.getElementById('duct-glow');
  if (ductGlow) {
    const targetOp = R.duct > 0 ? cl(0.28 + R.duct * 0.18, 0.25, 0.92) : 0;
    if (gs && !reduced) {
      gs.to(ductGlow, { attr: { opacity: targetOp }, duration: 0.4, overwrite: 'auto' });
    } else {
      ductGlow.setAttribute('opacity', String(targetOp));
    }
  }

  // Smooth HP/IP/LP drum water levels inside HRSG modal
  if (openModalKey === 'hrsg') {
    for (let i = 0; i < 3; i++) {
      const rect = document.getElementById(`pid-drum-water-${i}`);
      const surf = document.getElementById(`pid-drum-surf-${i}`);
      const h = cl(20 + lvl[i] / 22, 2, 38);
      const y = 112 - h;
      const color = lvl[i] < -300 ? '#ef4444' : Math.abs(lvl[i]) > 200 ? '#f39c12' : '#1abc9c';
      if (rect) {
        if (gs && !reduced) {
          gs.to(rect, { attr: { y, height: h, fill: color }, duration: 0.55, ease: 'power2.out', overwrite: 'auto' });
        } else {
          rect.setAttribute('y', String(y));
          rect.setAttribute('height', String(h));
          rect.setAttribute('fill', color);
        }
      }
      if (surf) {
        if (gs && !reduced) {
          gs.to(surf, { attr: { y1: y, y2: y }, duration: 0.55, ease: 'power2.out', overwrite: 'auto' });
        } else {
          surf.setAttribute('y1', String(y));
          surf.setAttribute('y2', String(y));
        }
      }
    }
  }

  // Smooth alarm/trip pulsing highlight on .n.bad / .n.warn nodes
  document.querySelectorAll('.n').forEach((node) => {
    const halo = node.querySelector('.halo');
    if (!halo) return;
    const isBad = node.classList.contains('bad');
    const isWarn = node.classList.contains('warn');

    if (isBad || isWarn) {
      const stroke = isBad ? '#ef4444' : '#f39c12';
      const fill = isBad ? 'rgba(239,68,68,0.12)' : 'rgba(243,156,18,0.10)';
      halo.setAttribute('stroke', stroke);
      halo.setAttribute('fill', fill);
      if (gs && !reduced) {
        if (!halo.dataset.pulsing) {
          halo.dataset.pulsing = '1';
          gs.to(halo, {
            opacity: 0.25,
            duration: isBad ? 0.55 : 0.9,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut'
          });
        }
      } else {
        halo.style.opacity = '0.9';
      }
    } else {
      if (halo.dataset.pulsing) {
        delete halo.dataset.pulsing;
        if (gs) gs.killTweensOf(halo);
      }
      halo.removeAttribute('stroke');
      halo.removeAttribute('fill');
      halo.style.opacity = '';
    }
  });

  // Update status pill emphasis only when transitioning into a trip state
  const isTripped = Boolean(trip.gt || trip.st);
  const pill = document.getElementById('pill');
  if (pill && gs && !reduced && isTripped && !wasTripped) {
    gs.fromTo(pill, { scale: 1.06 }, { scale: 1, duration: 0.28, ease: 'power2.out', overwrite: 'auto' });
  }
  wasTripped = isTripped;
}

export function animateModalOpen(dialogEl) {
  if (!dialogEl || isReducedMotion() || !hasGsap()) return;
  window.gsap.fromTo(
    dialogEl,
    { opacity: 0, y: 12, scale: 0.985 },
    { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power2.out', clearProps: 'transform' }
  );
}
