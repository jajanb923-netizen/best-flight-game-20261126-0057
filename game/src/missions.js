// missions.js — the sortie state machine + scoring.
// Phases: title -> flying -> (paused) -> landed | crashed | ditched | complete.
// Score = rings (200 each) + landing quality (up to 300) + time bonus (up to 300).
import { CFG } from './config.js';
import { landingQuality } from './physics.js';

export const CHECKS = ['Take off', 'Ring 1', 'Ring 2', 'Ring 3', 'Ring 4', 'Ring 5', 'Land'];

export function freshMission() {
  return {
    phase: 'title', // title | flying | paused | landed | crashed | ditched | complete
    ringsCleared: 0,
    nextRing: 0,
    score: 0,
    ringScore: 0,
    landingScore: 0,
    timeBonus: 0,
    landingQ: 0,
    startTime: 0,
    elapsed: 0,
    endReason: '',
    banner: '',
    bannerUntil: 0,
    checklist: CHECKS.map(() => false),
    events: [], // transient UI events for this frame
  };
}

export function missionStart(m) {
  m.phase = 'flying';
  m.startTime = performance.now();
  m.elapsed = 0;
  m.ringsCleared = 0;
  m.nextRing = 0;
  m.score = 0;
  m.ringScore = 0;
  m.landingScore = 0;
  m.timeBonus = 0;
  m.checklist = CHECKS.map(() => false);
}

export function missionTick(m, now) {
  if (m.phase === 'flying') m.elapsed = (now - m.startTime) / 1000;
}

// Handle one physics event; returns true if the sortie ended.
export function missionEvent(m, ev, flight) {
  switch (ev.type) {
    case 'takeoff':
      m.checklist[0] = true;
      showBanner(m, 'Airborne! Fly the rings, then land back on runway 09');
      return false;
    case 'ring': {
      m.ringsCleared++;
      m.checklist[m.ringsCleared] = true; // index 1..5 = rings
      m.ringScore += CFG.score.ring;
      m.score += CFG.score.ring;
      m.nextRing = m.ringsCleared;
      showBanner(m, `Ring ${m.ringsCleared} cleared! +${CFG.score.ring}`);
      return false;
    }
    case 'touchdown': {
      const q = landingQuality(ev);
      m.landingQ = q;
      m.landingScore = Math.round(q * CFG.score.landingMax);
      m.checklist[6] = true;
      if (ev.hard) {
        showBanner(m, `Hard touchdown! Damage +${Math.round(flight.damage)}% — landing ${grade(q)}`);
      } else {
        showBanner(m, `Touchdown — ${grade(q)} landing!`);
      }
      return false;
    }
    case 'stopped': {
      const timeBonus = Math.max(
        0,
        Math.round(CFG.score.timeBonusMax * (1 - m.elapsed / (CFG.score.timeParSec * 2))),
      );
      m.timeBonus = timeBonus;
      m.score += m.landingScore + timeBonus;
      m.phase = m.ringsCleared >= CFG.rings.length ? 'complete' : 'landed';
      m.endReason =
        m.phase === 'complete'
          ? 'All 5 rings cleared and back on the strip — mission complete!'
          : 'Landed safely, but some rings were missed.';
      return true;
    }
    case 'ditch': {
      m.timeBonus = 0;
      m.score += CFG.score.ditchPartial;
      m.phase = 'ditched';
      m.endReason = 'Gentle water ditching — the floats held. Partial score kept.';
      return true;
    }
    case 'terrainHit': {
      showBanner(m, `Terrain strike! Damage ${Math.round(flight.damage)}%`);
      return false;
    }
    case 'engineOut': {
      showBanner(m, 'Fuel empty! Glide her down — find the runway or calm water');
      return false;
    }
    case 'crash': {
      m.phase = 'crashed';
      m.endReason = crashReason(ev.reason);
      return true;
    }
    default:
      return false;
  }
}

function grade(q) {
  if (q >= 0.9) return 'PERFECT';
  if (q >= 0.75) return 'GREAT';
  if (q >= 0.55) return 'GOOD';
  if (q >= 0.35) return 'ROUGH';
  return 'SURVIVED';
}

function crashReason(reason) {
  switch (reason) {
    case 'water':
      return 'Ditched too hard — the floats broke up on impact.';
    case 'terrain':
      return 'Flew into the hills of Pulau Nusa.';
    case 'hard landing':
      return 'The landing broke the airframe apart.';
    case 'airframe':
      return 'Airframe damage reached 100%.';
    default:
      return 'The sortie ended in a crash.';
  }
}

function showBanner(m, text) {
  m.banner = text;
  m.bannerUntil = performance.now() + 3200;
}

export function fmtTime(sec) {
  const s = Math.floor(sec);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function fmtDist(m) {
  if (m >= 1000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m)} m`;
}
