/* 나영 비서실 — 3D 오피스 (three.js)
   회의실·지휘실·작업실·라운지를 입체 모형으로 그리고, 비서 캐릭터 4명이 노션 상태에 맞춰
   작업(책상 타이핑) · 휴식(라운지 빈백/소파) · 확인 대기(클립보드 들고 콩콩)로 움직인다.
   app.js 가 window.Office3D.update([{id,name,mode,line,more,url}]) 로 상태를 넘긴다. */
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const wrap = document.querySelector('.map-wrap');
const canWebGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();

if (wrap && canWebGL) init();

function init() {
  const host = document.createElement('div');
  host.className = 'office3d';
  const overlay = document.createElement('div');
  overlay.className = 'o3-overlay';
  wrap.appendChild(host);
  wrap.appendChild(overlay);
  wrap.classList.add('is-3d');

  /* ── renderer · scene · camera ── */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  const CAM_R = 41, CAM_Y = 31;
  let camAngle = Math.PI / 4;

  scene.add(new THREE.HemisphereLight(0xfff0f8, 0xb9a4ff, 0.35));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.4);
  sun.position.set(9, 18, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -14; sun.shadow.camera.right = 14; sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
  sun.shadow.radius = 6; sun.shadow.bias = -0.0006;
  scene.add(sun);

  /* ── materials ── */
  const M = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.62, metalness: 0 }, o));
  const MAT = {
    floor: M(0xffc7df, { roughness: 0.8 }), floor2: M(0xe8cfff, { roughness: 0.8 }),
    wallA: M(0xffd9ec), wallB: M(0xcfe6ff), trim: M(0xe58fb8),
    wood: M(0xf2b48a, { roughness: 0.5 }), woodDark: M(0xc98563),
    pink: M(0xff7fb6), pinkSoft: M(0xffb8d6), lilac: M(0xb197ff), mint: M(0x7fe0bf), sky: M(0x86c9ff), cream: M(0xfff6e8),
    white: M(0xffffff, { roughness: 0.35 }), dark: M(0x3a2340, { roughness: 0.4 }), metal: M(0xdfe3ee, { metalness: 0.6, roughness: 0.28 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.35 }),
    screen: M(0x9fe8ff, { emissive: 0x7fd8ff, emissiveIntensity: 0.9 }), lime: M(0xc9ef5a, { emissive: 0xa6d63a, emissiveIntensity: 0.5 }),
    leaf: M(0x5fcf74), pot: M(0xff9f7a), rug: M(0xa98cff, { roughness: 0.95 }), window: M(0xbfe6ff, { emissive: 0xbfe6ff, emissiveIntensity: 0.55 })
  };

  /* ── helpers ── */
  function rbox(w, h, d, r, mat) {
    r = Math.min(r, w / 2 - 0.001, d / 2 - 0.001, h / 2 - 0.001);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -d / 2);
    shape.lineTo(w / 2 - r, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    shape.lineTo(w / 2, d / 2 - r); shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    shape.lineTo(-w / 2 + r, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    shape.lineTo(-w / 2, -d / 2 + r); shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    const bev = Math.min(r * 0.6, h * 0.3);
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, h - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.9, bevelSegments: 3, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, bev, 0);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }
  function add(parent, obj, x, y, z, ry) { if (x !== undefined) obj.position.set(x, y, z); if (ry) obj.rotation.y = ry; parent.add(obj); return obj; }
  function textSprite(text, color = '#8f6cf0', size = 64) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.font = '900 ' + size + 'px Arial Black, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 14; x.strokeStyle = '#fff'; x.strokeText(text, 64, 68); x.fillStyle = color; x.fillText(text, 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    return s;
  }

  /* ── room shell ── */
  const world = new THREE.Group(); scene.add(world);
  add(world, rbox(21, 0.6, 21, 0.6, MAT.trim), 0, -0.6, 0);
  // 바닥 4구역 (체크 느낌으로 번갈아)
  [[-5, -5, MAT.floor], [5, -5, MAT.floor2], [-5, 5, MAT.floor2], [5, 5, MAT.floor]].forEach(([x, z, m]) => add(world, rbox(9.8, 0.12, 9.8, 0.3, m), x, -0.05, z));
  // 뒷벽 2면
  const wallL = add(world, rbox(0.5, 6, 20.5, 0.15, MAT.wallA), -10.25, 0, 0);
  const wallB = add(world, rbox(20.5, 6, 0.5, 0.15, MAT.wallB), 0, 0, -10.25);
  [wallL, wallB].forEach((w) => { w.castShadow = false; });
  // 창문 (빛 나는 하늘)
  [[-6, -9.98], [4.5, -9.98]].forEach(([x, z]) => { add(world, rbox(4.2, 2.6, 0.1, 0.25, MAT.window), x, 2.3, z); add(world, rbox(4.5, 0.18, 0.3, 0.06, MAT.white), x, 2.25, z + 0.1); });
  [[-6], [4.5]].forEach(([z]) => { add(world, rbox(0.1, 2.6, 4.2, 0.25, MAT.window), -9.98, 2.3, z); add(world, rbox(0.3, 0.18, 4.5, 0.06, MAT.white), -9.88, 2.25, z); });
  // 낮은 칸막이 (구역 나눔)
  add(world, rbox(0.25, 1.1, 6.5, 0.1, MAT.pinkSoft), 0, 0, -6.6);
  add(world, rbox(6.5, 1.1, 0.25, 0.1, MAT.pinkSoft), -6.6, 0, 0);
  add(world, rbox(0.25, 1.1, 3.6, 0.1, MAT.lilac), 0, 0, 7.8);
  add(world, rbox(3.6, 1.1, 0.25, 0.1, MAT.lilac), 7.8, 0, 0);

  /* ── 대회의실 (뒤 왼쪽): 둥근 테이블 + 의자 + 화이트보드 ── */
  const meet = new THREE.Group(); add(world, meet, -5, 0, -5);
  add(meet, mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.18, 40), MAT.white), 0, 1.25, 0);
  add(meet, mesh(new THREE.CylinderGeometry(0.22, 0.4, 1.2, 16), MAT.metal), 0, 0.6, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, ch = chair(i % 2 ? MAT.sky : MAT.pink);
    add(meet, ch, Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7, -a - Math.PI / 2);
  }
  add(meet, rbox(4.6, 2.4, 0.15, 0.12, MAT.white), -0.2, 2.6, -4.9);
  add(meet, rbox(1.4, 0.5, 0.05, 0.06, MAT.pink), -1.2, 3.8 - 0.2, -4.82);
  add(meet, rbox(1.8, 0.4, 0.05, 0.06, MAT.lilac), 0.8, 3.2 - 0.2, -4.82);
  add(meet, laptop(MAT.lilac), 0.4, 1.34, 0.6, Math.PI * 0.75);

  /* ── 지휘실 (뒤 오른쪽): 큰 책상 + 모니터 3대 + 대장 의자 ── */
  const cmd = new THREE.Group(); add(world, cmd, 5, 0, -5);
  add(cmd, rbox(5.2, 0.22, 2.2, 0.12, MAT.wood), 0, 1.2, -0.4);
  [-2.2, 2.2].forEach((x) => add(cmd, rbox(0.3, 1.2, 1.8, 0.08, MAT.woodDark), x, 0, -0.4));
  [-1.6, 0, 1.6].forEach((x, i) => { const mon = monitor(); add(cmd, mon, x, 1.42, -1.2, i === 0 ? 0.25 : i === 2 ? -0.25 : 0); });
  add(cmd, chair(MAT.lilac, true), 0, 0, 1.4, Math.PI);
  add(cmd, plant(1.1), 2.9, 0, -3.6);
  add(cmd, rbox(3.2, 1.6, 0.12, 0.1, MAT.lime), 0, 3.0, -4.85);

  /* ── 작업실 (앞 왼쪽): 책상 2개 + 노트북 + 책장 ── */
  const work = new THREE.Group(); add(world, work, -5, 0, 5);
  const deskA = desk(MAT.pink); add(work, deskA, -1.9, 0, -0.6);
  const deskB = desk(MAT.sky); add(work, deskB, 2.1, 0, 0.9);
  add(work, shelf(), -4.3, 0, 3.2, Math.PI / 2);
  add(work, plant(0.9), 3.9, 0, -3.8);

  /* ── 라운지 (앞 오른쪽): 소파 + 빈백 2 + 러그 + 조명 + 화분 ── */
  const lounge = new THREE.Group(); add(world, lounge, 5, 0, 5);
  add(lounge, mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.06, 48), MAT.rug), 0, 0.04, 0.4);
  add(lounge, sofa(), 0, 0, -2.6);
  add(lounge, beanbag(MAT.lilac), -2.2, 0, 1.8);
  add(lounge, beanbag(MAT.mint), 2.4, 0, 1.6);
  add(lounge, mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.12, 30), MAT.white), 0, 0.75, 0.6);
  add(lounge, mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.75, 12), MAT.metal), 0, 0.37, 0.6);
  add(lounge, plant(1.3), 3.9, 0, -3.6);
  const lamp = new THREE.Group(); add(lounge, lamp, -3.8, 0, -3.6);
  add(lamp, mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 8), MAT.metal), 0, 1.5, 0);
  add(lamp, mesh(new THREE.ConeGeometry(0.6, 0.7, 24, 1, true), M(0xfff1b8, { emissive: 0xffe08a, emissiveIntensity: 0.8, side: THREE.DoubleSide })), 0, 3.1, 0);
  const lampLight = new THREE.PointLight(0xffd9a0, 6, 8, 2); lampLight.position.set(-3.8, 2.8, -3.6); lounge.add(lampLight);

  /* furniture builders */
  function chair(mat, big) {
    const g = new THREE.Group();
    add(g, rbox(big ? 1.5 : 1.2, 0.25, big ? 1.4 : 1.1, 0.12, mat), 0, 0.75, 0);
    add(g, rbox(big ? 1.5 : 1.2, big ? 1.7 : 1.2, 0.22, 0.1, mat), 0, 0.95, -0.55 * (big ? 1.2 : 1));
    add(g, mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.75, 8), MAT.metal), 0, 0.37, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16), MAT.metal), 0, 0.03, 0);
    return g;
  }
  function laptop(mat) {
    const g = new THREE.Group();
    add(g, rbox(1.1, 0.06, 0.75, 0.05, MAT.metal), 0, 0, 0);
    const lid = new THREE.Group(); add(g, lid, 0, 0.06, -0.36);
    add(lid, rbox(1.1, 0.05, 0.75, 0.05, mat), 0, 0, 0.375).rotation.x = 0;
    lid.rotation.x = -1.25;
    const scr = mesh(new THREE.PlaneGeometry(0.95, 0.6), MAT.screen); scr.position.set(0, 0.06, 0.38); scr.rotation.x = -Math.PI / 2; scr.rotation.z = Math.PI; lid.add(scr);
    g.userData.screen = scr;
    return g;
  }
  function monitor() {
    const g = new THREE.Group();
    add(g, rbox(1.4, 0.9, 0.08, 0.06, MAT.dark), 0, 0.55, 0);
    add(g, mesh(new THREE.PlaneGeometry(1.25, 0.75), MAT.screen), 0, 1.0, 0.05);
    add(g, mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), MAT.metal), 0, 0.25, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), MAT.metal), 0, 0.02, 0);
    return g;
  }
  function desk(topMat) {
    const g = new THREE.Group();
    add(g, rbox(2.9, 0.2, 1.5, 0.1, MAT.wood), 0, 1.15, 0);
    [[-1.3, -0.6], [1.3, -0.6], [-1.3, 0.6], [1.3, 0.6]].forEach(([x, z]) => add(g, mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 8), MAT.woodDark), x, 0.58, z));
    add(g, rbox(1.2, 0.05, 0.8, 0.05, topMat), -0.7, 1.36, 0.2);
    const lp = laptop(topMat); add(g, lp, 0.1, 1.35, 0.1, Math.PI);
    g.userData.screen = lp.userData.screen;
    add(g, mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.3, 16), MAT.white), 1.05, 1.5, -0.2);
    add(g, chair(topMat), 0, 0, -1.4);
    return g;
  }
  function shelf() {
    const g = new THREE.Group();
    add(g, rbox(2.6, 3, 0.7, 0.08, MAT.white), 0, 0, 0);
    const cols = [MAT.pink, MAT.sky, MAT.lilac, MAT.mint, MAT.pot];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) add(g, rbox(0.25, 0.75 + (i % 3) * 0.1, 0.45, 0.04, cols[(i + r) % 5]), -1 + i * 0.36, 0.5 + r * 1.3, 0.22);
    return g;
  }
  function plant(s) {
    const g = new THREE.Group();
    add(g, mesh(new THREE.CylinderGeometry(0.45 * s, 0.32 * s, 0.7 * s, 18), MAT.pot), 0, 0.35 * s, 0);
    for (let i = 0; i < 7; i++) { const l = mesh(new THREE.SphereGeometry(0.42 * s, 14, 10), MAT.leaf); l.scale.set(0.55, 1, 0.3); const a = i / 7 * Math.PI * 2; l.position.set(Math.cos(a) * 0.28 * s, 1.0 * s + (i % 2) * 0.25 * s, Math.sin(a) * 0.28 * s); l.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5); g.add(l); }
    return g;
  }
  function sofa() {
    const g = new THREE.Group();
    add(g, rbox(5.2, 0.9, 1.9, 0.35, MAT.pink), 0, 0.15, 0);
    add(g, rbox(5.2, 1.6, 0.6, 0.3, MAT.pink), 0, 0.5, -0.7);
    add(g, rbox(0.6, 1.3, 1.9, 0.28, MAT.pink), -2.6, 0.2, 0); add(g, rbox(0.6, 1.3, 1.9, 0.28, MAT.pink), 2.6, 0.2, 0);
    add(g, rbox(2.3, 0.35, 1.4, 0.16, MAT.pinkSoft), -1.2, 1.0, 0.15); add(g, rbox(2.3, 0.35, 1.4, 0.16, MAT.pinkSoft), 1.2, 1.0, 0.15);
    const pil = mesh(new THREE.SphereGeometry(0.45, 18, 14), MAT.lilac); pil.scale.set(1, 1, 0.45); pil.position.set(1.9, 1.6, -0.25); pil.rotation.z = 0.3; g.add(pil);
    return g;
  }
  function beanbag(mat) {
    const g = new THREE.Group();
    const b = mesh(new THREE.SphereGeometry(1.25, 28, 20), mat); b.scale.set(1, 0.62, 1); b.position.y = 0.7; g.add(b);
    const dent = mesh(new THREE.SphereGeometry(0.85, 20, 16), mat); dent.scale.set(1, 0.5, 0.9); dent.position.set(0, 1.08, 0.25); g.add(dent);
    return g;
  }

  /* ── 비서 캐릭터 ── */
  const DEF = {
    gyuri: { c: 0xffa53a, hat: 'leaf' }, gami: { c: 0xff7445, hat: 'calyx' },
    claude: { c: 0xa98bff, hat: 'star' }, gpt: { c: 0x52d6a8, hat: 'phones' }
  };
  /* 자리: 작업 = 책상 뒤 의자, 휴식 = 라운지, 확인 대기 = 책상 앞에 서기 (world 좌표, ry = 바라보는 방향) */
  const SPOT = {
    gyuri: { work: [-6.9, 0.8, 2.7, 0], rest: [2.8, 1.0, 6.8, 0.4], check: [-6.6, 0, 6.6, 0.5] },
    gami: { work: [-2.9, 0.8, 4.2, 0], rest: [6.2, 0.95, 2.4, -0.1], check: [-2.2, 0, 8.2, 0.4] },
    claude: { work: [5, 0.8, -3.2, 0.0], rest: [3.8, 0.95, 2.4, 0.1], check: [7.8, 0, -1.4, 0.2] },
    gpt: { work: [-7.0, 0.8, -7.0, Math.PI / 4], rest: [7.4, 1.0, 6.6, -0.4], check: [-2.4, 0, -1.6, 0.6] }
  };
  const crew = {};
  function makeCrew(id) {
    const d = DEF[id];
    const root = new THREE.Group();
    const bodyG = new THREE.Group(); root.add(bodyG);
    const skin = new THREE.MeshPhysicalMaterial({ color: d.c, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a1a33, roughness: 0.25 });
    const body = mesh(new THREE.SphereGeometry(0.85, 40, 30), skin, 0, 0.8, 0); body.scale.set(1, 0.92, 0.95); bodyG.add(body);
    // 눈
    const eyes = new THREE.Group(); bodyG.add(eyes);
    [-0.27, 0.27].forEach((x) => {
      const e = mesh(new THREE.SphereGeometry(0.105, 16, 12), dark, x, 0.88, 0.76); e.scale.set(0.85, 1.15, 0.6); eyes.add(e);
      eyes.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), MAT.white, x + 0.03, 0.93, 0.83));
    });
    const shut = new THREE.Group(); shut.visible = false; bodyG.add(shut);
    [-0.27, 0.27].forEach((x) => { const t = mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16, Math.PI), dark, x, 0.86, 0.79); t.rotation.z = Math.PI; shut.add(t); });
    // 볼·입
    [-0.5, 0.5].forEach((x) => { const ch = mesh(new THREE.SphereGeometry(0.12, 12, 8), M(0xff7fae, { roughness: 0.9 }), x, 0.68, 0.66); ch.scale.set(1, 0.55, 0.3); bodyG.add(ch); });
    const mouth = mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16, Math.PI), dark, 0, 0.7, 0.81); mouth.rotation.z = Math.PI; bodyG.add(mouth);
    // 모자
    if (d.hat === 'leaf') {
      add(bodyG, mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8), MAT.woodDark), 0, 1.68, 0);
      const lf = mesh(new THREE.SphereGeometry(0.28, 16, 10), MAT.leaf, 0.2, 1.76, 0); lf.scale.set(1, 0.35, 0.55); lf.rotation.z = 0.5; bodyG.add(lf);
    } else if (d.hat === 'calyx') {
      for (let i = 0; i < 4; i++) { const p = mesh(new THREE.SphereGeometry(0.22, 12, 8), MAT.leaf); p.scale.set(1, 0.22, 0.45); const a = i * Math.PI / 2; p.position.set(Math.cos(a) * 0.18, 1.6, Math.sin(a) * 0.18); p.rotation.y = -a; bodyG.add(p); }
      add(bodyG, mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.18, 8), MAT.woodDark), 0, 1.7, 0);
    } else if (d.hat === 'star') {
      const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.12 : 0.28, a = i / 10 * Math.PI * 2 + Math.PI / 2; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
      const st = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), M(0xffe14d, { emissive: 0xffc800, emissiveIntensity: 0.25 }), 0, 1.98, -0.04);
      bodyG.add(st); add(bodyG, mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), MAT.dark), 0, 1.72, 0); root.userData.star = st;
    } else {
      const band = mesh(new THREE.TorusGeometry(0.86, 0.06, 10, 40, Math.PI), dark, 0, 0.95, 0); band.rotation.y = Math.PI / 2; bodyG.add(band);
      [-0.86, 0.86].forEach((x) => { const cup = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 20), M(0xff8cc4), x, 0.92, 0); cup.rotation.z = Math.PI / 2; bodyG.add(cup); });
    }
    // 앞발·뒷발
    const pawMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.c).multiplyScalar(0.85), roughness: 0.4, clearcoat: 0.4 });
    const pawL = mesh(new THREE.SphereGeometry(0.17, 14, 10), pawMat, -0.55, 0.45, 0.55), pawR = mesh(new THREE.SphereGeometry(0.17, 14, 10), pawMat, 0.55, 0.45, 0.55);
    bodyG.add(pawL, pawR);
    const footL = mesh(new THREE.SphereGeometry(0.2, 14, 10), pawMat, -0.32, 0.08, 0.2), footR = mesh(new THREE.SphereGeometry(0.2, 14, 10), pawMat, 0.32, 0.08, 0.2);
    footL.scale.set(1, 0.6, 1.3); footR.scale.set(1, 0.6, 1.3); root.add(footL, footR);
    // 소품: 클립보드 / 머그 / ! / Z
    const clip = new THREE.Group(); add(bodyG, clip, 0, 0.55, 0.95);
    add(clip, rbox(0.75, 0.05, 0.95, 0.05, M(0xffe9a8)), 0, 0, 0).rotation.x = -1.2;
    const paper = mesh(new THREE.PlaneGeometry(0.6, 0.75), MAT.white, 0, 0.06, 0.04); paper.rotation.x = -1.2 + Math.PI / 2 - Math.PI / 2; clip.add(paper);
    clip.rotation.x = 1.2 - 0.25; clip.visible = false;
    const mug = new THREE.Group(); add(bodyG, mug, 0.6, 0.55, 0.62);
    add(mug, mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.3, 16), MAT.white), 0, 0, 0);
    add(mug, mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 16), MAT.white), 0.17, 0, 0);
    mug.visible = false;
    const bang = textSprite('!', '#ff4f9e', 96); bang.scale.set(0.75, 0.75, 1); bang.position.set(0.55, 2.35, 0); bang.visible = false; root.add(bang);
    const zs = [0, 1, 2].map((i) => { const z = textSprite(i ? 'z' : 'Z', '#8f6cf0', 70 - i * 12); z.scale.set(0.5, 0.5, 1); z.visible = false; root.add(z); return z; });
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    root.userData = Object.assign(root.userData, { id, bodyG, eyes, shut, pawL, pawR, footL, footR, clip, mug, bang, zs, mode: 'work', target: null, from: null, t0: 0, phase: Math.random() * 6 });
    root.scale.setScalar(1.45);
    world.add(root);
    return root;
  }
  Object.keys(DEF).forEach((id) => {
    crew[id] = makeCrew(id);
    const s = SPOT[id].work; crew[id].position.set(s[0], s[1], s[2]); crew[id].rotation.y = s[3];
  });
  const screens = [deskA.userData.screen, deskB.userData.screen];

  function setMode(c, mode) {
    const u = c.userData;
    if (u.mode === mode && u.target) return;
    u.mode = mode;
    const s = SPOT[u.id][mode] || SPOT[u.id].work;
    u.from = c.position.clone(); u.fromRy = c.rotation.y;
    u.target = new THREE.Vector3(s[0], s[1], s[2]); u.targetRy = s[3]; u.t0 = performance.now();
    u.eyes.visible = mode !== 'rest'; u.shut.visible = mode === 'rest';
    u.clip.visible = mode === 'check'; u.mug.visible = mode === 'rest'; u.bang.visible = mode === 'check';
    u.zs.forEach((z) => { z.visible = mode === 'rest'; });
    const sit = mode !== 'check';
    u.footL.visible = u.footR.visible = !sit || mode === 'rest';
  }

  /* ── HTML 말풍선 · 이름표 · 방 이름 ── */
  const tags = {};
  Object.keys(DEF).forEach((id) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'o3-tag';
    el.innerHTML = '<span class="o3-bub"></span><span class="o3-name"></span>';
    el.addEventListener('click', () => { const u = el.dataset.url; if (u) window.open(u, '_blank', 'noopener'); });
    overlay.appendChild(el); tags[id] = el;
  });
  const ROOMS = [
    { label: '🏛️ 대회의실', pos: [-8.6, 6.2, -9.6], go: 'meeting' }, { label: '🎯 지휘실', pos: [7.5, 6.2, -9.8], go: 'meeting' },
    { label: '🖥️ 작업실', pos: [-9.2, 0.4, 9.6], go: 'work' }, { label: '☕ 라운지', pos: [9.4, 0.4, 9.2], go: 'meeting' }
  ];
  const roomEls = ROOMS.map((r) => {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'o3-room'; el.textContent = r.label; el.setAttribute('data-go', r.go);
    overlay.appendChild(el); return el;
  });

  /* ── 크기·카메라 ── */
  function resize() {
    const w = wrap.clientWidth, h = wrap.clientHeight || w;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(wrap); resize();

  // 살짝 드래그해서 돌려보기
  let drag = null;
  host.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, a: camAngle }; host.setPointerCapture(e.pointerId); });
  host.addEventListener('pointermove', (e) => { if (drag) camAngle = Math.max(Math.PI / 4 - 0.6, Math.min(Math.PI / 4 + 0.6, drag.a - (e.clientX - drag.x) * 0.006)); });
  host.addEventListener('pointerup', () => { drag = null; });

  const v = new THREE.Vector3();
  function place(el, x, y, z, pad) {
    v.set(x, y, z).project(camera);
    const w = wrap.clientWidth, h = wrap.clientHeight;
    let px = (v.x * 0.5 + 0.5) * w; const py = (-v.y * 0.5 + 0.5) * h;
    if (pad) px = Math.max(pad, Math.min(w - pad, px));
    el.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
    el.style.zIndex = String(1000 - Math.round(v.z * 500));
  }

  /* ── 루프 ── */
  const clock = new THREE.Clock();
  function visible() { const p = wrap.closest('[hidden]'); return !p && !document.hidden; }
  let last = 0;
  function tick(ms) {
    requestAnimationFrame(tick);
    if (!visible()) return;
    if (ms - last < 32) return; /* 약 30fps — 폰 배터리 아끼기 */
    last = ms;
    const t = clock.getElapsedTime(), now = performance.now();
    const sway = drag ? 0 : Math.sin(t * 0.15) * 0.05;
    const a = camAngle + sway;
    camera.position.set(Math.cos(a) * CAM_R, CAM_Y, Math.sin(a) * CAM_R);
    camera.lookAt(0, 0.2, 0);
    screens.forEach((s, i) => { if (s) s.material.emissiveIntensity = 0.75 + Math.sin(t * 6 + i) * 0.2; });
    Object.values(crew).forEach((c) => {
      const u = c.userData, ph = t + u.phase;
      if (u.target) {
        const k = Math.min(1, (now - u.t0) / 1600), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        c.position.lerpVectors(u.from, u.target, e);
        c.position.y += Math.sin(k * Math.PI) * 0.6;
        c.rotation.y = u.fromRy + (u.targetRy - u.fromRy) * e;
        if (k < 1) { u.bodyG.rotation.z = Math.sin(now / 90) * 0.12; return; }
        u.target = null;
      }
      u.bodyG.rotation.set(0, 0, 0); u.bodyG.position.y = 0; u.bodyG.scale.set(1, 1, 1);
      if (u.mode === 'work') {
        u.bodyG.position.y = Math.abs(Math.sin(ph * 4)) * 0.04;
        u.pawL.position.y = 0.55 + Math.max(0, Math.sin(ph * 18)) * 0.08; u.pawR.position.y = 0.55 + Math.max(0, Math.sin(ph * 18 + Math.PI)) * 0.08;
        u.pawL.position.z = u.pawR.position.z = 0.72;
        u.bodyG.rotation.x = 0.12;
      } else if (u.mode === 'rest') {
        const b = 1 + Math.sin(ph * 1.6) * 0.03; u.bodyG.scale.set(1 + (b - 1) * 0.5, b, 1);
        u.bodyG.rotation.x = -0.35; u.bodyG.rotation.z = Math.sin(ph * 0.7) * 0.06;
        u.pawL.position.set(-0.55, 0.45, 0.55); u.pawR.position.set(0.55, 0.5, 0.62);
        u.zs.forEach((z, i) => { const q = ((ph * 0.35 + i / 3) % 1); z.position.set(0.5 + q * 0.6, 1.8 + q * 1.4, 0.2); z.material.opacity = Math.sin(q * Math.PI); });
      } else if (u.mode === 'check') {
        const hop = Math.max(0, Math.sin(ph * 5)); u.bodyG.position.y = hop * 0.28; u.footR.position.y = 0.08 + Math.max(0, Math.sin(ph * 10)) * 0.1;
        u.eyes.position.x = Math.sin(ph * 1.3) > 0 ? 0.05 : -0.05;
        u.pawL.position.set(-0.42, 0.62, 0.9); u.pawR.position.set(0.42, 0.62, 0.9);
        u.bang.position.y = 2.35 + Math.sin(ph * 6) * 0.08; u.bang.material.rotation = Math.sin(ph * 5) * 0.2;
      }
      if (c.userData.star) c.userData.star.rotation.y = ph * 1.4;
      // 눈 깜빡
      if (u.eyes.visible) u.eyes.scale.y = (ph % 4.2) > 4.05 ? 0.1 : 1;
    });
    renderer.render(scene, camera);
    // 오버레이 위치
    Object.keys(crew).forEach((id) => { const c = crew[id]; place(tags[id], c.position.x, c.position.y + 3.9, c.position.z, 64); });
    ROOMS.forEach((r, i) => { place(roomEls[i], r.pos[0], r.pos[1], r.pos[2], 46); roomEls[i].style.zIndex = '1'; });
  }
  requestAnimationFrame(tick);

  window.Office3D = {
    ready: true,
    update(list) {
      (list || []).forEach((s) => {
        const c = crew[s.id]; if (!c) return;
        setMode(c, s.mode);
        const el = tags[s.id];
        el.className = 'o3-tag o3-' + s.mode;
        el.querySelector('.o3-bub').innerHTML = '<span class="cb-t"></span>' + (s.more ? '<b>+' + s.more + '</b>' : '');
        el.querySelector('.cb-t').textContent = s.line || '';
        el.querySelector('.o3-name').textContent = s.name + (s.mode === 'work' ? ' · 작업 중' : s.mode === 'check' ? ' · 확인 대기' : ' · 휴식');
        if (s.url) el.dataset.url = s.url; else delete el.dataset.url;
      });
    }
  };
  document.dispatchEvent(new CustomEvent('office3d-ready'));
}
