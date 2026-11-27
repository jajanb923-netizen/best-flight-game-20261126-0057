// rings.js — the 5-ring course: golden torus gates with floating numbers,
// pass detection, and the green flash on a cleared ring.
import { CFG } from './config.js';

function numberSprite(n) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.beginPath();
  g.arc(64, 64, 52, 0, Math.PI * 2);
  g.fillStyle = 'rgba(20,20,30,0.72)';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#ffd23e';
  g.stroke();
  g.fillStyle = '#ffd23e';
  g.font = 'bold 64px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  spr.scale.set(18, 18, 1);
  return spr;
}

export function buildRings(scene) {
  const group = new THREE.Group();
  group.name = 'rings';
  const gold = new THREE.MeshLambertMaterial({
    color: 0xffc21c,
    emissive: 0x8a5c00,
  });
  const rings = CFG.rings.map((def, i) => {
    const ring = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(def.r, 2.2, 12, 40), gold.clone());
    ring.add(torus);
    const label = numberSprite(i + 1);
    label.position.set(0, def.r + 14, 0);
    ring.add(label);
    // Inner glow disc so the gate reads from far away
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(def.r - 2, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd23e,
        transparent: true,
        opacity: 0.10,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.add(glow);
    ring.position.set(def.x, def.y, def.z);
    // Face the ring toward the approach direction (torus normal = flight path
    // from the previous point, so the plane flies through the hole).
    const prev = i === 0 ? { x: CFG.start.x, y: 60, z: CFG.start.z } : CFG.rings[i - 1];
    const dx = def.x - prev.x;
    const dz = def.z - prev.z;
    ring.rotation.y = Math.atan2(dx, dz);
    ring.userData = { def, torus, glow, index: i, flash: 0, passed: false };
    group.add(ring);
    return ring;
  });
  scene.add(group);
  return { group, rings };
}

// Returns the index of a ring just passed, or -1.
// nextIndex: index of the ring the player should fly through next.
export function updateRings(course, planePos, nextIndex, dt, t) {
  if (nextIndex < 0 || nextIndex >= course.rings.length) return -1;
  const ring = course.rings[nextIndex];
  const d = planePos.distanceTo(ring.position);
  // Gentle bob + slow spin so gates feel alive; the next ring pulses.
  for (const r of course.rings) {
    r.position.y = r.userData.def.y + Math.sin(t * 0.8 + r.userData.index * 1.7) * 1.5;
    const u = r.userData;
    if (u.flash > 0) {
      u.flash = Math.max(0, u.flash - dt * 1.4);
      u.torus.material.emissive.setHex(0x2fae4a);
      u.torus.material.emissiveIntensity = 0.4 + u.flash * 2.2;
    } else if (!u.passed) {
      const pulse = r.userData.index === nextIndex ? 0.55 + 0.35 * Math.sin(t * 3) : 0.55;
      u.torus.material.emissiveIntensity = pulse;
    }
  }
  if (d < CFG.ringPassRadius) {
    const u = ring.userData;
    u.passed = true;
    u.flash = 1;
    u.glow.material.opacity = 0.45;
    return nextIndex;
  }
  return -1;
}

export function resetRings(course) {
  for (const r of course.rings) {
    const u = r.userData;
    u.passed = false;
    u.flash = 0;
    u.torus.material.emissive.setHex(0x8a5c00);
    u.torus.material.emissiveIntensity = 0.55;
    u.glow.material.opacity = 0.10;
  }
}
