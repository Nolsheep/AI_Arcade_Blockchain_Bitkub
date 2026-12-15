// ตัวละคร 3 มิติที่ปั้นจากรูปทรงพื้นฐาน (ทรงกลม/แคปซูล/กล่อง/โคน) — แต่ละตัวมีทรงต่างกัน แขนขาขยับตามท่า
// โมเดลหันหน้า +Z; Stage หมุนให้เห็นด้านข้างแบบเกมต่อสู้ ("near" = ด้านที่หันเข้ากล้อง)
import * as THREE from 'three';

const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x07030f, side: THREE.BackSide });
const sph = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cone = (r, h, s = 14) => new THREE.ConeGeometry(r, h, s);
const cyl = (rt, rb, h, s = 16) => new THREE.CylinderGeometry(rt, rb, h, s);

function mk(geo, mat, { outline = true, pos, rot, scale } = {}) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  if (outline) { const ol = new THREE.Mesh(geo, OUTLINE); ol.scale.setScalar(1.09); m.add(ol); }
  if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scale) m.scale.set(...scale);
  return m;
}

/** รัก (rig) มนุษย์: เก็บข้อต่อไว้ให้ animate */
function rig(o) {
  const mats = [];
  const M = (c, opt = {}) => { const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: .55, metalness: .08, ...opt }); mats.push(m); return m; };
  const root = new THREE.Group(), hip = new THREE.Group(); hip.position.y = o.legLen; root.add(hip);
  const skin = M(o.skin), suit = M(o.suit, o.suitOpt), suit2 = M(o.suit2 || o.suit, o.suitOpt), limbM = M(o.limb || o.suit, o.suitOpt), hand = M(o.hand || o.skin, o.handOpt);
  const torso = new THREE.Group(); hip.add(torso);
  let tm;
  if (o.shape === 'box') tm = mk(box(o.torsoW, o.torsoH, o.torsoD), suit, { pos: [0, o.torsoH / 2, 0] });
  else if (o.shape === 'round') tm = mk(sph(1, 20, 16), suit, { pos: [0, o.torsoH / 2, 0], scale: [o.torsoW / 2, o.torsoH / 2, o.torsoD / 2] });
  else tm = mk(cap(o.torsoW / 2, o.torsoH - o.torsoW), suit, { pos: [0, o.torsoH / 2, 0], scale: [1, 1, o.torsoD / o.torsoW] });
  torso.add(tm);
  const pelvis = mk(o.shape === 'box' ? box(o.torsoW * .95, o.torsoH * .22, o.torsoD) : sph(o.torsoW * .5, 14, 10), suit2, { pos: [0, 0.02, 0], scale: o.shape === 'box' ? undefined : [1, .6, o.torsoD / o.torsoW] });
  hip.add(pelvis);
  const headG = new THREE.Group(); headG.position.y = o.torsoH + o.headR * .78; torso.add(headG);
  const head = o.headBox ? mk(box(o.headR * 1.8, o.headR * 1.6, o.headR * 1.7), skin) : mk(sph(o.headR, 22, 16), skin);
  headG.add(head);
  if (o.eyes !== false) {
    const eW = M(0xffffff, { roughness: .3 }), eB = M(0x0a0a14, { roughness: .2 });
    [-1, 1].forEach(s => { headG.add(mk(sph(o.headR * .2, 10, 8), eW, { outline: false, pos: [s * o.headR * .38, o.headR * .1, o.headR * .84], scale: [1, 1.15, .6] })); headG.add(mk(sph(o.headR * .1, 8, 6), eB, { outline: false, pos: [s * o.headR * .38, o.headR * .08, o.headR * .94] })); });
  }
  const limb = (r, len, m, hm, hr) => { const g = new THREE.Group(); g.add(mk(cap(r, len), m, { pos: [0, -(len / 2 + r * .6), 0] })); g.add(mk(sph(hr, 12, 10), hm, { pos: [0, -(len + r * 1.5), 0] })); return g; };
  const near = o.side; // +1 = ด้านที่หันเข้ากล้องคือ -x ของโมเดล (ผู้เล่น), -1 = +x (บอส)
  const sx = o.torsoW / 2 + o.armR * .55;
  const armNear = limb(o.armR, o.armLen, limbM, hand, o.armR * 1.15), armFar = limb(o.armR, o.armLen, limbM, hand, o.armR * 1.15);
  armNear.position.set(-near * sx, o.torsoH * .86, 0); armFar.position.set(near * sx, o.torsoH * .86, 0);
  torso.add(armNear, armFar);
  const lx = o.torsoW * .26;
  const legNear = limb(o.legR, o.legLen - o.legR * 1.6, M(o.legC || o.suit2 || o.suit, o.suitOpt), M(o.foot || 0x14141f), o.legR * 1.25);
  const legFar = limb(o.legR, o.legLen - o.legR * 1.6, M(o.legC || o.suit2 || o.suit, o.suitOpt), M(o.foot || 0x14141f), o.legR * 1.25);
  legNear.position.set(-near * lx, 0, 0); legFar.position.set(near * lx, 0, 0);
  hip.add(legNear, legFar);
  return { root, hip, torso, headG, head, armNear, armFar, legNear, legFar, mats, M, o, tm, pelvis, extras: [] };
}

function addAccessory(r, acc) {
  const R = r.o.headR, M = r.M, g = r.headG;
  if (acc === 'crown') { const c = M(0xffd23f, { metalness: .8, roughness: .25, emissive: 0x553300, emissiveIntensity: .6 }); g.add(mk(cyl(R * .6, R * .62, R * .28, 16), c, { pos: [0, R * .98, 0] })); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(mk(cone(R * .1, R * .3, 6), c, { pos: [Math.cos(a) * R * .55, R * 1.2, Math.sin(a) * R * .55] })); } }
  if (acc === 'tophat') { const c = M(0x1a1a1a); g.add(mk(cyl(R * .62, R * .62, R * .9, 18), c, { pos: [0, R * 1.35, 0] })); g.add(mk(cyl(R * 1.0, R * 1.0, R * .1, 20), c, { pos: [0, R * .93, 0] })); g.add(mk(cyl(R * .64, R * .64, R * .22, 18), M(0xc0392b), { outline: false, pos: [0, R * 1.05, 0] })); }
  if (acc === 'shades') { const c = M(0x0b0b0b, { roughness: .1 }); g.add(mk(box(R * 1.5, R * .28, R * .2), c, { outline: false, pos: [0, R * .12, R * .9] })); g.add(mk(box(R * .5, R * .22, R * .05), M(0x38e8ff, { emissive: 0x38e8ff, emissiveIntensity: 1.5 }), { outline: false, pos: [-R * .38, R * .12, R * 1.02] })); g.add(mk(box(R * .5, R * .22, R * .05), M(0x38e8ff, { emissive: 0x38e8ff, emissiveIntensity: 1.5 }), { outline: false, pos: [R * .38, R * .12, R * 1.02] })); }
  if (acc === 'headphones') { const c = M(0x1a1a1a); g.add(mk(new THREE.TorusGeometry(R * 1.02, R * .09, 8, 24, Math.PI), c, { outline: false, pos: [0, R * .05, 0], rot: [0, 0, 0] })); [-1, 1].forEach(s => g.add(mk(cyl(R * .32, R * .32, R * .25, 14), M(0x38e8ff, { emissive: 0x1188aa, emissiveIntensity: .8 }), { pos: [s * R * 1.05, 0, 0], rot: [0, 0, Math.PI / 2] }))); }
  if (acc === 'flame') { const f = M(0xff7a1a, { emissive: 0xff5a00, emissiveIntensity: 2.2 }); const fl = mk(cone(R * .4, R * 1.2, 10), f, { outline: false, pos: [0, R * 1.5, 0] }); g.add(fl); r.extras.push((t) => { fl.scale.set(1 + Math.sin(t * 14) * .12, 1 + Math.sin(t * 11) * .2, 1); }); }
}


// ---------- ฮีโร่ไซเบอร์แฟนตาซี ----------
/** ริบบิ้น/ผ้าคลุม/หางแบบข้อต่อแบน แกว่งเป็นคลื่น (ห้อยตามแกน -Y) */
function ribbon(M, { len = 3, segs = 6, w = 1, color = 0x222244, glow = null, thick = .05, taper = .6 }) {
  const root = new THREE.Group(), links = []; let parent = root; const sl = len / segs, mat = M(color, { metalness: .3, roughness: .5, side: THREE.DoubleSide }), gm = glow ? M(glow, { emissive: glow, emissiveIntensity: 2.4 }) : null;
  for (let i = 0; i < segs; i++) {
    const ww = w * (1 - (1 - taper) * (i / segs)), link = new THREE.Group(); link.position.y = i ? -sl : 0;
    link.add(mk(box(ww, sl * 1.04, thick), mat, { outline: false, pos: [0, -sl / 2, 0] }));
    if (gm) link.add(mk(box(ww, sl * .08, thick * 1.3), gm, { outline: false, pos: [0, -sl * .95, 0] }));
    parent.add(link); parent = link; links.push(link);
  }
  return { root, links };
}
const sway = (rb, t, amp, ph = 0, sp = 2.2) => rb.links.forEach((l, i) => { l.rotation.x = Math.sin(t * sp + ph - i * .5) * amp * (.25 + i * .09); l.rotation.z = Math.cos(t * sp * .8 + ph - i * .45) * amp * .4 * (.25 + i * .09); });

/** เกราะไซเบอร์: แผ่นอก ไหล่ แขนเกราะ รองเท้าบูต เข็มขัด เส้นเรืองแสง หมวกเกราะ+ไบเซอร์ */
function armorize(r, P, opt = {}) {
  const M = r.M, o = r.o, metal = (c, e = {}) => M(c, { metalness: .75, roughness: .28, ...e }), glow = (c = P.glow, i = 2.4) => M(c, { emissive: c, emissiveIntensity: i });
  const main = metal(P.main, { emissive: P.main, emissiveIntensity: .12 }), dark = metal(P.dark, { metalness: .35, roughness: .6, emissive: P.dark, emissiveIntensity: .22 }), trim = metal(P.trim, { metalness: .55, roughness: .4 });
  r.tm.material = dark; r.pelvis.material = dark;
  const T = r.torso, W = o.torsoW, H = o.torsoH, D = o.torsoD;
  // แผ่นอก + สัญลักษณ์เรืองแสง + ซี่แผ่นท้อง + เส้นสันหลัง
  T.add(mk(box(W * 1.1, H * .6, D * 1.18), main, { pos: [0, H * .72, .02] }));
  T.add(mk(cone(W * .62, H * .36, 4), main, { pos: [0, H * .5, D * .62], rot: [Math.PI / 2 * 0 + Math.PI, 0, Math.PI / 4] , scale: [1, 1, .35] }));
  const emb = mk(new THREE.OctahedronGeometry(.2), glow(P.glow, 3), { outline: false, pos: [0, H * .78, D * .62], scale: [.8, 1.2, .5] }); T.add(emb);
  { const h = glowSprite(P.glow, 1.6); h.position.set(0, H * .78, D * .75); T.add(h); r.extras.push(t => h.scale.setScalar(1.4 + Math.sin(t * 5) * .2)); }
  for (let k = 0; k < 3; k++) T.add(mk(box(W * (.8 - k * .08), H * .09, D * 1.05), k % 2 ? main : trim, { pos: [0, H * (.32 - k * .1), .02] }));
  T.add(mk(box(.05, H * .9, .05), glow(P.glow, 2), { outline: false, pos: [0, H * .5, -D * .55] }));
  // เข็มขัด + ผ้ากันเปื้อนเกราะ
  r.hip.add(mk(cyl(W * .56, W * .58, .16, 18), trim, { pos: [0, .22, 0] }));
  r.hip.add(mk(box(.24, .24, .08), glow(P.glow, 2.4), { outline: false, pos: [0, .22, D * .5] }));
  [-1, 1].forEach(s => r.hip.add(mk(box(.34, .8, .08), main, { pos: [s * W * .36, -.28, D * .42], rot: [0, 0, s * .12] })));
  // ไหล่
  if (!opt.noPauldron) [-1, 1].forEach(s => {
    const sh = new THREE.Group(); sh.position.set(s * (W / 2 + o.armR * .55), H * .9, 0); T.add(sh);
    sh.add(mk(sph(.34 * (opt.pauld || 1), 14, 10), main, { scale: [1.15, .75, 1.05] }));
    for (let k = 0; k < 3; k++) sh.add(mk(cone(.07, .5 * (opt.pauld || 1), 5), trim, { outline: false, pos: [s * (.22 + k * .1), .2 - k * .05, 0], rot: [0, 0, -s * (.8 + k * .22)] }));
    sh.add(mk(new THREE.TorusGeometry(.34 * (opt.pauld || 1), .03, 6, 18), glow(P.glow, 2), { outline: false, rot: [Math.PI / 2, 0, 0], pos: [0, -.08, 0] }));
  });
  // แขน: ปลอกแขนเกราะ + แหวนเรืองแสง
  [r.armNear, r.armFar].forEach(a => {
    const len = o.armLen; a.add(mk(cyl(o.armR * 1.55, o.armR * 1.3, len * .42, 12), main, { pos: [0, -len * .72, 0] }));
    a.add(mk(new THREE.TorusGeometry(o.armR * 1.55, .025, 6, 16), glow(P.glow, 2.2), { outline: false, rot: [Math.PI / 2, 0, 0], pos: [0, -len * .52, 0] }));
    a.add(mk(cyl(o.armR * 1.25, o.armR * 1.25, .12, 12), trim, { pos: [0, -len * .15, 0] }));
    const hand = a.children[1]; hand.material = trim; hand.scale.set(1.15, 1.0, 1.25);
  });
  // ขา: เกราะหน้าแข้ง รองเท้าบูต
  [r.legNear, r.legFar].forEach(l => {
    const ll = o.legLen - o.legR * 1.6;
    l.add(mk(cyl(o.legR * 1.35, o.legR * 1.1, ll * .45, 12), main, { pos: [0, -ll * .72, 0] }));
    l.add(mk(sph(o.legR * 1.35, 10, 8), trim, { pos: [0, -ll * .38, o.legR * .5], scale: [1, 1, .8] }));
    l.add(mk(new THREE.TorusGeometry(o.legR * 1.3, .025, 6, 16), glow(P.glow, 2.2), { outline: false, rot: [Math.PI / 2, 0, 0], pos: [0, -ll * .55, 0] }));
    const foot = l.children[1]; foot.material = main; foot.scale.set(1.2, .8, 2.2); foot.position.z += o.legR * .8;
  });
  // หมวกเกราะ + ไบเซอร์เรืองแสง + ครีบแก้ม
  r.head.material = metal(P.helm ?? P.main); r.head.scale.set(1, 1.08, 1.05);
  const R = o.headR;
  r.headG.add(mk(box(R * 1.45, R * .34, R * .35), glow(P.visor ?? P.glow, 3), { outline: false, pos: [0, R * .12, R * .78], rot: [-.06, 0, 0] }));
  { const h = glowSprite(P.visor ?? P.glow, 1.5); h.position.set(0, R * .12, R * 1.0); r.headG.add(h); }
  [-1, 1].forEach(s => r.headG.add(mk(box(R * .14, R * .65, R * .7), trim, { pos: [s * R * .92, -R * .05, R * .1], rot: [0, 0, s * .12] })));
  r.headG.add(mk(box(R * .9, R * .3, R * .5), dark, { pos: [0, -R * .55, R * .55] }));
  return { main, dark, trim };
}

const THEME = { ninja: 0x2de6c4, robot: 0x38e8ff, mage: 0xb46bff, fox: 0xff7a2a, panda: 0x3dff8a, dragon: 0xff5a2a };
function heroBase(side, extra = {}) {
  return { side, legLen: 1.95, armLen: 1.2, armR: .17, legR: .2, torsoW: 1.0, torsoH: 1.5, torsoD: .62, headR: .5, shape: 'box', eyes: false, skin: 0x222233, suit: 0x222233, suit2: 0x111122, limb: 0x222233, hand: 0x222233, foot: 0x222233, ...extra };
}

function build(id, acc, side) {
  let r;
  if (id === 'robot') {                                   // อัศวินอีจิส: เกราะมุกขาว-ทอง ผ้าคลุม โล่โฮโลแกรม
    r = rig(heroBase(side, { torsoW: 1.15, torsoD: .7, armR: .2 }));
    const P = { main: 0xaab6cf, dark: 0x3a4560, trim: 0xd9a63a, glow: 0x38e8ff };
    armorize(r, P, { pauld: 1.25 });
    const M = r.M;
    r.headG.add(mk(cone(.16, 1.1, 4), M(0xff3d5a, { emissive: 0x880022, emissiveIntensity: .8 }), { pos: [0, .75, -.2], rot: [-.5, 0, 0], scale: [.7, 1, 2.4] }));
    r.headG.add(mk(box(.07, .9, .35), M(0xffc24a, { metalness: .9, roughness: .2 }), { pos: [0, .55, .05] }));
    const cape = ribbon(M, { len: 3.2, segs: 6, w: 1.0, color: 0x9a1b3c, glow: 0xffc24a }); cape.root.position.set(0, r.o.torsoH * .95, -.4); r.torso.add(cape.root); r.extras.push(t => sway(cape, t, .35, 0, 2));
    const sh = new THREE.Group(); const disc = mk(cyl(.7, .7, .06, 6), M(0x38e8ff, { emissive: 0x38e8ff, emissiveIntensity: 1.4, transparent: true, opacity: .55 }), { outline: false, rot: [Math.PI / 2, 0, 0] }); sh.add(disc); sh.add(mk(new THREE.TorusGeometry(.7, .05, 6, 6), M(0xffc24a, { metalness: .9 }), { outline: false })); sh.position.set(.35, -1.0, .55); r.armFar.add(sh); r.extras.push(t => { sh.rotation.z = t * .6; });
  } else if (id === 'mage') {                             // นักปราชญ์อาร์เคน: เสื้อคลุมยาว วงแหวนรูน คริสตัลลอย
    r = rig(heroBase(side, { torsoW: .95, headR: .5 }));
    const P = { main: 0x6a3fc8, dark: 0x2a1560, trim: 0xc9a52e, glow: 0xb46bff, helm: 0x3a1c80, visor: 0xb46bff };
    armorize(r, P, { pauld: .8 });
    const M = r.M, coat = M(0x2a1560, { metalness: .35, roughness: .55 });
    r.hip.add(mk(cone(.95, 2.3, 4), coat, { pos: [0, -.55, 0], rot: [Math.PI, Math.PI / 4, 0], scale: [1, 1, .8] }));
    r.hip.add(mk(box(.5, 2.1, .06), M(0xffd23f, { metalness: .9, roughness: .25 }), { pos: [0, -.5, .6] }));
    r.legNear.visible = r.legFar.visible = false;
    r.headG.add(mk(cone(.62, .75, 6), coat, { pos: [0, .35, -.18], rot: [-.35, 0, 0] }));        // ฮู้ดแหลม
    const rings = [1.3, 1.65, 2.0].map((rr, k) => { const rg = mk(new THREE.TorusGeometry(rr, .03, 6, 48), M(0xb46bff, { emissive: 0xb46bff, emissiveIntensity: 2.4 }), { outline: false }); rg.position.set(0, r.o.torsoH * .6, 0); r.torso.add(rg); return { rg, k }; });
    r.extras.push(t => rings.forEach(({ rg, k }) => { rg.rotation.x = Math.PI / 2 + Math.sin(t * (.8 + k * .3)) * .5; rg.rotation.y = t * (.6 + k * .25) * (k % 2 ? -1 : 1); }));
    const orb = mk(sph(.28, 14, 12), M(0xd89bff, { emissive: 0xb46bff, emissiveIntensity: 3 }), { outline: false }); r.torso.add(orb);
    { const h = glowSprite(0xb46bff, 1.8); orb.add(h); }
    r.extras.push(t => orb.position.set(-1.35 * (r.o.side), r.o.torsoH * .7 + Math.sin(t * 2.2) * .18, .35));
    for (let k = 0; k < 3; k++) { const cr = mk(new THREE.OctahedronGeometry(.16), M(0xd89bff, { emissive: 0xb46bff, emissiveIntensity: 2 }), { outline: false }); r.headG.add(cr); r.extras.push(t => cr.position.set(Math.cos(t * 1.4 + k * 2.1) * .78, .85 + Math.sin(t * 2 + k) * .08, Math.sin(t * 1.4 + k * 2.1) * .78)); }
  } else if (id === 'fox') {                              // คิตสึเนะนีออน: หน้ากากจิ้งจอก หางเรืองส้มหลายเส้น
    r = rig(heroBase(side, { torsoW: .9, torsoH: 1.4, legLen: 2.0, armLen: 1.25 }));
    const P = { main: 0xc9c0e0, dark: 0x2a1840, trim: 0xff7a2a, glow: 0xff7a2a, visor: 0xff7a2a };
    armorize(r, P, { pauld: .85 });
    const M = r.M, ear = M(0xf4eefc, { metalness: .6, roughness: .3 }), inner = M(0xff7a2a, { emissive: 0xff7a2a, emissiveIntensity: 2 });
    [-1, 1].forEach(s => { r.headG.add(mk(cone(.2, .9, 4), ear, { pos: [s * .32, .78, -.08], rot: [0, 0, -s * .14] })); r.headG.add(mk(cone(.1, .62, 4), inner, { outline: false, pos: [s * .32, .72, .04], rot: [0, 0, -s * .14] })); });
    r.headG.add(mk(cone(.26, .62, 4), ear, { pos: [0, -.12, .72], rot: [Math.PI / 2, Math.PI / 4, 0] }));
    r.headG.add(mk(sph(.07, 8, 8), M(0x111111), { outline: false, pos: [0, -.1, 1.02] }));
    const tails = [-2, -1, 0, 1, 2].map((k, i) => { const rb = ribbon(M, { len: 2.9 - Math.abs(k) * .25, segs: 6, w: .75 - Math.abs(k) * .08, color: 0xf4eefc, glow: 0xff7a2a, thick: .14, taper: .35 }); rb.root.position.set(0, .25, -.45); rb.root.rotation.set(2.45, 0, k * .42); r.hip.add(rb.root); return { rb, i }; });
    r.extras.push(t => tails.forEach(({ rb, i }) => sway(rb, t, .5, i * .7, 2.4)));
    const cape = ribbon(M, { len: 1.5, segs: 4, w: .8, color: 0x2a1840, glow: 0xff7a2a }); cape.root.position.set(0, r.o.torsoH * .95, -.35); r.torso.add(cape.root); r.extras.push(t => sway(cape, t, .4, 1, 2.6));
  } else if (id === 'panda') {                            // ไททันบรูเซอร์: เกราะหนา กำปั้นยักษ์ ปืนใหญ่ไหล่
    r = rig(heroBase(side, { torsoW: 1.55, torsoH: 1.45, torsoD: 1.0, armR: .3, legR: .3, headR: .62, legLen: 1.7, armLen: 1.0, shape: 'box' }));
    const P = { main: 0xc4c4d0, dark: 0x1b1b22, trim: 0x3dff8a, glow: 0x3dff8a, helm: 0xc4c4d0 };
    armorize(r, P, { pauld: 1.5 });
    const M = r.M, blk = M(0x1b1b22, { metalness: .5, roughness: .4 });
    [-1, 1].forEach(s => { r.headG.add(mk(sph(.26, 12, 10), blk, { pos: [s * .5, .58, -.05] })); r.torso.add(mk(cyl(.2, .26, 1.1, 10), blk, { pos: [s * 1.25, r.o.torsoH * 1.15, -.2], rot: [Math.PI / 2 - .25, 0, 0] })); r.torso.add(mk(sph(.17, 8, 8), M(0x3dff8a, { emissive: 0x3dff8a, emissiveIntensity: 3 }), { outline: false, pos: [s * 1.25, r.o.torsoH * 1.15 + .25, .3] })); });
    [r.armNear, r.armFar].forEach(a => { const f = a.children[1]; f.scale.set(1.9, 1.7, 1.9); a.add(mk(new THREE.TorusGeometry(.5, .05, 6, 18), M(0x3dff8a, { emissive: 0x3dff8a, emissiveIntensity: 2.6 }), { outline: false, rot: [Math.PI / 2, 0, 0], pos: [0, -1.55, 0] })); });
    r.headG.add(mk(sph(.09, 8, 8), blk, { outline: false, pos: [0, -.15, .98], scale: [1.4, 1, 1] }));
  } else if (id === 'dragon') {                           // ดราโคนิกแลนเซอร์: เขาแหลม ปีกใบมีด หางดาบ
    r = rig(heroBase(side, { torsoW: 1.05, headR: .52 }));
    const P = { main: 0x2f9c63, dark: 0x124a2e, trim: 0xc9a52e, glow: 0xff5a2a, visor: 0xff5a2a };
    armorize(r, P, { pauld: 1.0 });
    const M = r.M, horn = M(0xffd23f, { metalness: .9, roughness: .25 });
    [-1, 1].forEach(s => { r.headG.add(mk(cone(.13, 1.25, 6), horn, { pos: [s * .38, .62, -.45], rot: [-1.0, 0, -s * .5] })); r.headG.add(mk(cone(.08, .6, 5), horn, { pos: [s * .56, .2, -.2], rot: [-.6, 0, -s * 1.15] })); });
    const wm = M(0x0b2a1c, { metalness: .8, roughness: .3, side: THREE.DoubleSide }), wg = M(0xff5a2a, { emissive: 0xff5a2a, emissiveIntensity: 2 });
    const wings = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .35, r.o.torsoH * .9, -.4); r.torso.add(g); for (let k = 0; k < 4; k++) { const b = mk(box(.12, 2.1 - k * .35, .05), wm, { pos: [0, 1.0 - k * .1, 0] }), p = new THREE.Group(); p.rotation.z = -s * (.35 + k * .3); p.add(b); b.position.y = (2.1 - k * .35) / 2; const e = mk(box(.04, 2.1 - k * .35, .06), wg, { outline: false, pos: [s * .07, (2.1 - k * .35) / 2, 0] }); p.add(e); g.add(p); } g.rotation.y = s * .5; return { g, s }; });
    r.extras.push(t => wings.forEach(({ g, s }, i) => { g.rotation.z = s * (Math.sin(t * 3.4 + i) * .12); }));
    const tail = ribbon(M, { len: 3.0, segs: 6, w: .35, color: 0x1d5a3a, glow: 0xff5a2a, thick: .3, taper: .4 }); tail.root.position.set(0, .2, -.4); tail.root.rotation.x = 2.2; r.hip.add(tail.root);
    tail.root.children[0].add(mk(cone(.28, .9, 4), horn, { pos: [0, -3.5, 0], rot: [Math.PI, 0, 0], scale: [1, 1, .3] }));
    r.extras.push(t => sway(tail, t, .55, 0, 2.2));
  } else {                                                // เงามีดดาบ (นินจา): เกราะดำ-เขียวมรกต ผ้าพันคอพลังงาน ดาบแสง
    r = rig(heroBase(side, { torsoW: .92, torsoH: 1.4, legLen: 2.0, armLen: 1.25 }));
    const P = { main: 0x34466e, dark: 0x141c30, trim: 0x2de6c4, glow: 0x2de6c4, helm: 0x1c2640, visor: 0x2de6c4 };
    armorize(r, P, { pauld: .7 });
    const M = r.M;
    r.headG.add(mk(cone(.5, .7, 4), M(0x0f1522, { metalness: .7, roughness: .3 }), { pos: [0, .55, -.35], rot: [-.8, Math.PI / 4, 0], scale: [.6, 1, 1.6] }));
    const scarf = ribbon(M, { len: 3.6, segs: 7, w: .42, color: 0x0b6e60, glow: 0x2de6c4, thick: .04, taper: .5 }); scarf.root.position.set(.1, -.1, -.45); scarf.root.rotation.x = 1.9; r.headG.add(scarf.root); r.extras.push(t => sway(scarf, t, .6, 0, 3.2));
    r.torso.add(mk(box(.07, 2.4, .05), M(0x2de6c4, { emissive: 0x2de6c4, emissiveIntensity: 3 }), { outline: false, pos: [.3, r.o.torsoH * .95, -.52], rot: [0, 0, .62] }));
    r.torso.add(mk(box(.14, .5, .08), M(0x0f1522, { metalness: .7 }), { pos: [-.12, r.o.torsoH * .42, -.52], rot: [0, 0, .62] }));
  }
  addAccessory(r, acc);
  r.theme = THEME[id] ?? THEME.ninja;
  return r;
}

let _glow;
function glowSprite(color, size) {
  if (!_glow) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); _glow = new THREE.CanvasTexture(c); }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: _glow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .9 }));
  sp.scale.set(size, size, 1); return sp;
}

/** หนวดเป็นข้อต่อซ้อนกัน (ห้อยลงตามแกน -Y) ขยับเป็นคลื่นได้ */
function tentacle(M, { len = 5, segs = 8, r0 = .45, r1 = .05, color = 0x2a3676, glow = 0xff2fd0 }) {
  const root = new THREE.Group(), links = []; let parent = root; const segL = len / segs;
  const body = M(color, { metalness: .45, roughness: .42 }), band = M(glow, { emissive: glow, emissiveIntensity: 2.2 });
  for (let i = 0; i < segs; i++) {
    const a = r0 + (r1 - r0) * (i / segs), b = r0 + (r1 - r0) * ((i + 1) / segs);
    const link = new THREE.Group(); link.position.y = i ? -segL : 0;
    const m = mk(cyl(a, b, segL * 1.06, 10), body, { pos: [0, -segL / 2, 0] }); link.add(m);
    if (i % 2 === 1 && i < segs - 1) link.add(mk(new THREE.TorusGeometry(b * 1.05, b * .16, 6, 14), band, { outline: false, pos: [0, -segL * .92, 0], rot: [Math.PI / 2, 0, 0] }));
    parent.add(link); parent = link; links.push(link);
  }
  parent.add(mk(sph(r1 * 2.4, 10, 8), M(0x3aa8ff, { emissive: 0x2a8cff, emissiveIntensity: 3 }), { outline: false, pos: [0, -segL, 0] }));
  return { root, links };
}

/** สายฟ้า: เส้นซิกแซกที่สุ่มใหม่ทุกเฟรม (เรืองด้วยบลูม) */
function makeBolt(parent, color = 0x59c4ff) {
  const N = 16, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
  line.frustumCulled = false; parent.add(line);
  return { line, N, set(from, to, jitter, opacity) {
    const a = geo.attributes.position;
    for (let i = 0; i < N; i++) { const k = i / (N - 1), w = Math.sin(Math.PI * k) * jitter;
      a.setXYZ(i, from.x + (to.x - from.x) * k + (Math.random() - .5) * w, from.y + (to.y - from.y) * k + (Math.random() - .5) * w, from.z + (to.z - from.z) * k + (Math.random() - .5) * w); }
    a.needsUpdate = true; line.material.opacity = opacity; } };
}

/** โมเดลบอส: ปีศาจกลจักรน้ำลึก — เกราะดำ ตาและแกนเรืองฟ้า ซี่โครงเรืองชมพู หนวดเป็นฝูง สายฟ้าที่มือ (ดีไซน์ของเราเอง อ้างอิงบรรยากาศจากภาพที่ผู้ใช้ให้) */
function buildBossRig() {
  const r = rig({ side: -1, shape: 'cap', legLen: 1.6, armLen: 1.9, armR: .34, legR: .3, torsoW: 2.3, torsoH: 2.5, torsoD: 1.5, headR: .95,
    skin: 0x1c2552, suit: 0x2a3676, suit2: 0x1a2250, limb: 0x34428c, hand: 0x1a2250, legC: 0x1a2250, foot: 0x1a2250, suitOpt: { metalness: .45, roughness: .45 }, handOpt: { metalness: .45, roughness: .45 }, eyes: false });
  const M = r.M, BLUE = 0x3aa8ff, PINK = 0xff2fd0;
  const blue = () => M(BLUE, { emissive: 0x2a8cff, emissiveIntensity: 3 }), pink = () => M(PINK, { emissive: 0xff10b8, emissiveIntensity: 2.4 });
  r.legNear.visible = r.legFar.visible = false;                     // ลอยตัว ไม่มีขา — ใช้หนวดแทน
  // ซี่โครงเรืองชมพู + แกนพลังสีฟ้า
  for (let i = 0; i < 5; i++) r.torso.add(mk(new THREE.TorusGeometry(1.0 - Math.abs(i - 2) * .06, .05, 8, 26), pink(), { outline: false, pos: [0, .7 + i * .38, .08], rot: [Math.PI / 2, 0, 0], scale: [1, 1.3, 1] }));
  r.torso.add(mk(sph(.34, 14, 12), blue(), { outline: false, pos: [0, 1.65, .75] }));
  { const h = glowSprite(0x3aa8ff, 2.6); h.position.set(0, 1.65, .95); r.torso.add(h); r.extras.push(t => h.scale.setScalar(2.4 + Math.sin(t * 6) * .35)); }
  r.torso.add(mk(new THREE.TorusGeometry(.48, .06, 8, 24), M(0x2a3a7a, { metalness: .8, roughness: .3 }), { pos: [0, 1.65, .74] }));
  // หัว: หมวกเกราะ ตาเรืองฟ้าเฉียง เขี้ยวกราม
  r.head.scale.set(1, 1.15, 1);
  [-1, 1].forEach(s => {
    r.headG.add(mk(sph(.2, 10, 8), blue(), { outline: false, pos: [s * .4, .12, .82], scale: [1.5, .55, .6], rot: [0, 0, -s * .35] }));
    { const h = glowSprite(0x59c4ff, 1.1); h.position.set(s * .4, .12, .95); r.headG.add(h); }
    r.headG.add(mk(cone(.1, 1.7, 6), M(0x1b2250, { metalness: .8, roughness: .3 }), { pos: [s * .5, .75, -.4], rot: [-.9, 0, -s * .55] }));
    r.headG.add(mk(cone(.08, 1.2, 6), M(0x1b2250, { metalness: .8, roughness: .3 }), { pos: [s * .72, .3, -.3], rot: [-.5, 0, -s * 1.0] }));
    const sh = new THREE.Group(); sh.position.set(s * 1.55, 2.1, 0); r.torso.add(sh);
    sh.add(mk(cone(.42, 1.5, 6), M(0x151a3a, { metalness: .8, roughness: .3 }), { pos: [s * .25, .6, -.1], rot: [0, 0, -s * .55] }));
    sh.add(mk(sph(.5, 12, 10), M(0x1b2250, { metalness: .8, roughness: .3 })));
  });
  r.headG.add(mk(box(.95, .1, .12), pink(), { outline: false, pos: [0, -.35, .84] }));
  for (let i = 0; i < 6; i++) r.headG.add(mk(cone(.06, .22, 5), M(0xcfe8ff), { outline: false, pos: [-.4 + i * .16, -.48, .84], rot: [Math.PI, 0, 0] }));
  // กรงเล็บ + แสงที่ฝ่ามือ
  [r.armNear, r.armFar].forEach(a => { [-1, 0, 1].forEach(k => a.add(mk(cone(.07, .5, 5), M(0xcfe8ff), { outline: false, pos: [k * .17, -2.75, .08], rot: [Math.PI, 0, 0] }))); a.add(mk(sph(.2, 10, 8), blue(), { outline: false, pos: [0, -2.55, .15] })); const h = glowSprite(0x59c4ff, 1.8); h.position.set(0, -2.55, .15); a.add(h); });
  // หนวด: ด้านหลัง/ข้างลำตัว (โค้งขึ้น) + ใต้ลำตัว (ห้อยลง) + จากหัว
  const tents = [];
  const add = (parent, pos, rot, o, amp, ph) => { const t = tentacle(M, o); t.root.position.set(...pos); t.root.rotation.set(...rot); parent.add(t.root); tents.push({ t, amp, ph }); };
  [[-1, 2.1], [1, 2.1], [-1, 1.2], [1, 1.2]].forEach(([s, y], i) => add(r.torso, [s * 1.0, y, -.5], [-.7, 0, s * (2.0 + i * .12)], { len: 6.2, segs: 9, r0: .6, r1: .07 }, .38, i));
  [[-1, .3], [1, .3]].forEach(([s, z], i) => add(r.torso, [s * .7, 2.6, -.4], [-.9, 0, s * (2.6)], { len: 4.2, segs: 8, r0: .4, r1: .06 }, .3, i + 4));
  [[-.5, .3], [.5, .3], [0, -.4], [-.9, -.2], [.9, -.2]].forEach(([x, z], i) => add(r.hip, [x, 0, z], [0, 0, x * .6], { len: 3.6 + (i % 2) * .8, segs: 8, r0: .5, r1: .08 }, .35, i * 1.3));
  [-1, 1].forEach((s, i) => add(r.headG, [s * .3, .5, -.75], [-1.2, 0, s * 1.4], { len: 3.4, segs: 7, r0: .24, r1: .05 }, .45, i * 2));
  r.extras.push((t) => tents.forEach(({ t: tt, amp, ph }) => tt.links.forEach((l, i) => { l.rotation.z = Math.sin(t * 2.1 + ph - i * .55) * amp * (.3 + i * .07); l.rotation.x = Math.cos(t * 1.7 + ph * 1.3 - i * .5) * amp * .45 * (.3 + i * .07); })));
  // สายฟ้า: ที่มือ (ยาวขึ้นตอนโจมตี) และกระโดดรอบแกนอก
  const bN = makeBolt(r.armNear), bN2 = makeBolt(r.armNear, 0xa8e2ff), bF = makeBolt(r.armFar), bC = makeBolt(r.torso, 0x59c4ff), bC2 = makeBolt(r.torso, 0xff6ae6);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), hand = V(0, -2.55, .15);
  r.extras.push((t, st) => {
    const atk = st && (st.pose === 'PUNCH' || st.pose === 'THROW'), grd = st && st.pose === 'GUARD', L = atk ? 4.2 : grd ? 1.6 : 1.0, o = atk ? 1 : .55 + .3 * Math.sin(t * 40);
    bN.set(hand, V(0, -2.55 - L, .15), atk ? .9 : .45, o); bN2.set(hand, V((Math.random() - .5) * .6, -2.55 - L * .8, .5), atk ? 1.2 : .6, o * .8);
    bF.set(hand, V(0, -2.55 - (atk ? 1.4 : .8), .15), .5, .5 + .3 * Math.sin(t * 33 + 1));
    const a = t * 3; bC.set(V(0, 1.65, .8), V(Math.cos(a) * 1.3, 1.65 + Math.sin(a * 1.7) * .9, .5), .55, .5 + .4 * Math.sin(t * 25));
    bC2.set(V(0, 1.65, .8), V(Math.cos(a + 3) * 1.1, 1.3 + Math.sin(a * 1.3) * .8, .6), .5, .35 + .3 * Math.sin(t * 19));
  });
  return r;
}

export class Character {
  constructor(rigObj, side, hint) {
    this.r = rigObj; this.side = side;
    this.holder = new THREE.Group(); this.holder.rotation.order = 'ZYX'; this.holder.add(rigObj.root);   // ล้ม/เอนตัวในระนาบหน้าจอ (หลังหมุนหันหน้า)
    this.mats = rigObj.mats;
    if (hint) { rigObj.root.position.y = hint.lift; this.h = hint.h; }      // บอส: หนวด/ปีกยื่นเกินตัว จึงกำหนดความสูงอ้างอิงเอง
    else { const b = new THREE.Box3().setFromObject(rigObj.root); rigObj.root.position.y -= b.min.y; this.h = b.max.y - b.min.y; }
    this.baseHipY = rigObj.hip.position.y;
    this.cur = { an: 0, af: 0, ln: 0, lf: 0, tY: 0, tX: 0, hY: 0, anz: 0, afz: 0 };
  }
  /** state: { pose: 'PUNCH'|'KICK'|'THROW'|'GUARD'|null, hurt: bool } */
  update(dt, t, state) {
    const r = this.r, c = this.cur, k = Math.min(1, dt * 14), s = this.side, w = t * 2.3;
    let g = { an: Math.sin(w) * .15 + .12, af: -Math.sin(w) * .15 + .12, ln: Math.sin(w) * .07, lf: -Math.sin(w) * .07, tY: 0, tX: Math.sin(w) * .02, hY: Math.sin(w * 2) * .03, anz: 0, afz: 0 };
    switch (state.pose) {
      case 'PUNCH': g = { an: -1.65, af: -.65, ln: .25, lf: -.2, tY: -s * .45, tX: .12, hY: -.08, anz: 0, afz: -s * .2 }; break;
      case 'KICK': g = { an: .55, af: -.7, ln: -1.45, lf: .1, tY: 0, tX: -.28, hY: -.05, anz: 0, afz: 0 }; break;
      case 'THROW': g = { an: -2.3, af: -2.3, ln: .1, lf: .1, tY: 0, tX: .38, hY: -.16, anz: s * .12, afz: -s * .12 }; break;
      case 'GUARD': g = { an: -1.3, af: -1.35, ln: .2, lf: -.2, tY: 0, tX: .1, hY: -.22, anz: -s * .55, afz: s * .55 }; break;
    }
    if (state.hurt) g = { an: .9, af: .9, ln: -.15, lf: .25, tY: 0, tX: -.55, hY: -.1, anz: 0, afz: 0 };
    for (const key in g) c[key] += (g[key] - c[key]) * k;
    r.armNear.rotation.set(c.an, 0, c.anz); r.armFar.rotation.set(c.af, 0, c.afz);
    r.legNear.rotation.x = c.ln; r.legFar.rotation.x = c.lf;
    r.torso.rotation.set(c.tX, c.tY, 0); r.hip.position.y = this.baseHipY + c.hY;
    r.headG.rotation.x = -c.tX * .5 + Math.sin(t * 2.1) * .03;
    r.extras.forEach(f => f(t, state));
  }
  /** สีออร่า: เปลี่ยนสีเส้นแสง/ไบเซอร์/วงแหวน/ฮาโลทั้งหมดที่เป็นสีธีมของตัวละคร (null = กลับเป็นสีธีมเดิม) */
  setAura(hex) {
    const theme = this.r.theme; if (theme == null) return;
    const target = hex == null ? null : new THREE.Color(hex);
    this.mats.forEach(m => {
      if ((m.userData.e0 ?? 0) !== theme && m.userData.c0 !== theme) return;
      m.userData.auraMat = true;
      if (target) { m.emissive.copy(target); if (m.userData.c0 === theme) m.color.copy(target); m.userData.eAura = target.getHex(); }
      else { m.emissive.setHex(m.userData.e0 ?? 0); if (m.userData.c0 === theme) m.color.setHex(theme); m.userData.eAura = undefined; }
    });
    this.holder.traverse(o => { if (o.isSprite && o.material) { if (o.userData.c0 === undefined) o.userData.c0 = o.material.color.getHex(); if (o.userData.c0 === theme || o.userData.c0 === (this.r.theme2 ?? -1)) o.material.color.copy(target || new THREE.Color(theme)); } });
    this.auraHex = hex;
  }
  flash(hex, intensity) {
    this.mats.forEach(m => { if (intensity > 0) { m.emissive.setHex(hex); m.emissiveIntensity = intensity; } else if (!m.userData.glow) { m.emissive.setHex(m.userData.eAura ?? m.userData.e0 ?? 0x000000); m.emissiveIntensity = m.userData.i0 ?? 0; } });
  }
  dispose() { this.holder.traverse(o => { o.geometry?.dispose?.(); }); this.mats.forEach(m => m.dispose()); }
}

export function buildFighter(id, acc) { const rg = build(id, acc, 1); rg.mats.forEach(m => { m.userData.e0 = m.emissive.getHex(); m.userData.i0 = m.emissiveIntensity; m.userData.c0 = m.color.getHex(); }); const ch = new Character(rg, 1); ch.theme = rg.theme; return ch; }
export function buildBoss() { const rg = buildBossRig(); rg.mats.forEach(m => { m.userData.e0 = m.emissive.getHex(); m.userData.i0 = m.emissiveIntensity; }); return new Character(rg, -1, { lift: 2.8, h: 8.8 }); }
