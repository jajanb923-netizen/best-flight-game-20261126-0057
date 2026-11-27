// aircraft.js — the NUSA-01 bush floatplane, built from primitives.
// Nose points +X at rest; the group is rotated (order YXZ) by main.js:
//   rotation.y = -heading, rotation.x = roll, rotation.z = pitch.
export function buildAircraft() {
  const group = new THREE.Group();
  group.name = 'aircraft';

  const orange = new THREE.MeshLambertMaterial({ color: 0xff7f1a });
  const white = new THREE.MeshLambertMaterial({ color: 0xf4f1e8 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f33 });
  const glass = new THREE.MeshPhongMaterial({
    color: 0x1a2f44,
    shininess: 120,
    specular: 0x99bbdd,
  });
  const metal = new THREE.MeshLambertMaterial({ color: 0x888888 });

  // --- Fuselage: tapered cylinder + nose cone + tail cone ---
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 4.6, 14), orange);
  fus.rotation.z = Math.PI / 2;
  fus.position.x = 0.2;
  group.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 14), white);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 3.3;
  group.add(nose);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 12), orange);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -3.2;
  group.add(tail);

  // Dark cheatline stripe along each side
  for (const s of [1, -1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 0.06), dark);
    stripe.position.set(0.2, 0.15, s * 0.86);
    group.add(stripe);
  }

  // --- Cockpit glass ---
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    glass,
  );
  canopy.scale.set(1.6, 0.85, 1.0);
  canopy.position.set(1.1, 0.55, 0);
  group.add(canopy);

  // --- Main wing (high wing) + orange tips ---
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 7.6), white);
  wing.position.set(0.4, 0.95, 0);
  group.add(wing);
  for (const s of [1, -1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.17, 0.9), orange);
    tip.position.set(0.4, 0.95, s * 4.2);
    group.add(tip);
  }
  // Wing struts
  for (const s of [1, -1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), metal);
    strut.position.set(0.4, 0.45, s * 1.6);
    strut.rotation.x = s * 0.35;
    group.add(strut);
  }

  // --- Tailplane + fin ---
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 3.0), white);
  tailplane.position.set(-3.9, 0.35, 0);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.14), orange);
  fin.position.set(-4.0, 0.95, 0);
  group.add(fin);

  // --- Floats (two) + struts ---
  for (const s of [1, -1]) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 4.4, 10), white);
    fl.rotation.z = Math.PI / 2;
    fl.position.set(0.3, -1.15, s * 0.95);
    group.add(fl);
    const fTip = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 10), orange);
    fTip.rotation.z = -Math.PI / 2;
    fTip.position.set(2.9, -1.15, s * 0.95);
    group.add(fTip);
    for (const dx of [-0.9, 0.9]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), metal);
      st.position.set(0.3 + dx, -0.7, s * 0.95);
      group.add(st);
    }
  }

  // --- Propeller (spins around X) ---
  const prop = new THREE.Group();
  prop.position.set(4.15, 0.15, 0);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), dark);
  prop.add(hub);
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
  const tipMat = new THREE.MeshLambertMaterial({ color: 0xffd23e });
  for (const s of [1, -1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.32), bladeMat);
    blade.position.y = s * 1.15;
    prop.add(blade);
    const bTip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.45, 0.33), tipMat);
    bTip.position.y = s * 2.1;
    prop.add(bTip);
  }
  group.add(prop);
  // Translucent prop disc (visible spin blur at high throttle)
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(2.35, 24),
    new THREE.MeshBasicMaterial({
      color: 0xdddddd,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  disc.position.set(4.18, 0.15, 0);
  disc.rotation.y = Math.PI / 2;
  group.add(disc);

  // --- Navigation lights: red port (+Z is left), green starboard, white tail ---
  const mkLight = (color, x, y, z) => {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color }),
    );
    l.position.set(x, y, z);
    group.add(l);
    return l;
  };
  const navRed = mkLight(0xff2222, 0.4, 0.95, 4.68);
  const navGreen = mkLight(0x22ff44, 0.4, 0.95, -4.68);
  const navWhite = mkLight(0xffffff, -4.9, 0.4, 0);
  // Landing light under the nose
  const landLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff6b0 }),
  );
  landLight.position.set(3.6, -0.35, 0);
  group.add(landLight);

  // --- "NUSA-01" fuselage decal (canvas texture on a small plane) ---
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.fillStyle = '#20242a';
  g.font = 'bold 40px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('NUSA-01', 128, 34);
  const decalTex = new THREE.CanvasTexture(c);
  for (const s of [1, -1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.6),
      new THREE.MeshBasicMaterial({ map: decalTex, transparent: true }),
    );
    decal.position.set(-0.6, 0.35, s * 0.88);
    if (s < 0) decal.rotation.y = Math.PI;
    group.add(decal);
  }

  group.rotation.order = 'YXZ';
  return { group, prop, disc, navRed, navGreen, navWhite, landLight };
}

// Per-frame aircraft animation: prop spin follows throttle, nav lights blink.
export function updateAircraft(ac, throttle, t, dt) {
  ac.prop.rotation.x += dt * (4 + throttle * 55);
  const discOpacity = throttle > 0.05 ? 0.02 + throttle * 0.04 : 0;
  ac.disc.material.opacity = discOpacity;
  const blink = Math.sin(t * 4) > 0;
  ac.navWhite.material.color.setHex(blink ? 0xffffff : 0x666666);
  ac.landLight.material.color.setHex(throttle > 0.02 ? 0xfff6b0 : 0x555544);
}
