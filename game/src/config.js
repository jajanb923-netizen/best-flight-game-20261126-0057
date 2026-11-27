// config.js — every tuning constant for Nusa Wings in one place.
// Units: metres, seconds, m/s for speed (HUD converts to knots / feet).
export const CFG = {
  seed: 20261126,
  world: {
    oceanSize: 14000,
    oceanY: 0,
    fogNear: 1500,
    fogFar: 9500,
    skyRadius: 6500,
  },
  // Flight model
  flight: {
    maxSpeed: 78, // m/s, full throttle, clean (~152 kt)
    maxSpeedFlaps: 55,
    stallSpeed: 28, // ~55 kt clean
    stallSpeedFlaps: 22,
    accelRate: 0.55, // how fast speed chases throttle target
    pitchAuthority: 0.38, // rad, max pitch from full stick
    bankAuthority: 0.85, // rad, max bank from full stick
    pitchRate: 2.2, // rad/s lerp
    rollRate: 3.0,
    climbSink: 6.0, // extra sink (m/s) when stalled
    flapDrag: 6.0, // extra speed loss (m/s^2) with flaps
    groundClearance: 1.0, // float bottom above terrain before contact
  },
  // Runway 09 on Pulau Nusa: along +X (east), centre (0, 0), 600 x 30 m.
  // Heading is the math angle: 0 = +X (east), forward = (cos h, sin h) in (x, z).
  runway: { x: 0, z: 0, length: 600, width: 30, elevation: 3, headingDeg: 0 },
  // Fuel / damage
  fuel: { capacity: 100, burnBase: 0.10, burnThrottle: 0.50, lowWarn: 25 },
  damage: { hardTouchVs: 4.0, hardTouchPerMs: 14, terrainHit: 45, max: 100 },
  // Ring course (x, y, z) — golden rings in sequence.
  rings: [
    { x: 950, y: 130, z: -350, r: 28 },
    { x: 1850, y: 190, z: 650, r: 28 },
    { x: 2650, y: 160, z: -1350, r: 28 },
    { x: 900, y: 230, z: 1850, r: 28 },
    { x: -650, y: 170, z: 950, r: 28 },
  ],
  ringPassRadius: 26,
  // Scoring
  score: {
    ring: 200,
    landingMax: 300,
    timeParSec: 300, // par time for full time bonus
    timeBonusMax: 300,
    ditchPartial: 100,
  },
  // Landing quality windows
  landing: {
    goodVs: 2.5, // |descent rate| m/s for a great touchdown
    maxVs: 5.0, // above this = hard touchdown / damage
    minSpeed: 18, // m/s touchdown window
    maxSpeed: 48,
    maxRollDeg: 15,
    maxHeadingDeg: 12,
  },
  // Start / parking
  start: { x: -260, y: 3, z: 0, headingDeg: 0 },
  camera: { chaseDist: 21, chaseHeight: 7, highDist: 34, highHeight: 16 },
};
