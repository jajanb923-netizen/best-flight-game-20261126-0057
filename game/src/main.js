// main.js — boot, input, camera modes, game loop, wiring.
// Nusa Wings — Island Hopper. Plain static ES modules, no network calls.
import { CFG } from './config.js';
import { clamp } from './noise.js';
import { buildTerrain, updateOcean, updateClouds, heightAt } from './terrain.js';
import { buildAircraft, updateAircraft } from './aircraft.js';
import { buildRings, updateRings, resetRings } from './rings.js';
import { freshFlightState, stepFlight, normAngle } from './physics.js';
import { freshMission, missionStart, missionTick, missionEvent } from './missions.js';
import { initHUD, updateHUD, showScreen, showEnd } from './hud.js';
import { AudioEngine } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot') || 'none';
const SHOT_MODE = shotName !== 'none' && shotName !== '';

// ---------- Renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd0ee);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 14000);
camera.position.set(-300, 40, -100);

scene.add(new THREE.HemisphereLight(0xcfe5ff, 0x4a6b45, 1.0));
const sunLight = new THREE.DirectionalLight(0xfff2d0, 1.25);
sunLight.position.set(2500, 4000, 3500);
scene.add(sunLight);

const terrain = buildTerrain(scene);
const aircraft = buildAircraft();
scene.add(aircraft.group);
const course = buildRings(scene);

// ---------- State ----------
let flight = freshFlightState();
let mission = freshMission();
let camMode = 'chase'; // chase | cockpit | high | cinematic
let cinematic = null; // {pos, look} for shot=start / title orbit
let paused = false;
let muted = false;
let shotFrozen = false;
let snapCam = true; // snap the camera on the first frame (and on mode changes)
const audio = new AudioEngine();

// Crash particles (canvas sprite burst)
const burstTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,220,120,0.95)');
  grad.addColorStop(0.5, 'rgba(255,120,40,0.7)');
  grad.addColorStop(1, 'rgba(80,80,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
let burst = null;
function spawnBurst(pos) {
  burst = { t: 0, sprites: [] };
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: burstTex, transparent: true, depthWrite: false }),
    );
    s.position.copy(pos);
    s.userData.v = new THREE.Vector3(
      (Math.random() - 0.5) * 26,
      Math.random() * 16 + 4,
      (Math.random() - 0.5) * 26,
    );
    const sc = 6 + Math.random() * 14;
    s.scale.set(sc, sc, 1);
    scene.add(s);
    burst.sprites.push(s);
  }
}
function updateBurst(dt) {
  if (!burst) return;
  burst.t += dt;
  for (const s of burst.sprites) {
    s.position.addScaledVector(s.userData.v, dt);
    s.userData.v.y -= 6 * dt;
    s.material.opacity = Math.max(0, 1 - burst.t / 1.6);
    const sc = s.scale.x + dt * 22;
    s.scale.set(sc, sc, 1);
  }
  if (burst.t > 1.8) {
    for (const s of burst.sprites) scene.remove(s);
    burst = null;
  }
}
function flashScreen() {
  const f = document.getElementById('flash');
  f.style.opacity = '0.85';
  setTimeout(() => (f.style.opacity = '0'), 120);
}

// ---------- Input ----------
const keys = {};
const input = {
  throttleUp: false,
  throttleDown: false,
  pitchIn: 0,
  bankIn: 0,
  flaps: false,
  mouse: { x: 0, y: 0 },
};
let drag = null; // {x0, y0} while dragging on the canvas

function refreshInput() {
  input.throttleUp = !!(keys.KeyW || input.btnThrottleUp);
  input.throttleDown = !!(keys.KeyS || input.btnThrottleDown);
  let pitch = 0;
  if (keys.ArrowUp || keys.KeyI) pitch += 1;
  if (keys.ArrowDown || keys.KeyK) pitch -= 1;
  input.pitchIn = pitch;
  let bank = 0;
  if (keys.KeyA || keys.ArrowLeft) bank += 1;
  if (keys.KeyD || keys.ArrowRight) bank -= 1;
  input.bankIn = bank;
}

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  refreshInput();
  if (e.code === 'KeyC') cycleCamera();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyP') togglePause();
  if (e.code === 'KeyR') restart();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    flight.flaps = !flight.flaps;
    audio.ensure();
    audio.click();
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  audio.ensure();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  refreshInput();
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  drag = { x0: e.clientX, y0: e.clientY, x: 0, y: 0 };
  audio.ensure();
});
addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = (e.clientX - drag.x0) / innerWidth;
  const dy = (e.clientY - drag.y0) / innerHeight;
  // Drag right = bank right (roll negative), drag up = nose up.
  input.mouse.x = clamp(-dx * 2.2, -1, 1);
  input.mouse.y = clamp(-dy * 2.2, -1, 1);
});
addEventListener('pointerup', () => {
  drag = null;
  input.mouse.x = 0;
  input.mouse.y = 0;
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- HUD wiring ----------
initHUD({
  onStart: () => {
    audio.ensure();
    audio.click();
    startSortie();
  },
  onRestart: () => restart(),
  onResume: () => togglePause(),
  onThrottleHold: (up, held) => {
    if (up) input.btnThrottleUp = held;
    else input.btnThrottleDown = held;
    refreshInput();
    audio.ensure();
  },
  onCamera: () => cycleCamera(),
  onMute: () => toggleMute(),
  onFlaps: () => {
    flight.flaps = !flight.flaps;
    audio.ensure();
    audio.click();
  },
});

function cycleCamera() {
  const modes = ['chase', 'cockpit', 'high'];
  const i = modes.indexOf(camMode);
  camMode = modes[(i + 1) % modes.length];
  snapCam = true;
  audio.ensure();
  audio.click();
}
function toggleMute() {
  muted = !muted;
  audio.ensure();
  audio.setMuted(muted);
  document.getElementById('btnMute').textContent = muted ? '🔇 Muted' : '🔊 Sound';
}
function togglePause() {
  if (mission.phase !== 'flying' && mission.phase !== 'paused') return;
  paused = !paused;
  mission.phase = paused ? 'paused' : 'flying';
  showScreen(paused ? 'pause' : 'none');
  audio.ensure();
  audio.click();
}
function startSortie() {
  flight = freshFlightState();
  mission = freshMission();
  missionStart(mission);
  resetRings(course);
  camMode = 'chase';
  cinematic = null;
  paused = false;
  snapCam = true;
  showScreen('none');
  syncAircraftMesh();
}
function restart() {
  audio.ensure();
  audio.click();
  startSortie();
}

function endSortie() {
  showEnd(mission, flight);
  showScreen('end');
  if (mission.phase === 'crashed') {
    audio.crash();
    spawnBurst(new THREE.Vector3(flight.pos.x, Math.max(flight.pos.y, 4), flight.pos.z));
    flashScreen();
  }
}

// ---------- Shot presets ----------
if (SHOT_MODE) {
  shotFrozen = true;
  const preset = applyShot(shotName, { flight, mission, course });
  camMode = preset.camMode;
  if (preset.camPos) {
    cinematic = {
      pos: new THREE.Vector3(...preset.camPos),
      look: new THREE.Vector3(...preset.camLook),
    };
  }
  mission.startTime = performance.now() - mission.elapsed * 1000;
  if (shotName === 'start') {
    showScreen('menu');
  } else {
    showScreen('none');
  }
} else {
  showScreen('menu');
}

// ---------- Per-frame ----------
const clock = new THREE.Clock();
let frame = 0;
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3(-300, 40, -100);

function syncAircraftMesh() {
  const g = aircraft.group;
  g.position.set(flight.pos.x, flight.pos.y, flight.pos.z);
  g.rotation.y = -flight.heading;
  g.rotation.x = flight.roll;
  g.rotation.z = flight.pitch;
}

function updateCamera(dt) {
  const fwd = new THREE.Vector3(
    Math.cos(flight.heading) * Math.cos(flight.pitch),
    Math.sin(flight.pitch),
    Math.sin(flight.heading) * Math.cos(flight.pitch),
  );
  const p = new THREE.Vector3(flight.pos.x, flight.pos.y, flight.pos.z);
  if (camMode === 'cinematic' && cinematic) {
    camera.position.copy(cinematic.pos);
    camera.lookAt(cinematic.look);
    return;
  }
  if (camMode === 'cockpit') {
    camPos.copy(p).addScaledVector(fwd, 2.1);
    camPos.y += 0.85;
    camTarget.copy(p).addScaledVector(fwd, 60);
    camTarget.y += 1;
    if (snapCam) {
      camera.position.copy(camPos);
      snapCam = false;
    } else {
      camera.position.lerp(camPos, 1 - Math.exp(-dt * 18));
    }
    camera.lookAt(camTarget);
    return;
  }
  const dist = camMode === 'high' ? CFG.camera.highDist : CFG.camera.chaseDist;
  const hgt = camMode === 'high' ? CFG.camera.highHeight : CFG.camera.chaseHeight;
  camPos.copy(p).addScaledVector(fwd, -dist);
  camPos.y += hgt;
  // Keep the camera out of the sea and hills.
  const minY = Math.max(heightAt(camPos.x, camPos.z), 0) + 4;
  if (camPos.y < minY) camPos.y = minY;
  if (snapCam) {
    camera.position.copy(camPos);
    snapCam = false;
  } else {
    camera.position.lerp(camPos, 1 - Math.exp(-dt * 4.5));
  }
  camTarget.copy(p).addScaledVector(fwd, 14);
  camTarget.y += 7; // lift the plane above the horizon dial
  camera.lookAt(camTarget);
}

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  frame++;
  const now = performance.now();

  if (!shotFrozen) {
    if (mission.phase === 'flying' && !paused) {
      missionTick(mission, now);
      const events = stepFlight(flight, input, dt);
      for (const ev of events) {
        if (ev.type === 'touchdown') audio.thud();
        if (missionEvent(mission, ev, flight)) endSortie();
      }
      // Ring pass detection
      if (mission.phase === 'flying' && mission.nextRing < CFG.rings.length) {
        const passed = updateRings(
          course,
          new THREE.Vector3(flight.pos.x, flight.pos.y, flight.pos.z),
          mission.nextRing,
          dt,
          t,
        );
        if (passed >= 0) {
          audio.chime();
          if (missionEvent(mission, { type: 'ring' }, flight)) endSortie();
        }
      }
    } else {
      // Idle ring animation on menus / end screens.
      updateRings(
        course,
        new THREE.Vector3(flight.pos.x, flight.pos.y, flight.pos.z),
        mission.nextRing,
        dt,
        t,
      );
    }
  } else {
    // Frozen shot: still pulse the rings visually.
    updateRings(
      course,
      new THREE.Vector3(flight.pos.x, flight.pos.y, flight.pos.z),
      mission.nextRing,
      dt,
      t,
    );
  }

  // Title screen (no shot): slow orbit around the parked plane.
  if (mission.phase === 'title' && !SHOT_MODE) {
    const a = t * 0.08;
    cinematic = {
      pos: new THREE.Vector3(
        flight.pos.x + Math.cos(a) * 46,
        12 + Math.sin(t * 0.3) * 2,
        flight.pos.z + Math.sin(a) * 46,
      ),
      look: new THREE.Vector3(flight.pos.x, 4, flight.pos.z),
    };
    camMode = 'cinematic';
  }

  syncAircraftMesh();
  updateAircraft(aircraft, flight.throttle, t, dt);
  updateCamera(dt);
  updateOcean(terrain.ocean, t, frame);
  updateClouds(terrain.clouds, dt);
  terrain.lighthouseLamp.material.color.setHex(Math.sin(t * 2.4) > 0 ? 0xfff2a0 : 0x8a7a40);
  updateBurst(dt);

  if (mission.phase !== 'title') {
    updateHUD(
      flight,
      mission,
      camMode,
      mission.nextRing < CFG.rings.length ? CFG.rings[mission.nextRing] : null,
      now,
    );
  }
  audio.update(flight.throttle, flight.speed, mission.phase === 'flying' && !paused);

  renderer.render(scene, camera);
}
// Read-only state handle for automated verification (not shown in the UI).
window.__nusa = {
  get flight() {
    return flight;
  },
  get mission() {
    return mission;
  },
  get camMode() {
    return camMode;
  },
  get rendererInfo() {
    return renderer.info.render;
  },
};
syncAircraftMesh();
loop();
