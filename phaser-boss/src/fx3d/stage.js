// ฉากต่อสู้ 3 มิติ (Three.js): ตัวละคร voxel + เมืองนีออน + กล้องเคลื่อนไหว + บลูม
// ทำงานคู่กับฉาก Phaser เดิม: ภาพสไปรต์ 2D ถูกซ่อนไว้เป็น "พร็อกซี" ตำแหน่ง/มุม/สี ของมันขับโมเดล 3D ทุกเฟรม
// ปิดได้ทุกเมื่อ (fallback เป็น 2D) — ดู Fight.js
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { buildFighter, buildBoss } from './characters.js';

const W = 960, H = 540;
const rand = (a, b) => a + Math.random() * (b - a);
const cyl3 = (rt, rb, h) => new THREE.CylinderGeometry(rt, rb, h, 40);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Stage3D {
  constructor(game) {
    this.game = game; this.t = 0; this.running = false; this.fx = []; this.shakeT = 0; this.shakeI = 0; this.punchT = 0;
    this.ko = null; this.quality = 'high'; this.frames = []; this.onSlow = null; this.badStreak = 0;
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, { position: 'fixed', zIndex: 0, pointerEvents: 'none', display: 'none' });
    document.body.prepend(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // เครื่องที่ใช้ WebGL แบบซอฟต์แวร์ (ไม่มี GPU จริง) → เริ่มที่คุณภาพต่ำทันที (setQuality เรียกหลังสร้างฉากเสร็จ)
    try { const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); this.softGL = !!ext && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))); } catch { this.softGL = false; }
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0420); this.scene.fog = new THREE.FogExp2(0x1a0838, 0.012);
    // สภาพแวดล้อมสะท้อนแสง (PBR): ทำให้เกราะโลหะ/เคลือบเงาดูมีมิติและพรีเมียม
    { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; this.scene.environmentIntensity = .42; pm.dispose(); }
    this.camera = new THREE.PerspectiveCamera(38, W / H, 0.5, 400);
    this.camBase = new THREE.Vector3(0, 7, 26); this.camLook = new THREE.Vector3(0, 3.2, 0);
    // กล้องอ้างอิงคงที่: ใช้แปลงพิกัดพร็อกซี 2D → ตำแหน่งโลก 3D เพื่อให้กล้องจริงเคลื่อนที่/ซูมได้อย่างอิสระ
    this.refCam = new THREE.PerspectiveCamera(38, W / H, .5, 400); this.refCam.position.copy(this.camBase); this.refCam.lookAt(this.camLook); this.refCam.updateMatrixWorld(); this.refCam.updateProjectionMatrix();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.5, 0.88);
    this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    // เกรดสีภาพยนตร์: วิญเญตต์ + ขอบสีเหลื่อม (chromatic aberration) + เกรน + โทนทีล/แมเจนตา
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, amt: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float time; uniform float amt;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
        void main(){
          vec2 c = vUv - .5; float d = dot(c,c);
          vec2 off = c * d * .010 * amt;
          vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
          float l = dot(col, vec3(.299,.587,.114));
          col = mix(col, col * vec3(.92,1.0,1.1), smoothstep(.0,.5,.5 - l) * .35);      // เงาเป็นโทนฟ้า-ม่วง
          col = mix(col, col * vec3(1.08,.98,.96), smoothstep(.5,1.,l) * .25);          // ไฮไลต์อุ่นเล็กน้อย
          col = (col - .5) * (1. + .08 * amt) + .5;                                       // คอนทราสต์
          col *= 1. - d * 1.15 * amt;                                                     // วิญเญตต์
          col += (rnd(vUv * 1000.) - .5) * .022 * amt;                                    // เกรนฟิล์ม
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.composer.addPass(this.grade);
    this.mode = 'fight'; this.heroYaw = .7; this.heroAuto = true;
    this.buildWorld();
    this.onResize = () => this.layout();
    addEventListener('resize', this.onResize);
    if (this.softGL) this.setQuality('low');
  }

  // ---------- โลก ----------
  buildWorld() {
    const S = this.scene;
    S.add(new THREE.HemisphereLight(0xb8a0ff, 0x2a1050, 1.5));
    const sun = new THREE.DirectionalLight(0xffd0ff, 1.1); sun.position.set(-10, 22, 14); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 14, bottom: -8, near: 1, far: 60 });
    S.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.95); fill.position.set(0, 8, 28); S.add(fill);   // แสงเติมด้านหน้า ให้เห็นหน้าตัวละคร
    // ไฟขอบ 2 สี จากด้านหลัง: ทำให้ตัวละครแยกจากฉากและดูเป็นหนังซีนมากขึ้น
    const rimA = new THREE.DirectionalLight(0xff3da8, 1.6); rimA.position.set(-12, 7, -14); S.add(rimA);
    const rimB = new THREE.DirectionalLight(0x38e8ff, 1.6); rimB.position.set(12, 6, -14); S.add(rimB);
    this.flashLight = new THREE.PointLight(0xffffff, 0, 22, 1.4); S.add(this.flashLight);
    this.pLight = new THREE.PointLight(0x38e8ff, 24, 30, 1.8); this.pLight.position.set(-8, 8, 8); S.add(this.pLight);
    this.bLight = new THREE.PointLight(0x66c0ff, 80, 34, 1.7); this.bLight.position.set(9, 9, 9); S.add(this.bLight);

    // พื้น: กริดนีออนเลื่อนช้าๆ
    const grid = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#0c0522'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff3d7f'; g.lineWidth = 4; g.strokeRect(0, 0, w, h);
      g.strokeStyle = '#8f5bff'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    });
    grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.repeat.set(30, 30); grid.anisotropy = 8;
    this.grid = grid;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: grid, emissiveMap: grid, emissive: 0xffffff, emissiveIntensity: .38, roughness: .4, metalness: .5, transparent: true, opacity: .78 }));
    this.floorMat = floor.material;
    // พื้นสะท้อนแสงนีออน (ลดความละเอียดเพื่อไม่ให้หนัก; ปิดเองเมื่อเครื่องช้า)
    this.mirror = new Reflector(new THREE.PlaneGeometry(240, 240), { color: 0x6a5a98, textureWidth: 512, textureHeight: 512, clipBias: .003 });
    this.mirror.rotation.x = -Math.PI / 2; this.mirror.position.y = -.03; S.add(this.mirror);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);

    // ตึก (instanced) สองข้างและด้านหลัง
    const winTex = [0, 1, 2].map(i => canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = '#0d0726'; g.fillRect(0, 0, w, h);
      const cols = ['#ff3d7f', '#38e8ff', '#ffd23f', '#b46bff'];
      for (let y = 6; y < h - 6; y += 14) for (let x = 6; x < w - 6; x += 12) if (Math.random() < .42) { g.fillStyle = cols[(Math.random() * 4) | 0]; g.fillRect(x, y, 6, 8); }
    }));
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 70; i++) {
      const w = rand(5, 11), h = rand(10, 46), d = rand(5, 11);
      const side = i % 2 ? 1 : -1;
      const x = side * rand(14, 70) * (i < 28 ? 1 : 1.6), z = -rand(14, 120);
      const tex = winTex[i % 3].clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(Math.max(1, w / 6), Math.max(1, h / 10));
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1a1038, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .9, roughness: .8 }));
      m.scale.set(w, h, d); m.position.set(x, h / 2, z); S.add(m);
    }
    // พระจันทร์ + แสงเรือง
    const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 32, 32), new THREE.MeshBasicMaterial({ color: 0xffe6f7 }));
    moon.position.set(26, 30, -110); S.add(moon);
    const glowTex = canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.4, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5fae, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 }));
    halo.scale.set(70, 70, 1); halo.position.copy(moon.position); S.add(halo);
    this.glowTex = glowTex;
    // ดาว
    const sp = new Float32Array(600 * 3); for (let i = 0; i < 600; i++) { sp[i * 3] = rand(-160, 160); sp[i * 3 + 1] = rand(25, 110); sp[i * 3 + 2] = -rand(60, 160); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    S.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: true, fog: false })));
    // สปอตไลต์กวาดฟ้า
    this.beams = [[-22, 0x38e8ff], [22, 0xff3d7f]].map(([x, c], i) => {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(.4, 3, 90, 16, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      cone.position.set(x * 1.8, 40, -70); cone.userData = { i, x }; S.add(cone); return cone;
    });
    // วงมนตร์รูนใต้เท้า (วาดด้วยโค้ด) : ผู้เล่นใช้สีออร่า บอสสีชมพู
    const rune = canvasTex(512, 512, (g, w) => {
      g.translate(w / 2, w / 2); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
      [[236, 6], [214, 2], [168, 4], [120, 2]].forEach(([r, lw]) => { g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); });
      for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, r0 = i % 6 === 0 ? 196 : 205; g.lineWidth = i % 6 === 0 ? 4 : 2; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * 214, Math.sin(a) * 214); g.stroke(); }
      for (let k = 0; k < 2; k++) { g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + k * Math.PI / 6, r = 168; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.save(); g.rotate(a); g.fillRect(-5, -150, 10, 26); g.beginPath(); g.moveTo(0, -112); g.lineTo(10, -128); g.lineTo(-10, -128); g.closePath(); g.fill(); g.restore(); }
    });
    this.runeTex = rune;
    const runeMat = c => new THREE.MeshBasicMaterial({ map: rune, color: c, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.bossRune = new THREE.Mesh(new THREE.CircleGeometry(1, 64), runeMat(0xff3da8)); this.bossRune.rotation.x = -Math.PI / 2; this.bossRune.position.y = .045; S.add(this.bossRune);
    // โดรนบินในเมือง
    this.drones = [];
    const dg = new THREE.BoxGeometry(.9, .18, .4);
    for (let i = 0; i < 14; i++) {
      const col = [0xff3da8, 0x38e8ff, 0xffd23f][i % 3], d = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ color: col, fog: false }));
      const tr = new THREE.Mesh(new THREE.PlaneGeometry(5, .12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); tr.position.x = -2.9; d.add(tr);
      d.userData = { sp: rand(4, 11) * (i % 2 ? 1 : -1), x: rand(-70, 70) };
      d.position.set(d.userData.x, rand(7, 30), -rand(14, 70)); d.scale.x = d.userData.sp > 0 ? 1 : -1; S.add(d); this.drones.push(d);
    }
    // ฝนเบาๆ (เส้นสั้นๆ ตกลงมา)
    const RN = 420, rp = new Float32Array(RN * 6);
    for (let i = 0; i < RN; i++) { const x = rand(-34, 34), y = rand(0, 32), z = rand(-34, 16); rp.set([x, y, z, x - .08, y - 1.1, z], i * 6); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xa8c0ff, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false })); this.rain.frustumCulled = false; S.add(this.rain);
    // วงออร่าใต้เท้าผู้เล่น (ฉากต่อสู้)
    this.auraRing = new THREE.Mesh(new THREE.CircleGeometry(1.3, 64), new THREE.MeshBasicMaterial({ map: this.runeTex, color: 0x38e8ff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.auraRing.rotation.x = -Math.PI / 2; this.auraRing.position.y = .05; S.add(this.auraRing);
    // แท่นแสดงตัวละคร (หน้าเลือกตัว)
    const plat = new THREE.Group(); plat.visible = false; S.add(plat); this.platform = plat;
    plat.add(new THREE.Mesh(cyl3(2.4, 2.55, .3), new THREE.MeshStandardMaterial({ color: 0x15183a, metalness: .85, roughness: .3 })));
    this.platformRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, .07, 8, 64), new THREE.MeshBasicMaterial({ color: 0x38e8ff })); this.platformRing.rotation.x = Math.PI / 2; this.platformRing.position.y = .16; plat.add(this.platformRing);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(1.7, .035, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6 })); inner.rotation.x = Math.PI / 2; inner.position.y = .17; plat.add(inner);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x59c4ff, transparent: true, opacity: .045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 4.6; plat.add(beam);
    // เถ้าลอย
    const n = 160, ep = new Float32Array(n * 3); for (let i = 0; i < n; i++) { ep[i * 3] = rand(-30, 30); ep[i * 3 + 1] = rand(0, 18); ep[i * 3 + 2] = rand(-20, 14); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    this.embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xff7ad9, size: .22, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }));
    S.add(this.embers);
  }

  // ---------- นักสู้ ----------
  /** ใช้สีออร่า (ว่าง = สีธีมของตัวละคร) กับโมเดล แสง และวงใต้เท้า */
  applyAura(auraHex) {
    if (!this.pm) return;
    this.pm.setAura(auraHex || null);
    const col = new THREE.Color(auraHex || this.pm.theme || 0x38e8ff);
    this.pLight.color.copy(col); this.platformRing.material.color.copy(col); this.auraRing.material.color.copy(col);
  }

  setFighters(charId, accId, auraHex) {
    [this.pm, this.bm].forEach(m => { if (m) { this.scene.remove(m.holder); m.dispose(); } });
    this.pm = buildFighter(charId, accId); this.bm = buildBoss();
    this.scene.add(this.pm.holder, this.bm.holder);
    this.applyAura(auraHex);
    this.setMode('fight');
  }
  setProxies(player, boss) { this.player = player; this.boss = boss; }

  // ---------- พิกัด ----------
  screenToPlane(px, py, out = new THREE.Vector3()) {
    const cam = this.refCam, v = new THREE.Vector3(px / W * 2 - 1, -(py / H * 2 - 1), .5).unproject(cam);
    const dir = v.sub(cam.position).normalize();
    const t = -cam.position.z / dir.z;
    return out.copy(cam.position).add(dir.multiplyScalar(t));
  }
  worldPerPx() { const a = this.screenToPlane(480, 300), b = this.screenToPlane(480, 400); return Math.abs(a.y - b.y) / 100; }

  syncModel(m, proxy, dispPx, faceY, dt) {
    if (!m || !proxy) return;
    const p = this.screenToPlane(proxy.x, proxy.y), wpp = this.worldPerPx();
    const tinted = proxy.isTinted, white = tinted && proxy.tintTopLeft === 0xffffff;
    const sc = (wpp * dispPx) / m.h;
    m.holder.position.set(p.x, Math.max(0, p.y), 0);
    m.holder.rotation.set(0, faceY, -proxy.angle * Math.PI / 180);
    m.holder.scale.setScalar(sc);
    m.update(dt, this.t + (m === this.bm ? 1.7 : 0), { pose: proxy.getData('pose'), hurt: white });
    m.flash(tinted ? proxy.tintTopLeft : 0, tinted ? (white ? 1.1 : .14) : 0);
  }

  // ---------- เอฟเฟกต์ที่ Fight.js เรียก ----------
  shake(dur, intensity) { this.shakeT = Math.max(this.shakeT, dur / 1000); this.shakeI = Math.max(this.shakeI, 0.25 + Math.min(intensity, .03) * 60); }
  punch() { this.punchT = .28; }
  /** กล้องเฉพาะท่า: wind (เตรียมท่า) | PUNCH | KICK | THROW | GUARD | CLASH */
  cinema(kind, dir = 1, dur = .8) { this.cine = { kind, dir, dur, t: 0 }; }
  setTension(v) { this.tension = v; }
  koCam(dir) { this.ko = { dir, t: 0 }; }
  shockwave(px, color = 0xffffff) {
    const p = this.screenToPlane(px, 372);
    const r = new THREE.Mesh(new THREE.RingGeometry(.5, .8, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    r.rotation.x = -Math.PI / 2; r.position.set(p.x, .06, 0); this.scene.add(r);
    this.fx.push({ kind: 'ring', obj: r, life: .6, t: 0 });
  }
  debris(px, py, colors, n = 18, speed = 12) {
    const p = this.screenToPlane(px, py); const geo = new THREE.BoxGeometry(.28, .28, .28);
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length];
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true }));
      m.position.set(p.x, Math.max(.4, p.y), rand(-.6, .6)); this.scene.add(m);
      this.fx.push({ kind: 'cube', obj: m, v: new THREE.Vector3(rand(-1, 1) * speed, rand(.2, 1.1) * speed, rand(-1, 1) * speed * .5), life: rand(.5, 1), t: 0 });
    }
  }

  // ---------- เอฟเฟกต์เฉพาะท่า (3D) ----------
  _add(obj, life, upd) { this.scene.add(obj); this.fx.push({ kind: 'custom', obj, life, t: 0, upd }); }
  _mat(color, op = .9) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); }
  /** ท่าโจมตีแต่ละแบบมีเอฟเฟกต์ของตัวเอง: PUNCH ระเบิดพลัง | KICK วงเสี้ยวใบมีด | THROW พายุหมุน | GUARD โล่หกเหลี่ยม */
  vfx(kind, px, py, dir = 1, hex = 0xffffff) {
    const p = this.screenToPlane(px, py), col = new THREE.Color(hex), y = Math.max(.8, p.y);
    { const F = this.flashLight; F.color.set(hex); F.position.set(p.x, y + 1, 3.5); this.flashT = .45; }       // แสงวาบสาดฉากตอนปะทะ (ไฟดวงเดียวที่มีอยู่แล้ว ไม่ทำให้เกิดการคอมไพล์ชเดอร์ใหม่)
    if (kind === 'PUNCH') {
      const g = new THREE.Group(); g.position.set(p.x, y, 1.2);
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); flash.scale.set(2, 2, 1); g.add(flash);
      for (let i = 0; i < 12; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(.12, 2.4, 4), this._mat(i % 2 ? 0xffffff : hex, .95)); sp.position.set(0, 0, 0); sp.rotation.z = i / 12 * Math.PI * 2; sp.userData.a = i / 12 * Math.PI * 2; sp.rotation.set(0, 0, sp.userData.a - Math.PI / 2); g.add(sp); }
      const ring = new THREE.Mesh(new THREE.RingGeometry(.6, .9, 40), this._mat(hex, .9)); g.add(ring);
      this._add(g, .55, (k) => { const e = 1 - (1 - k) * (1 - k); flash.scale.setScalar(2 + e * 7); flash.material.opacity = 1 - k; ring.scale.setScalar(1 + e * 6); ring.material.opacity = .9 * (1 - k);
        g.children.forEach((c, i) => { if (i > 0 && i < 13) { const a = c.userData.a, r = .7 + e * 3.4; c.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); c.scale.setScalar(Math.max(.01, 1 - k)); c.material.opacity = .95 * (1 - k); } }); });
      this.debris(px, py, [hex, 0xffffff], 14, 11);
    } else if (kind === 'KICK') {
      const g = new THREE.Group(); g.position.set(p.x, y, 1.4);
      const arc = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.35, 48, 1, -1.0, 2.0), this._mat(hex, .95)), arc2 = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.1, 48, 1, -.9, 1.8), this._mat(0xffffff, .95));
      g.add(arc, arc2); g.rotation.z = dir > 0 ? Math.PI : 0;      // เสี้ยวเปิดไปทางผู้โจมตี
      this._add(g, .5, (k) => { const e = 1 - (1 - k) * (1 - k); g.rotation.z = (dir > 0 ? Math.PI : 0) + dir * (-.9 + e * 1.8); g.scale.setScalar(.7 + e * .9); arc.material.opacity = .95 * (1 - k); arc2.material.opacity = (1 - k); });
      this.debris(px, py, [hex, 0xffffff], 12, 10);
    } else if (kind === 'THROW') {
      const N = 90, pos = new Float32Array(N * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: hex, size: .42, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })); pts.position.set(p.x, .2, 0);
      this._add(pts, .95, (k) => { const a = geo.attributes.position; for (let i = 0; i < N; i++) { const q = i / N, ang = q * Math.PI * 10 + k * 9, r = (1 - q * .55) * (.8 + k * 2.6) * (1 - k * .4), h = q * 6.5 * (.4 + k); a.setXYZ(i, Math.cos(ang) * r, h, Math.sin(ang) * r * .6); } a.needsUpdate = true; pts.material.opacity = 1 - k * k; });
      const col2 = new THREE.Mesh(new THREE.CylinderGeometry(.5, 2.2, 7, 24, 1, true), this._mat(hex, .22)); col2.position.set(p.x, 3.5, 0);
      this._add(col2, .9, (k) => { col2.rotation.y += .5; col2.scale.set(1 + k * 1.2, 1, 1 + k * 1.2); col2.material.opacity = .25 * (1 - k); });
      this.shockwave(px, hex); this.debris(px, 372, [hex, 0xffffff], 18, 9);
    } else if (kind === 'GUARD') {
      const g = new THREE.Group(); g.position.set(p.x + dir * 1.2, Math.max(2.2, y), 1.6);
      const hexM = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, .12, 6), this._mat(hex, .28)); hexM.rotation.x = Math.PI / 2; hexM.rotation.y = Math.PI / 6; g.add(hexM);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(2.0, 2.0, .12, 6)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending })); edge.rotation.x = Math.PI / 2; edge.rotation.y = Math.PI / 6; g.add(edge);
      const inner = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.25, 6), this._mat(0xffffff, .8)); inner.rotation.z = Math.PI / 6; g.add(inner);
      this._add(g, .75, (k) => { const e = k < .25 ? k / .25 : 1; g.scale.setScalar(.5 + e * .55 + k * .12); hexM.material.opacity = .3 * (1 - k); edge.material.opacity = 1 - k; inner.material.opacity = .8 * (1 - k); inner.rotation.z += .05; });
    }
  }
  /** ภาพเงาจางๆ ตามหลังตัวละครตอนพุ่งเข้าชน (side = 'player' | 'boss') */
  ghostTrail(side, hex = 0x38e8ff, count = 6, every = 38) {
    const m = side === 'player' ? this.pm : this.bm; if (!m) return;
    for (let i = 0; i < count; i++) setTimeout(() => {
      if (!this.running || !m.holder.parent) return;
      const g = m.holder.clone(true), mat = this._mat(hex, .32);
      g.traverse(o => { if (o.isMesh) { if (o.material && o.material.side === THREE.BackSide) o.visible = false; else o.material = mat; } else if (o.isSprite || o.isLine) o.visible = false; });
      this._add(g, .3, (k) => { mat.opacity = .32 * (1 - k); });
    }, i * every);
  }
  // ---------- วงจร ----------
  layout() {
    const r = this.game.canvas.getBoundingClientRect();
    Object.assign(this.canvas.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const pr = this.quality === 'low' ? 1 : Math.min(devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(r.width, r.height, false);
    this.composer.setPixelRatio(pr); this.composer.setSize(r.width, r.height);
  }
  show() { this.canvas.style.display = 'block'; this.layout(); if (!this.running) { this.running = true; this.last = performance.now(); this.loop(); } }
  hide() { this.running = false; this.canvas.style.display = 'none'; this.fx.forEach(f => this.scene.remove(f.obj)); this.fx = []; }
  setQuality(q) {
    this.quality = q; this.renderer.shadowMap.enabled = q !== 'low'; this.bloom.enabled = q !== 'low'; this.mirror.visible = q !== 'low'; this.floorMat.opacity = q === 'low' ? 1 : .78; this.layout();
  }

  loop = () => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const now = performance.now(), dt = Math.min(.05, (now - this.last) / 1000); this.last = now; this.t += dt;
    this.guardFps(dt);
    this.update(dt);
    if (this.quality === 'low') this.renderer.render(this.scene, this.camera); else this.composer.render();
  };

  /** เครื่องช้า: ลดคุณภาพก่อน ถ้ายังช้าให้เรียก onSlow (Fight.js จะปิด 3D รอบถัดไป) */
  guardFps(dt) {
    this.frames.push(dt); if (this.frames.length < 45) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length; this.frames = [];
    if (avg > .030) { this.badStreak++; if (this.quality === 'high') this.setQuality('low'); else if (this.badStreak >= 3) this.onSlow?.(); } else this.badStreak = 0;
  }

  updateFight(dt) {
    // กล้อง: แกว่งเบาๆ + ซูมตอนโดนแรง + สั่น + ตามบอส/ผู้เล่นตอน K.O.
    const cam = this.camera;
    let zoom = 1, lx = 0, tx = Math.sin(this.t * .35) * 1.4, ty = 7 + Math.sin(this.t * .5) * .25, tz = 26;
    if (this.punchT > 0) { this.punchT -= dt; zoom = 1 + .06 * Math.sin(Math.max(0, this.punchT) / .28 * Math.PI); }
    tz -= (this.tension || 0) * 2.4; zoom *= 1 + (this.tension || 0) * .03;      // ใกล้หมดเวลาคิด กล้องค่อยๆ เข้าหา
    if (this.cine) {
      const c = this.cine; c.t += dt; const k = Math.min(1, c.t / c.dur), e = Math.sin(k * Math.PI), d = c.dir || 1;
      switch (c.kind) {
        case 'wind': tz -= 5; ty -= .7; zoom *= 1.05; break;
        case 'PUNCH': tz -= 9 * e; tx += d * 2.6 * e; ty -= .9 * e; break;
        case 'KICK': tx += d * 6 * Math.sin(k * Math.PI * 1.6) * (1 - k * .4); tz -= 4 * e; ty += 1.4 * e; break;
        case 'THROW': ty += 3.6 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (k < .7 ? 1 : .3); tz -= 3.5 * e; break;
        case 'GUARD': tz += 4 * e; break;
        case 'CLASH': tz -= 7 * e; zoom *= 1 + .06 * e; break;
      }
      if (c.kind !== 'wind' && k >= 1) this.cine = null;
    }
    if (this.ko) {
      this.ko.t += dt; const k = Math.min(1, this.ko.t / .9), kx = this.loserX ?? 0;
      tx = THREE.MathUtils.lerp(tx, kx * .6, k); ty = THREE.MathUtils.lerp(ty, 4.2, k); tz = THREE.MathUtils.lerp(tz, 15, k); lx = kx * k * .8;
    }
    this.camPos ||= new THREE.Vector3(tx, ty, tz); this.camZoom ??= 1;
    const sm = 1 - Math.exp(-dt * 8); this.camPos.lerp(new THREE.Vector3(tx, ty, tz), sm); this.camZoom += (zoom - this.camZoom) * sm;
    let px = this.camPos.x, py = this.camPos.y, pz = this.camPos.z; zoom = this.camZoom;
    if (this.shakeT > 0) { this.shakeT -= dt; const a = this.shakeI * Math.min(1, this.shakeT * 6); px += rand(-a, a) * .35; py += rand(-a, a) * .35; if (this.shakeT <= 0) this.shakeI = 0; }
    cam.position.set(px, py, pz); cam.lookAt(this.camLook.x + lx, this.camLook.y, 0); cam.fov = 38 / zoom; cam.updateProjectionMatrix(); cam.updateMatrixWorld();

    if (this.player && this.boss) {
      this.syncModel(this.pm, this.player, 133, 1.05, dt); this.syncModel(this.bm, this.boss, 198, -1.05, dt);
      this.loserX = this.ko ? (this.ko.dir > 0 ? this.bm.holder.position.x : this.pm.holder.position.x) : 0;
      this.pLight.position.x = this.pm.holder.position.x - 2; this.bLight.position.x = this.bm.holder.position.x + 2;
      const wpp = this.worldPerPx(), rr = wpp * 96 / 1.3; this.auraRing.position.x = this.pm.holder.position.x; this.auraRing.position.z = 0;
      this.auraRing.scale.setScalar(rr * (1 + Math.sin(this.t * 3) * .05)); this.auraRing.rotation.z += dt * .6; this.auraRing.material.opacity = .55 + Math.sin(this.t * 4) * .2;
    }
    this.updateEnv(dt);
  }

  updateEnv(dt) {
    this.grade.uniforms.time.value = this.t % 100;
    if (this.flashT > 0) { this.flashT = Math.max(0, this.flashT - dt); this.flashLight.intensity = 140 * Math.pow(this.flashT / .45, 2); } else this.flashLight.intensity = 0;
    // โดรนบิน + ฝน + วงรูนของบอส
    this.drones.forEach(d => { d.position.x += d.userData.sp * dt; if (d.position.x > 80) d.position.x = -80; if (d.position.x < -80) d.position.x = 80; });
    const rp = this.rain.geometry.attributes.position; for (let i = 0; i < rp.count; i += 2) { let y = rp.getY(i) - 38 * dt; if (y < 0) { const dy = 32 - y; rp.setY(i, y + dy); rp.setY(i + 1, y + dy - 1.1); } else { rp.setY(i, y); rp.setY(i + 1, y - 1.1); } } rp.needsUpdate = true;
    if (this.bm && this.bossRune.visible) { const wpp = this.worldPerPx(); this.bossRune.position.x = this.bm.holder.position.x; this.bossRune.scale.setScalar(wpp * (this.mode === 'menu' ? 160 : 150)); this.bossRune.rotation.z -= dt * .35; this.bossRune.material.opacity = .65 + Math.sin(this.t * 3) * .15; }
    this.grid.offset.y -= dt * .02;
    this.beams.forEach(b => { b.rotation.z = (b.userData.i ? -1 : 1) * (.45 + Math.sin(this.t * .7 + b.userData.i * 2) * .35); });
    const ep = this.embers.geometry.attributes.position; for (let i = 0; i < ep.count; i++) { let y = ep.getY(i) + dt * (.8 + (i % 5) * .25); if (y > 20) y = 0; ep.setY(i, y); } ep.needsUpdate = true;
    
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t += dt; const k = f.t / f.life;
      if (k >= 1) { this.scene.remove(f.obj); f.obj.material?.dispose?.(); if (f.kind === 'custom') f.obj.traverse(o => { if (o.material && o.material.dispose) o.material.dispose(); }); this.fx.splice(i, 1); continue; }
      if (f.kind === 'custom') { f.upd(k, dt); continue; }
      if (f.kind === 'ring') { const s = 1 + k * 16; f.obj.scale.set(s, s, 1); f.obj.material.opacity = .9 * (1 - k); }
      else { f.v.y -= 28 * dt; f.obj.position.addScaledVector(f.v, dt); if (f.obj.position.y < .15) { f.obj.position.y = .15; f.v.y *= -.3; f.v.x *= .6; f.v.z *= .6; } f.obj.rotation.x += dt * 8; f.obj.rotation.y += dt * 6; f.obj.material.opacity = 1 - k * k; }
    }
  }

  update(dt) { if (this.mode === 'fight') this.updateFight(dt); else this.updateStatic(dt); }

  // ---------- โหมดอื่น: เมนู / เลือกตัว / ผลลัพธ์ ----------
  /** 'fight' | 'menu' | 'select' | 'result' */
  setMode(mode, opts = {}) {
    this.mode = mode; this.ko = null; this.cine = null; this.camPos = null; this.shakeT = 0; this.resultWon = opts.won; this.resultT = 0;
    if (mode !== 'fight') this.clearFx();
    if (this.pm) this.pm.holder.visible = mode !== 'menu';
    if (this.bm) this.bm.holder.visible = mode !== 'select';
    this.platform.visible = mode === 'select'; this.auraRing.visible = mode === 'fight'; this.bossRune.visible = mode !== 'select';
  }
  ensureBoss() { if (!this.bm) { this.bm = buildBoss(); this.scene.add(this.bm.holder); } }
  /** เปลี่ยนนักสู้ของผู้เล่น (ใช้ในหน้าเลือกตัว/ผลลัพธ์) */
  setHero(charId, accId, auraHex) {
    if (this.pm) { this.scene.remove(this.pm.holder); this.pm.dispose(); }
    this.pm = buildFighter(charId, accId); this.scene.add(this.pm.holder);
    this.applyAura(auraHex);
    this.pm.holder.visible = this.mode !== 'menu';
  }
  clearFx() { this.fx.forEach(f => this.scene.remove(f.obj)); this.fx = []; }
  rotateHero(dx) { this.heroYaw += dx * .012; this.heroAuto = false; clearTimeout(this._autoT); this._autoT = setTimeout(() => { this.heroAuto = true; }, 2500); }

  updateStatic(dt) {
    const t = this.t, cam = this.camera; let cx = 0, cy = 7, cz = 26, ly = 3.2;
    if (this.mode === 'menu') { cx = Math.sin(t * .22) * 9; cy = 6.2 + Math.sin(t * .3) * .6; cz = 31; ly = 4.4; }
    cam.position.set(cx, cy, cz); cam.lookAt(0, ly, 0); cam.fov = 38; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const wpp = this.worldPerPx();
    if (this.mode === 'menu' && this.bm) {
      this.bm.holder.position.set(0, 0, 0); this.bm.holder.rotation.set(0, Math.sin(t * .4) * .45, 0); this.bm.holder.scale.setScalar(wpp * 250 / this.bm.h);
      this.bm.update(dt, t, { pose: Math.sin(t * .6) > .88 ? 'PUNCH' : null }); this.bm.flash(0, 0);
      this.bLight.position.set(7, 9, 9); this.pLight.position.set(-8, 8, 8);
    } else if (this.mode === 'select' && this.pm) {
      const p = this.screenToPlane(190, 388); p.y = Math.max(0, p.y);
      this.pm.holder.position.set(p.x, p.y, 0); this.pm.holder.rotation.set(0, this.heroYaw, 0); this.pm.holder.scale.setScalar(wpp * 265 / this.pm.h);
      if (this.heroAuto) this.heroYaw += dt * .45;
      this.platform.position.set(p.x, p.y - .02, 0); this.platform.scale.setScalar(wpp * 110 / 2.4); this.platformRing.rotation.z += dt * .8;
      this.pm.update(dt, t, { pose: null }); this.pm.flash(0, 0); this.pLight.position.set(p.x - 3, 7, 7); this.bLight.position.set(p.x + 6, 6, -2);
    } else if (this.mode === 'result' && this.pm && this.bm) {
      this.resultT += dt; const won = this.resultWon, k = Math.min(1, this.resultT / .9), fall = (1 - Math.pow(1 - k, 3));
      const a = this.screenToPlane(250, 385), b = this.screenToPlane(710, 385); a.y = Math.max(0, a.y); b.y = Math.max(0, b.y);
      this.pm.holder.position.set(a.x, a.y, 0); this.pm.holder.scale.setScalar(wpp * 190 / this.pm.h); this.pm.holder.rotation.set(0, 1.05, won ? 0 : fall * Math.PI / 2.1);
      this.bm.holder.position.set(b.x, b.y, 0); this.bm.holder.scale.setScalar(wpp * 200 / this.bm.h); this.bm.holder.rotation.set(0, -1.05, won ? -fall * Math.PI / 2.2 : 0);
      this.pm.update(dt, t, { pose: won ? 'THROW' : null, hurt: !won }); this.bm.update(dt, t, { pose: won ? null : 'PUNCH', hurt: won }); this.pm.flash(0, 0); this.bm.flash(0, 0);
      this.pLight.position.set(a.x - 2, 7, 8); this.bLight.position.set(b.x + 2, 8, 8);
    }
    this.updateEnv(dt);
  }
}

let singleton;
/** สร้างครั้งเดียว; คืน null ถ้า WebGL ใช้ไม่ได้ (จะ fallback เป็น 2D) */
export function getStage(game) {
  if (singleton !== undefined) return singleton;
  try { singleton = new Stage3D(game); } catch (e) { console.warn('3D ใช้ไม่ได้ → ใช้โหมด 2D', e); singleton = null; }
  return singleton;
}
