// Five avatars built from three.js primitives, each with its own perk.
// perk fields: jump (jump power), magnet (coin pickup width), lateral (lane switch speed), coinBonus (coin multiplier)
(function () {
  const M = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.1 }, extra || {}));
  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const sph = (r, mat) => new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), mat);
  const cyl = (rt, rb, h, mat) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 16), mat);
  const cone = (r, h, mat) => new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), mat);

  function legs(group, color) {
    const mat = M(color);
    const l = box(0.28, 0.6, 0.3, mat), r = box(0.28, 0.6, 0.3, mat);
    l.position.set(-0.25, 0.3, 0); r.position.set(0.25, 0.3, 0);
    group.add(l, r);
    group.userData.legs = [l, r];
  }

  function eyes(parent, y, z, spread, size) {
    const w = M(0xffffff), p = M(0x111111);
    [-1, 1].forEach((s) => {
      const e = sph(size, w); e.position.set(s * spread, y, z);
      const pu = sph(size * 0.5, p); pu.position.set(s * spread, y, z + size * 0.65);
      parent.add(e, pu);
    });
  }

  const builders = {
    robot(g) {
      legs(g, 0x2b6f89);
      const body = box(1, 0.9, 0.7, M(0x4cc9f0, { metalness: 0.6 })); body.position.y = 1.05;
      const head = box(0.8, 0.6, 0.7, M(0x9be7ff, { metalness: 0.6 })); head.position.y = 1.78;
      const ant = cyl(0.04, 0.04, 0.4, M(0x888888)); ant.position.y = 2.28;
      const tip = sph(0.1, M(0xff4f8b, { emissive: 0xff4f8b, emissiveIntensity: 0.8 })); tip.position.y = 2.5;
      g.add(body, head, ant, tip);
      eyes(g, 1.82, 0.33, 0.2, 0.11);
    },
    cat(g) {
      legs(g, 0xd9822b);
      const body = sph(0.62, M(0xff9f43)); body.position.y = 1.1; body.scale.set(1, 1.05, 0.9);
      const head = sph(0.46, M(0xffb86b)); head.position.y = 1.85;
      const e1 = cone(0.16, 0.34, M(0xff9f43)), e2 = cone(0.16, 0.34, M(0xff9f43));
      e1.position.set(-0.28, 2.3, 0); e2.position.set(0.28, 2.3, 0);
      const tail = cyl(0.07, 0.05, 0.9, M(0xd9822b)); tail.position.set(0, 1.2, -0.7); tail.rotation.x = -0.9;
      const nose = sph(0.07, M(0xff4f8b)); nose.position.set(0, 1.82, 0.44);
      g.add(body, head, e1, e2, tail, nose);
      eyes(g, 1.95, 0.36, 0.17, 0.09);
    },
    alien(g) {
      legs(g, 0x2c8a4b);
      const body = cyl(0.4, 0.55, 1.0, M(0x6bff95, { emissive: 0x0a4d22, emissiveIntensity: 0.5 })); body.position.y = 1.05;
      const head = sph(0.62, M(0x8dffb0, { emissive: 0x0a4d22, emissiveIntensity: 0.5 })); head.position.y = 1.95; head.scale.set(1.15, 0.95, 1);
      const a1 = cyl(0.03, 0.03, 0.5, M(0x6bff95)), a2 = cyl(0.03, 0.03, 0.5, M(0x6bff95));
      a1.position.set(-0.25, 2.65, 0); a2.position.set(0.25, 2.65, 0);
      a1.rotation.z = 0.35; a2.rotation.z = -0.35;
      const b1 = sph(0.09, M(0xffd23f)), b2 = sph(0.09, M(0xffd23f));
      b1.position.set(-0.35, 2.9, 0); b2.position.set(0.35, 2.9, 0);
      g.add(body, head, a1, a2, b1, b2);
      eyes(g, 2.0, 0.5, 0.26, 0.17);
    },
    knight(g) {
      legs(g, 0x6b7280);
      const body = box(1.05, 0.95, 0.75, M(0xcbd5e1, { metalness: 0.85, roughness: 0.3 })); body.position.y = 1.05;
      const head = sph(0.42, M(0xcbd5e1, { metalness: 0.85, roughness: 0.3 })); head.position.y = 1.9;
      const visor = box(0.55, 0.1, 0.2, M(0x111827)); visor.position.set(0, 1.92, 0.36);
      const plume = cone(0.14, 0.55, M(0xff4f8b)); plume.position.set(0, 2.5, -0.05); plume.rotation.x = -0.25;
      const shield = box(0.1, 0.7, 0.5, M(0x3b82f6)); shield.position.set(-0.62, 1.1, 0.1);
      g.add(body, head, visor, plume, shield);
    },
    duck(g) {
      legs(g, 0xff8a00);
      const body = sph(0.65, M(0xffe14d)); body.position.y = 1.1; body.scale.set(1, 0.95, 1.1);
      const head = sph(0.4, M(0xffe14d)); head.position.set(0, 1.85, 0.12);
      const beak = box(0.34, 0.12, 0.32, M(0xff8a00)); beak.position.set(0, 1.78, 0.5);
      const wing1 = sph(0.28, M(0xf5c518)), wing2 = sph(0.28, M(0xf5c518));
      wing1.position.set(-0.62, 1.1, -0.05); wing2.position.set(0.62, 1.1, -0.05);
      wing1.scale.set(0.4, 0.8, 1); wing2.scale.set(0.4, 0.8, 1);
      g.add(body, head, beak, wing1, wing2);
      eyes(g, 1.95, 0.35, 0.16, 0.08);
    },
  };

  const LIST = [
    { id: 'robot',  name: 'Robo',   perk: 'Balanced all-rounder',          jump: 1.0,  magnet: 1.0, lateral: 1.0, coinBonus: 1 },
    { id: 'cat',    name: 'Mochi',  perk: 'Quick lane changes',            jump: 1.0,  magnet: 1.0, lateral: 1.5, coinBonus: 1 },
    { id: 'alien',  name: 'Zorp',   perk: 'Coin magnet, wide pickup',      jump: 1.0,  magnet: 1.8, lateral: 1.0, coinBonus: 1 },
    { id: 'knight', name: 'Sir Dash', perk: 'Coins are worth 2x',          jump: 0.95, magnet: 1.0, lateral: 0.9, coinBonus: 2 },
    { id: 'duck',   name: 'Quackers', perk: 'Super jump, floats over walls', jump: 1.3, magnet: 1.1, lateral: 1.1, coinBonus: 1 },
  ];

  function build(index) {
    const def = LIST[index];
    const g = new THREE.Group();
    builders[def.id](g);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  window.Avatars = { LIST, build };
})();
