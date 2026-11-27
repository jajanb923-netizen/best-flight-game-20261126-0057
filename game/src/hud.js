// hud.js — DOM HUD: instruments, compass tape, artificial horizon canvas,
// checklist, banner, menu / pause / end screens. All lit, glassy panels.
import { fmtTime, fmtDist, CHECKS } from './missions.js';
import { clamp } from './noise.js';
import { CFG } from './config.js';

const $ = (id) => document.getElementById(id);

export function compassDeg(headingRad) {
  const fx = Math.cos(headingRad);
  const fz = Math.sin(headingRad);
  return ((Math.atan2(fx, -fz) * 180) / Math.PI + 360) % 360;
}

export function initHUD(cb) {
  $('btnStart').addEventListener('click', () => cb.onStart());
  $('btnRestart').addEventListener('click', () => cb.onRestart());
  $('btnRestart2').addEventListener('click', () => cb.onRestart());
  $('btnResume').addEventListener('click', () => cb.onResume());
  $('btnThrottleUp').addEventListener('mousedown', () => cb.onThrottleHold(true, true));
  $('btnThrottleUp').addEventListener('mouseup', () => cb.onThrottleHold(true, false));
  $('btnThrottleUp').addEventListener('mouseleave', () => cb.onThrottleHold(true, false));
  $('btnThrottleDown').addEventListener('mousedown', () => cb.onThrottleHold(false, true));
  $('btnThrottleDown').addEventListener('mouseup', () => cb.onThrottleHold(false, false));
  $('btnThrottleDown').addEventListener('mouseleave', () => cb.onThrottleHold(false, false));
  $('btnCamera').addEventListener('click', () => cb.onCamera());
  $('btnMute').addEventListener('click', () => cb.onMute());
  $('btnFlaps').addEventListener('click', () => cb.onFlaps());
  // Checklist skeleton
  const ul = $('checklist');
  ul.innerHTML = '';
  CHECKS.forEach((c, i) => {
    const li = document.createElement('li');
    li.id = `check-${i}`;
    li.innerHTML = `<span class="tick">○</span> ${c}`;
    ul.appendChild(li);
  });
}

export function showScreen(name) {
  // name: 'menu' | 'none' | 'pause' | 'end'
  $('menu').classList.toggle('hidden', name !== 'menu');
  $('pauseMenu').classList.toggle('hidden', name !== 'pause');
  $('endScreen').classList.toggle('hidden', name !== 'end');
  $('hud').classList.toggle('hidden', name === 'menu');
}

export function showEnd(mission, flight) {
  const el = $('endScreen');
  $('endTitle').textContent =
    mission.phase === 'complete'
      ? 'MISSION COMPLETE'
      : mission.phase === 'crashed'
        ? 'CRASHED'
        : mission.phase === 'ditched'
          ? 'DITCHED IN THE SEA'
          : 'LANDED';
  $('endReason').textContent = mission.endReason;
  const rows = [
    ['Rings cleared', `${mission.ringsCleared} / 5 — ${mission.ringScore} pts`],
    ['Landing quality', `${Math.round(mission.landingQ * 100)}% — ${mission.landingScore} pts`],
    ['Time bonus', `${mission.timeBonus} pts (${fmtTime(mission.elapsed)})`],
    ['Damage', `${Math.round(flight.damage)}%`],
    ['Fuel left', `${Math.round(flight.fuel)}%`],
  ];
  $('endRows').innerHTML = rows
    .map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`)
    .join('');
  $('endScore').textContent = mission.score;
  el.classList.remove('hidden');
}

export function updateHUD(flight, mission, camMode, nextRingPos, now) {
  const kt = Math.round(flight.speed * 1.94384);
  $('speedVal').textContent = kt;
  $('throttleFill').style.width = `${Math.round(flight.throttle * 100)}%`;
  $('throttleVal').textContent = `${Math.round(flight.throttle * 100)}%`;
  $('flapsState').textContent = flight.flaps ? 'FLAPS DOWN' : 'FLAPS UP';
  $('flapsState').classList.toggle('on', flight.flaps);

  const altFt = Math.max(0, Math.round((flight.pos.y - 0) * 3.28084));
  $('altVal').textContent = altFt.toLocaleString('en-US');
  const vsi = Math.round(flight.vspeed * 196.85); // m/s -> ft/min
  $('vsiVal').textContent = `${vsi >= 0 ? '+' : ''}${vsi.toLocaleString('en-US')}`;
  $('vsiVal').className = vsi > 100 ? 'up' : vsi < -100 ? 'down' : '';

  $('fuelFill').style.width = `${flight.fuel}%`;
  $('fuelFill').classList.toggle('low', flight.fuel < CFG.fuel.lowWarn);
  $('fuelText').textContent = `${Math.round(flight.fuel)}%`;
  $('dmgFill').style.width = `${flight.damage}%`;
  $('dmgFill').classList.toggle('high', flight.damage > 50);
  $('dmgText').textContent = `${Math.round(flight.damage)}%`;

  $('scoreVal').textContent = mission.score;
  $('timerVal').textContent = fmtTime(mission.elapsed);
  $('camVal').textContent = camMode.toUpperCase();

  // Checklist
  mission.checklist.forEach((done, i) => {
    const li = $(`check-${i}`);
    if (!li) return;
    li.classList.toggle('done', done);
    li.querySelector('.tick').textContent = done ? '✓' : '○';
  });

  // Next-ring navigation
  const nav = $('ringNav');
  if (nextRingPos && mission.phase === 'flying') {
    const dx = nextRingPos.x - flight.pos.x;
    const dy = nextRingPos.y - flight.pos.y;
    const dz = nextRingPos.z - flight.pos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const bearing = Math.atan2(dx, -dz);
    const rel = ((bearing - flight.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const deg = (rel * 180) / Math.PI;
    $('ringArrow').style.transform = `rotate(${deg.toFixed(0)}deg)`;
    $('ringDist').textContent = `RING ${mission.nextRing + 1} · ${fmtDist(dist)}`;
    nav.classList.remove('hidden');
  } else {
    nav.classList.add('hidden');
  }

  // Banner
  const banner = $('banner');
  if (mission.banner && now < mission.bannerUntil) {
    banner.textContent = mission.banner;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }

  // Low-fuel / stall warnings in the help line
  const warn = [];
  if (flight.fuel < CFG.fuel.lowWarn && flight.fuel > 0) warn.push('⚠ LOW FUEL');
  if (flight.fuel <= 0) warn.push('⚠ FUEL EMPTY — GLIDE!');
  if (!flight.onGround && flight.speed < CFG.flight.stallSpeed) warn.push('⚠ STALL — NOSE DOWN, ADD POWER');
  if (flight.damage > 60) warn.push('⚠ HEAVY DAMAGE');
  const warnEl = $('warnLine');
  warnEl.textContent = warn.join('   ');
  warnEl.classList.toggle('hidden', warn.length === 0);

  drawCompass(compassDeg(flight.heading));
  drawHorizon(flight.roll, flight.pitch);
}

function drawCompass(headingDeg) {
  const c = $('compass');
  const g = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(8,18,32,0.72)';
  g.fillRect(0, 0, W, H);
  const pxPerDeg = W / 120; // show 120 deg of tape
  const cx = W / 2;
  g.font = 'bold 13px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Step over ABSOLUTE headings so a label lands on every 15° no matter
  // what the current heading is (offset stepping missed them when the
  // heading was not itself a multiple of 5).
  for (let hd = Math.floor((headingDeg - 60) / 5) * 5; hd <= headingDeg + 60; hd += 5) {
    const hdn = ((hd % 360) + 360) % 360;
    const x = cx + (hd - headingDeg) * pxPerDeg;
    const major = hdn % 15 === 0;
    g.strokeStyle = major ? '#ffd23e' : 'rgba(255,255,255,0.75)';
    g.lineWidth = major ? 2 : 1;
    g.beginPath();
    g.moveTo(x, 6);
    g.lineTo(x, major ? 20 : 13);
    g.stroke();
    if (major) {
      const label =
        hdn === 0 ? 'N' : hdn === 90 ? 'E' : hdn === 180 ? 'S' : hdn === 270 ? 'W' : String(hdn);
      g.fillStyle = hdn % 90 === 0 ? '#ffd23e' : '#ffffff';
      g.fillText(label, x, 30);
    }
  }
  // centre caret + readout
  g.fillStyle = '#ffd23e';
  g.beginPath();
  g.moveTo(cx - 7, 0);
  g.lineTo(cx + 7, 0);
  g.lineTo(cx, 7);
  g.fill();
  g.font = 'bold 12px sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText(`${Math.round(headingDeg)}°`, cx, H - 6);
}

function drawHorizon(roll, pitch) {
  const c = $('horizon');
  const g = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const cx = W / 2;
  const cy = H / 2;
  const R = W / 2 - 2;
  g.clearRect(0, 0, W, H);
  // Clip to the round dial
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.clip();
  g.translate(cx, cy);
  g.rotate(-roll);
  const pitchPx = clamp(pitch, -0.6, 0.6) * 90;
  g.translate(0, pitchPx);
  // Sky / ground
  g.fillStyle = '#2f8fd6';
  g.fillRect(-R - 10, -R - 120, (R + 10) * 2, R + 120);
  g.fillStyle = '#8a5a28';
  g.fillRect(-R - 10, 0, (R + 10) * 2, R + 120);
  // Horizon line
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-R - 10, 0);
  g.lineTo(R + 10, 0);
  g.stroke();
  // Pitch ladder
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 1.5;
  for (const p of [-0.3, -0.15, 0.15, 0.3]) {
    const y = -p * 90;
    g.beginPath();
    g.moveTo(-22, y);
    g.lineTo(22, y);
    g.stroke();
  }
  g.restore();
  // Dial ring
  g.strokeStyle = '#e8e8e8';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.stroke();
  // Fixed aircraft symbol (orange chevron)
  g.strokeStyle = '#ff7f1a';
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx - 34, cy + 4);
  g.lineTo(cx - 8, cy);
  g.lineTo(cx + 8, cy);
  g.lineTo(cx + 34, cy + 4);
  g.stroke();
  g.fillStyle = '#ff7f1a';
  g.beginPath();
  g.arc(cx, cy, 4, 0, Math.PI * 2);
  g.fill();
  // Bank pointer
  g.save();
  g.translate(cx, cy);
  g.rotate(-roll);
  g.fillStyle = '#ffd23e';
  g.beginPath();
  g.moveTo(-6, -R + 2);
  g.lineTo(6, -R + 2);
  g.lineTo(0, -R + 12);
  g.fill();
  g.restore();
}
