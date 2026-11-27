// terrain.js — the archipelago: seeded island heightfield, ocean, sky,
// runway, town, lighthouse, palms, windsock.
// heightAt(x, z) is the ONE source of truth for terrain height — the mesh,
// the collision/landing logic and the scenery placement all use it.
import { CFG } from './config.js';
import { fbm2, mulberry32, clamp, smoothstep } from './noise.js';

const SEED = CFG.seed;

// Islands: {centre, radius (m), peak height (m)}.
export const ISLANDS = [
  { x: 0, z: 0, r: 980, h: 105 }, // Pulau Nusa (main, runway + town)
  { x: 2750, z: -1500, r: 780, h: 125 },
  { x: -2550, z: 1950, r: 680, h: 88 },
  { x: 1550, z: 2750, r: 560, h: 70 },
  { x: -3300, z: -2300, r: 520, h: 60 },
];

export function heightAt(x, z) {
  let h = -7; // seabed base
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d >= 1) continue;
    const t = 0.5 + 0.5 * Math.cos(Math.PI * d); // smooth 1 -> 0 dome
    const n = fbm2(x * 0.0035 + isl.x * 0.131, z * 0.0035 + isl.z * 0.173, 4, SEED);
    h += isl.h * Math.pow(t, 1.25) * (0.55 + 0.8 * n);
  }
  // Flatten a broad airfield plateau around the runway strip on Pulau Nusa,
  // so the strip sits on flat ground and the western approach is clear.
  const rw = CFG.runway;
  const rf =
    smoothstep(rw.length / 2 + 460, rw.length / 2 - 180, Math.abs(x - rw.x)) *
    smoothstep(rw.width / 2 + 265, rw.width / 2 + 75, Math.abs(z - rw.z));
  h = h * (1 - rf) + rw.elevation * rf;
  // Gently flatten the coastal town shelf.
  const td = Math.hypot(x - 0, z - 260) / 240;
  const tf = smoothstep(1, 0.55, td) * 0.7;
  h = h * (1 - tf) + 5 * tf;
  return h;
}

export function isOnRunway(x, z) {
  const rw = CFG.runway;
  return Math.abs(x - rw.x) <= rw.length / 2 && Math.abs(z - rw.z) <= rw.width / 2;
}

function terrainColor(h, x, z) {
  const n = fbm2(x * 0.02, z * 0.02, 2, SEED + 7);
  if (h < -1.5) return [0.10, 0.32, 0.34]; // deep seabed
  if (h < 0.4) return [0.93, 0.85, 0.60]; // sand, wet edge
  if (h < 3.2) return [0.95, 0.87, 0.62]; // beach
  if (h < 55) {
    // grass, varied by noise
    const g = 0.42 + 0.18 * n;
    return [0.16 + 0.10 * n, g, 0.14 + 0.06 * n];
  }
  if (h < 75) return [0.36, 0.42, 0.22]; // scrub
  return [0.48, 0.47, 0.45]; // rocky peaks
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function runwayTexture() {
  return canvasTexture(1024, 96, (g, w, h) => {
    g.fillStyle = '#33383d';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a4046';
    for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h, 30, 2);
    // edge lines
    g.fillStyle = '#f2f2e8';
    g.fillRect(0, 4, w, 3);
    g.fillRect(0, h - 7, w, 3);
    // centreline dashes
    for (let x = 20; x < w - 20; x += 64) g.fillRect(x, h / 2 - 2, 36, 4);
    // threshold bars (west end = approach end for runway 09)
    for (let i = 0; i < 6; i++) g.fillRect(14, 10 + i * 14, 46, 7);
    // runway number "09" at the west end
    g.fillStyle = '#f2f2e8';
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('09', 130, h / 2);
    // touchdown zone marks
    g.fillRect(w - 260, 18, 60, 8);
    g.fillRect(w - 260, h - 26, 60, 8);
  });
}

function skyTexture() {
  return canvasTexture(16, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1d6fb8');
    grad.addColorStop(0.45, '#5fb2e8');
    grad.addColorStop(0.72, '#a8d8f0');
    grad.addColorStop(0.85, '#e8f3f8');
    grad.addColorStop(1, '#f6e8c8');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

function cloudTexture() {
  return canvasTexture(256, 128, (g) => {
    g.clearRect(0, 0, 256, 128);
    const blob = (x, y, r, a) => {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(255,255,255,${a})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    blob(70, 80, 55, 0.9);
    blob(120, 65, 65, 0.95);
    blob(180, 80, 50, 0.9);
    blob(110, 90, 60, 0.8);
    blob(160, 95, 45, 0.75);
  });
}

export function buildTerrain(scene) {
  const rng = mulberry32(SEED);
  const group = new THREE.Group();
  group.name = 'terrain';

  // --- Sky dome ---
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(CFG.world.skyRadius, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false }),
  );
  group.add(sky);

  // --- Sun disc ---
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(180, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false }),
  );
  sun.position.set(2500, 2600, 4500);
  sun.lookAt(0, 0, 0);
  group.add(sun);

  // --- Ground heightfield (one big plane, vertex-coloured) ---
  const SIZE = 9000;
  const SEG = 150;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const c = terrainColor(h, x, z);
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  group.add(ground);

  // --- Ocean (animated vertices, see updateOcean) ---
  const oGeo = new THREE.PlaneGeometry(CFG.world.oceanSize, CFG.world.oceanSize, 48, 48);
  oGeo.rotateX(-Math.PI / 2);
  const ocean = new THREE.Mesh(
    oGeo,
    new THREE.MeshLambertMaterial({
      color: 0x1480b8,
    }),
  );
  ocean.position.y = CFG.world.oceanY;
  group.add(ocean);

  // --- Runway ---
  const rw = CFG.runway;
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(rw.length, rw.width),
    new THREE.MeshLambertMaterial({ map: runwayTexture() }),
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(rw.x, rw.elevation + 0.15, rw.z);
  group.add(runway);

  // --- Coastal town: boxes + coloured pyramid roofs ---
  const town = new THREE.Group();
  town.name = 'town';
  const roofColors = [0xc94f3d, 0x3d7ac9, 0xe8a13a, 0x4fae6a, 0x8a5fc9, 0xd96a8a];
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xf2e8d5 });
  const roofMats = roofColors.map((c) => new THREE.MeshLambertMaterial({ color: c }));
  for (let i = 0; i < 16; i++) {
    const tx = -280 + rng() * 560;
    const tz = 130 + rng() * 220;
    if (Math.abs(tx) < 40 && tz < 190) continue; // keep the approach clear
    const w = 14 + rng() * 14;
    const d = 12 + rng() * 12;
    const hh = 8 + rng() * 10;
    const y = heightAt(tx, tz);
    const house = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), wallMat);
    house.position.set(tx, y + hh / 2, tz);
    town.add(house);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.75, 5 + rng() * 3, 4),
      roofMats[i % roofMats.length],
    );
    roof.position.set(tx, y + hh + 2.5, tz);
    roof.rotation.y = Math.PI / 4;
    town.add(roof);
  }
  group.add(town);

  // --- Lighthouse on the east point ---
  const lhX = 760;
  const lhZ = -330;
  const lhY = heightAt(lhX, lhZ);
  const lh = new THREE.Group();
  lh.position.set(lhX, lhY, lhZ);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 7, 34, 12),
    new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }),
  );
  tower.position.y = 17;
  lh.add(tower);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 6.2, 8, 12),
    new THREE.MeshLambertMaterial({ color: 0xc94f3d }),
  );
  band.position.y = 22;
  lh.add(band);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff2a0 }),
  );
  lamp.position.y = 36;
  lh.add(lamp);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(4.4, 4, 12),
    new THREE.MeshLambertMaterial({ color: 0x333333 }),
  );
  cap.position.y = 40;
  lh.add(cap);
  lh.userData.lamp = lamp;
  group.add(lh);

  // --- Windsock near the runway ---
  const ws = new THREE.Group();
  ws.position.set(-250, heightAt(-250, 42), 42);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 9, 8),
    new THREE.MeshLambertMaterial({ color: 0xdddddd }),
  );
  pole.position.y = 4.5;
  ws.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 5, 10),
    new THREE.MeshLambertMaterial({ color: 0xff7f2a, side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2 - 0.25;
  sock.position.set(2.4, 8.4, 0);
  ws.add(sock);
  group.add(ws);

  // --- Palm trees on beaches ---
  const palms = new THREE.Group();
  palms.name = 'palms';
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5a38 });
  const frondMat = new THREE.MeshLambertMaterial({ color: 0x2e8b3a });
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 7, 7);
  const frondGeo = new THREE.ConeGeometry(3.2, 4.5, 7);
  let placed = 0;
  let tries = 0;
  while (placed < 46 && tries < 600) {
    tries++;
    const x = (rng() - 0.5) * 5200;
    const z = (rng() - 0.5) * 5200;
    const h = heightAt(x, z);
    if (h < 1 || h > 14) continue;
    if (isOnRunway(x, z)) continue;
    if (Math.abs(z - 260) < 130 && Math.abs(x) < 320) continue; // not in town
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 3.5;
    trunk.rotation.z = (rng() - 0.5) * 0.18;
    palm.add(trunk);
    for (let f = 0; f < 5; f++) {
      const frond = new THREE.Mesh(frondGeo, frondMat);
      const a = (f / 5) * Math.PI * 2;
      frond.position.set(Math.cos(a) * 1.4, 7.2, Math.sin(a) * 1.4);
      frond.rotation.z = Math.cos(a) * 1.1;
      frond.rotation.x = -Math.sin(a) * 1.1;
      palm.add(frond);
    }
    palm.position.set(x, h, z);
    palm.rotation.y = rng() * Math.PI * 2;
    const s = 0.8 + rng() * 0.7;
    palm.scale.setScalar(s);
    palms.add(palm);
    placed++;
  }
  group.add(palms);

  // --- Drifting clouds (soft sprites) ---
  const clouds = new THREE.Group();
  clouds.name = 'clouds';
  const cTex = cloudTexture();
  for (let i = 0; i < 26; i++) {
    const mat = new THREE.SpriteMaterial({
      map: cTex,
      transparent: true,
      opacity: 0.75 + rng() * 0.2,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    const a = rng() * Math.PI * 2;
    const r = 800 + rng() * 4200;
    spr.position.set(Math.cos(a) * r, 320 + rng() * 260, Math.sin(a) * r);
    const s = 260 + rng() * 320;
    spr.scale.set(s, s * 0.45, 1);
    spr.userData.drift = 1.5 + rng() * 2.5;
    clouds.add(spr);
  }
  group.add(clouds);

  scene.add(group);
  scene.fog = new THREE.Fog(0xbfd9e8, CFG.world.fogNear, CFG.world.fogFar);
  return { group, ocean, clouds, lighthouseLamp: lamp };
}

// Gentle vertex waves; called every few frames from the main loop.
export function updateOcean(ocean, t, frame) {
  if (frame % 3 !== 0) return;
  const pos = ocean.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(
      i,
      Math.sin(x * 0.018 + t * 0.9) * 0.35 + Math.cos(z * 0.015 + t * 1.25) * 0.35,
    );
  }
  pos.needsUpdate = true;
  if (frame % 12 === 0) ocean.geometry.computeVertexNormals();
}

export function updateClouds(clouds, dt) {
  for (const c of clouds.children) {
    c.position.x += c.userData.drift * dt;
    if (c.position.x > 5200) c.position.x = -5200;
  }
}
