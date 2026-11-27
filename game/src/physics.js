// physics.js — arcade-but-honest flight model.
// State is a plain object owned by main.js; step() mutates it and returns
// a list of events for the mission layer (touchdown, crash, ditch, ...).
import { CFG } from './config.js';
import { clamp } from './noise.js';
import { heightAt, isOnRunway } from './terrain.js';

export function freshFlightState() {
  const s = CFG.start;
  return {
    pos: { x: s.x, y: s.y, z: s.z },
    heading: (s.headingDeg * Math.PI) / 180, // rad, 0 = +X (east)
    pitch: 0,
    roll: 0,
    speed: 0, // m/s
    vspeed: 0, // m/s, + up
    throttle: 0,
    flaps: false,
    fuel: CFG.fuel.capacity,
    damage: 0,
    onGround: true,
    airborne: false,
    tookOff: false,
    engineOut: false,
    time: 0,
  };
}

// input: { throttleUp, throttleDown, pitchIn (-1..1), bankIn (-1..1),
//          flaps, mouse: {x, y} in -1..1 }
// Returns events: [{type, ...}]
export function stepFlight(st, input, dt) {
  const F = CFG.flight;
  const events = [];
  if (dt <= 0) return events;
  dt = Math.min(dt, 0.05);
  st.time += dt;

  // --- Throttle ---
  if (input.throttleUp) st.throttle = clamp(st.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) st.throttle = clamp(st.throttle - dt * 0.55, 0, 1);
  if (st.fuel <= 0) {
    st.throttle = 0;
    if (!st.engineOut) {
      st.engineOut = true;
      events.push({ type: 'engineOut' });
    }
  }

  // --- Fuel burn ---
  if (st.throttle > 0 || st.speed > 5) {
    st.fuel = Math.max(0, st.fuel - (CFG.fuel.burnBase + st.throttle * CFG.fuel.burnThrottle) * dt);
  }

  // --- Speed: chases throttle target, flaps add drag ---
  // After a landing the pilot cuts power: the rollout bleeds speed to a stop
  // (throttle no longer holds the plane at taxi speed on the strip).
  const maxSpeed = st.flaps ? F.maxSpeedFlaps : F.maxSpeed;
  const target = st.onGround && st.airborne ? 0 : st.throttle * maxSpeed;
  st.speed += (target - st.speed) * F.accelRate * dt;
  if (st.flaps) st.speed = Math.max(0, st.speed - F.flapDrag * dt * 0.5);
  if (st.onGround && st.speed < 4) st.speed = Math.max(0, st.speed - 3 * dt);

  // --- Stall ---
  const stall = st.flaps ? F.stallSpeedFlaps : F.stallSpeed;
  const stalled = st.speed < stall && !st.onGround;
  const authority = st.onGround ? 0.35 : clamp(st.speed / stall, 0.3, 1);

  // --- Attitude targets from stick (+ gentle mouse steer) ---
  const pitchTarget = clamp(
    input.pitchIn * F.pitchAuthority + (input.mouse?.y ?? 0) * 0.10,
    -0.45,
    0.45,
  );
  const bankTarget = clamp(
    input.bankIn * F.bankAuthority + (input.mouse?.x ?? 0) * 0.25,
    -0.9,
    0.9,
  );
  const pr = F.pitchRate * authority;
  const rr = F.rollRate * authority;
  st.pitch += clamp(pitchTarget - st.pitch, -pr * dt, pr * dt);
  st.roll += clamp(bankTarget - st.roll, -rr * dt, rr * dt);
  if (stalled) st.pitch += clamp(-0.22 - st.pitch, -1.2 * dt, 1.2 * dt); // nose drops

  // --- Turn: banked turn, rate ~ g*tan(bank)/speed ---
  if (!st.onGround && st.speed > 8) {
    const turnRate = (9.81 * Math.tan(st.roll)) / Math.max(st.speed, 15);
    st.heading += turnRate * dt;
  }

  // --- Vertical motion ---
  let sink = 0;
  if (stalled) sink = F.climbSink * (1 - st.speed / stall);
  st.vspeed = st.onGround ? 0 : st.speed * Math.sin(st.pitch) - sink;
  st.pos.y += st.vspeed * dt;

  // --- Horizontal motion ---
  const horiz = Math.max(0, st.speed * Math.cos(st.pitch));
  st.pos.x += Math.cos(st.heading) * horiz * dt;
  st.pos.z += Math.sin(st.heading) * horiz * dt;

  // --- Takeoff ---
  if (st.onGround && st.speed > stall * 0.95 && st.pitch > 0.05) {
    st.onGround = false;
    st.airborne = true;
    if (!st.tookOff) {
      st.tookOff = true;
      events.push({ type: 'takeoff' });
    }
  }
  // Rolling on the runway: keep the plane glued to the strip.
  // (Pitch is NOT forced to 0 here — the pilot must be able to rotate the
  // nose up to take off; with no input the stick target already returns it.)
  if (st.onGround) {
    const gh = Math.max(heightAt(st.pos.x, st.pos.z), 0);
    st.pos.y = gh + F.groundClearance;
    st.roll *= 0.8;
    // Rolling into the sea: gentle = ditch, fast = crash.
    if (heightAt(st.pos.x, st.pos.z) < 0.5) {
      if (st.speed < 26) {
        st.speed = 0;
        events.push({ type: 'ditch', vspeed: 0, speed: 0 });
      } else {
        events.push({ type: 'crash', reason: 'water', vspeed: 0 });
      }
    }
  }

  // --- Ground / water contact ---
  // Over water the contact surface is sea level (y=0), not the seabed.
  const groundH = heightAt(st.pos.x, st.pos.z);
  const surfaceH = groundH < 0.5 ? 0 : groundH;
  const clearance = st.pos.y - surfaceH;
  if (!st.onGround && clearance <= F.groundClearance) {
    const overWater = groundH < 0.5;
    const headingErr = Math.abs(normAngle(st.heading - (CFG.runway.headingDeg * Math.PI) / 180));
    if (overWater) {
      // Ditching: gentle + slow = survivable, otherwise crash.
      if (st.vspeed > -3.5 && st.speed < 26) {
        st.onGround = true;
        st.pos.y = F.groundClearance;
        st.speed = 0;
        events.push({ type: 'ditch', vspeed: st.vspeed, speed: st.speed });
      } else {
        events.push({ type: 'crash', reason: 'water', vspeed: st.vspeed });
      }
    } else if (isOnRunway(st.pos.x, st.pos.z)) {
      const hard = st.vspeed < -CFG.landing.maxVs;
      const tooFast = st.speed > CFG.landing.maxSpeed;
      const rolled = Math.abs(st.roll) > (CFG.landing.maxRollDeg * Math.PI) / 180;
      if (hard || tooFast || rolled) {
        if (hard) {
          st.damage = Math.min(100, st.damage + (-st.vspeed - CFG.landing.maxVs) * CFG.damage.hardTouchPerMs);
        }
        if (st.damage >= 100 || tooFast) {
          events.push({ type: 'crash', reason: 'hard landing', vspeed: st.vspeed });
        } else {
          // Survived the slam: bounce onto the strip, damaged.
          st.onGround = true;
          st.pos.y = surfaceH + F.groundClearance;
          st.pitch = 0;
          events.push({
            type: 'touchdown',
            vspeed: st.vspeed,
            speed: st.speed,
            roll: st.roll,
            headingErr,
            hard: true,
          });
        }
      } else {
        st.onGround = true;
        st.pos.y = surfaceH + F.groundClearance;
        st.pitch = 0;
        events.push({
          type: 'touchdown',
          vspeed: st.vspeed,
          speed: st.speed,
          roll: st.roll,
          headingErr,
          hard: false,
        });
      }
    } else {
      // Terrain strike off the runway.
      if (st.vspeed > -6 && st.speed < 30) {
        st.damage = Math.min(100, st.damage + CFG.damage.terrainHit);
        st.onGround = true;
        st.pos.y = surfaceH + F.groundClearance;
        st.speed = 0;
        events.push({ type: 'terrainHit', vspeed: st.vspeed });
        if (st.damage >= 100) events.push({ type: 'crash', reason: 'terrain', vspeed: st.vspeed });
      } else {
        events.push({ type: 'crash', reason: 'terrain', vspeed: st.vspeed });
      }
    }
  }

  // --- Rollout after touchdown: bleed speed, then stop ---
  if (st.onGround && st.airborne) {
    st.speed = Math.max(0, st.speed - 9 * dt);
    if (st.speed < 3 && st.tookOff) events.push({ type: 'stopped' });
  }

  // --- Damage limit ---
  if (st.damage >= CFG.damage.max && !events.some((e) => e.type === 'crash')) {
    events.push({ type: 'crash', reason: 'airframe', vspeed: st.vspeed });
  }
  return events;
}

export function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Landing quality 0..1 from the touchdown parameters.
export function landingQuality(ev) {
  const L = CFG.landing;
  const vsScore = 1 - clamp(Math.abs(ev.vspeed) / L.maxVs, 0, 1);
  const spScore =
    ev.speed >= L.minSpeed && ev.speed <= L.maxSpeed
      ? 1
      : 1 - clamp(Math.min(Math.abs(ev.speed - L.minSpeed), Math.abs(ev.speed - L.maxSpeed)) / 20, 0, 1);
  const rollScore = 1 - clamp(Math.abs(ev.roll) / ((L.maxRollDeg * Math.PI) / 180), 0, 1);
  const hdgScore = 1 - clamp(ev.headingErr / ((L.maxHeadingDeg * Math.PI) / 180), 0, 1);
  const q = 0.45 * vsScore + 0.25 * spScore + 0.15 * rollScore + 0.15 * hdgScore;
  return clamp(q, 0, 1);
}
