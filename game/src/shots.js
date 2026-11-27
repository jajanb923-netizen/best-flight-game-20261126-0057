// shots.js — staged screenshot presets (?shot=start|play|ring|landing|none).
// Each preset puts the game into a real, deterministic state through the same
// render loop and HUD — no fake overlays, no debug text. Physics is frozen
// while a shot preset is active so the frame is identical on every load.
import { CFG } from './config.js';

const D2R = Math.PI / 180;

function place(flight, mission, o) {
  flight.pos.x = o.x;
  flight.pos.y = o.y;
  flight.pos.z = o.z;
  flight.heading = o.headingDeg * D2R;
  flight.pitch = o.pitch ?? 0;
  flight.roll = o.roll ?? 0;
  flight.speed = o.speed ?? 0;
  flight.throttle = o.throttle ?? 0;
  flight.flaps = o.flaps ?? false;
  flight.fuel = o.fuel ?? 100;
  flight.damage = o.damage ?? 0;
  flight.onGround = o.onGround ?? false;
  flight.airborne = o.airborne ?? false;
  flight.tookOff = o.tookOff ?? false;
  flight.vspeed = o.vspeed ?? 0;
  mission.phase = o.phase ?? 'flying';
  mission.ringsCleared = o.rings ?? 0;
  mission.nextRing = o.rings ?? 0;
  mission.score = o.score ?? 0;
  mission.ringScore = (o.rings ?? 0) * CFG.score.ring;
  mission.elapsed = o.elapsed ?? 0;
  mission.checklist = mission.checklist.map((_, i) => {
    if (i === 0) return !!o.tookOff;
    if (i >= 1 && i <= 5) return i <= (o.rings ?? 0);
    if (i === 6) return !!o.landed;
    return false;
  });
}

// Returns { camMode, cinematic } for the main loop.
export function applyShot(name, ctx) {
  const { flight, mission, course } = ctx;
  // Clear any ring-passed visuals first.
  for (const r of course.rings) {
    const u = r.userData;
    u.passed = false;
    u.flash = 0;
    u.torus.material.emissive.setHex(0x8a5c00);
    u.torus.material.emissiveIntensity = 0.55;
    u.glow.material.opacity = 0.1;
  }
  mission.banner = '';
  mission.bannerUntil = 0;

  switch (name) {
    case 'start': {
      // Parked on the runway, title menu open, low 3/4 cinematic camera.
      // Camera NW of the plane looking south: plane at the left edge, clear of
      // the menu, with the runway, town and sea behind it.
      place(flight, mission, {
        x: -260, y: 3, z: 0, headingDeg: 0, speed: 0, throttle: 0,
        onGround: true, phase: 'title', rings: 0, score: 0, elapsed: 0, fuel: 100,
      });
      return {
        camMode: 'cinematic',
        camPos: [-300, 8, -35],
        camLook: [-273, 4, 35],
        showMenu: true,
      };
    }
    case 'play': {
      // Mid-flight, banking toward ring 1, ~560 ft, full HUD. Plane sits
      // ~180 m out from the ring so the gate reads large in the frame.
      place(flight, mission, {
        x: 800, y: 170, z: -250, headingDeg: -33.7, pitch: 0.05, roll: 0.3,
        speed: 55, throttle: 0.75, airborne: true, tookOff: true,
        phase: 'flying', rings: 0, score: 0, elapsed: 95, fuel: 78, vspeed: 2.5,
      });
      return { camMode: 'chase', showMenu: false };
    }
    case 'ring': {
      // Approaching golden ring 2 — ring large in frame, plane in front of it.
      const r1 = course.rings[0];
      r1.userData.passed = true;
      r1.userData.torus.material.emissive.setHex(0x2fae4a);
      r1.userData.torus.material.emissiveIntensity = 1.2;
      place(flight, mission, {
        x: 1760, y: 195, z: 600, headingDeg: 29, pitch: 0.02, roll: 0.15,
        speed: 60, throttle: 0.8, airborne: true, tookOff: true,
        phase: 'flying', rings: 1, score: 200, elapsed: 150, fuel: 62, vspeed: 1.5,
      });
      mission.banner = 'Ring 1 cleared! +200';
      mission.bannerUntil = performance.now() + 60000; // frozen frame keeps it up
      return { camMode: 'chase', showMenu: false };
    }
    case 'landing': {
      // Final approach to runway 09, flaps down, runway dead ahead.
      place(flight, mission, {
        x: -420, y: 42, z: 10, headingDeg: 0, pitch: -0.05, roll: 0,
        speed: 32, throttle: 0.35, flaps: true, airborne: true, tookOff: true,
        phase: 'flying', rings: 5, score: 1000, elapsed: 262, fuel: 30, vspeed: -2.8,
      });
      return { camMode: 'chase', showMenu: false };
    }
    default:
      return { camMode: 'chase', showMenu: true };
  }
}
