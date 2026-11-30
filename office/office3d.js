/* 나영 비서실 — 3D 오피스 (three.js) · Y2K 3D 리디자인
   회의실·지휘실·작업실·라운지를 크롬·홀로그램·캔디 플라스틱 Y2K 감성으로 다시 그린다.
   비서 캐릭터 4명은 노션 상태에 맞춰 작업(책상) · 휴식(라운지) · 확인 대기(콩콩)로 움직인다.
   app.js 가 window.Office3D.update([{id,name,mode,line,more,url}]) 로 상태를 넘긴다.
   지켜야 할 것: window.Office3D.update · SPOT 구조 그대로, 그림자 맵 1024, transmission 물체 8개 이하,
   30fps 제한, 외부 CDN·외부 이미지 금지(모두 캔버스 텍스처/내장 three.js). */
import * as THREE from './vendor/three.module.min.js';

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
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  let dead = false;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (dead) return;
    dead = true;
    /* WebGL을 잃으면 예전 2D 오피스 맵(그림 + 캐릭터)으로 조용히 돌아간다 */
    if (window.Office3D) window.Office3D.ready = false;
    wrap.classList.remove('is-3d');
    host.style.display = 'none';
    overlay.style.display = 'none';
  }, false);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environmentIntensity = 0.95;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  const CAM_R = 41, CAM_Y = 31;
  let camAngle = Math.PI / 4;

  scene.add(new THREE.HemisphereLight(0xffd9f3, 0x8f7bff, 0.32));
  const sun = new THREE.DirectionalLight(0xfff3e2, 1.45);
  sun.position.set(9, 18, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -14; sun.shadow.camera.right = 14; sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
  sun.shadow.radius = 6; sun.shadow.bias = -0.0006;
  scene.add(sun);
  // Y2K 네온 보조광 두 개 (분홍 · 하늘)
  const neonPink = new THREE.PointLight(0xff4fb2, 12, 22, 2); neonPink.position.set(-7, 5.6, 8.5); scene.add(neonPink);
  const neonBlue = new THREE.PointLight(0x59cfff, 11, 22, 2); neonBlue.position.set(7.5, 5.2, -7); scene.add(neonBlue);

  /* ── 캔버스 텍스처 (외부 이미지 없이) ── */
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  function starShape(x, cx, cy, r, color) {
    x.fillStyle = color;
    x.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 ? r * 0.34 : r;
      i ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    x.closePath(); x.fill();
  }
  function skyPaint(x, w, h, clouds) {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4fbdfb');
    g.addColorStop(0.4, '#9d8dff');
    g.addColorStop(0.68, '#ff8fd0');
    g.addColorStop(1, '#ffd3ea');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    // 별·반짝이
    for (let i = 0; i < 26; i++) {
      const cx = Math.random() * w, cy = Math.random() * h * 0.55, r = 2 + Math.random() * 4;
      x.globalAlpha = 0.5 + Math.random() * 0.5;
      starShape(x, cx, cy, r * 1.6, '#ffffff');
    }
    x.globalAlpha = 1;
    // 구름 (부드러운 원 겹치기)
    for (let i = 0; i < clouds; i++) {
      const cx = Math.random() * w, cy = h * (0.28 + Math.random() * 0.55), s = 60 + Math.random() * 90;
      for (let k = 0; k < 7; k++) {
        const rx = cx + (Math.random() - 0.5) * s * 1.7, ry = cy + (Math.random() - 0.5) * s * 0.45, rr = s * (0.35 + Math.random() * 0.3);
        const rg = x.createRadialGradient(rx, ry, rr * 0.15, rx, ry, rr);
        rg.addColorStop(0, 'rgba(255,255,255,0.92)');
        rg.addColorStop(0.65, 'rgba(255,246,255,0.55)');
        rg.addColorStop(1, 'rgba(255,236,250,0)');
        x.fillStyle = rg; x.beginPath(); x.arc(rx, ry, rr, 0, Math.PI * 2); x.fill();
      }
    }
  }
  // 배경: 노을 진 하늘 (디오라마가 떠 보이게 살짝 어둡게)
  const bgTexture = canvasTex(1024, 1024, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#241a4d');
    g.addColorStop(0.35, '#5b3f9c');
    g.addColorStop(0.62, '#b46bc4');
    g.addColorStop(0.82, '#ff9ed0');
    g.addColorStop(1, '#ffd9ee');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const cx = Math.random() * w, cy = Math.random() * h * 0.6, r = 1.6 + Math.random() * 4;
      x.globalAlpha = 0.35 + Math.random() * 0.6;
      starShape(x, cx, cy, r * 1.5, '#ffffff');
    }
    x.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const cx = w * (0.2 + i * 0.3), cy = h * (0.55 + Math.random() * 0.12), s = 90 + Math.random() * 60;
      for (let k = 0; k < 6; k++) {
        const rx = cx + (Math.random() - 0.5) * s * 1.8, ry = cy + (Math.random() - 0.5) * s * 0.4, rr = s * (0.3 + Math.random() * 0.3);
        const rg = x.createRadialGradient(rx, ry, rr * 0.1, rx, ry, rr);
        rg.addColorStop(0, 'rgba(255,220,245,0.55)');
        rg.addColorStop(1, 'rgba(255,190,235,0)');
        x.fillStyle = rg; x.beginPath(); x.arc(rx, ry, rr, 0, Math.PI * 2); x.fill();
      }
    }
  });
  scene.background = bgTexture;
  scene.backgroundIntensity = 1.0;
  // 크롬이 하늘색·분홍을 반사하도록 파노라마 하늘을 환경맵으로
  const skyPanorama = canvasTex(1024, 512, (x, w, h) => {
    skyPaint(x, w, h, 12);
    const g = x.createLinearGradient(0, h * 0.5, 0, h);
    g.addColorStop(0, 'rgba(255,230,245,0)');
    g.addColorStop(1, 'rgba(255,190,230,0.85)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  skyPanorama.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(skyPanorama).texture;

  const wallTexture = canvasTex(1024, 512, (x, w, h) => {
    skyPaint(x, w, h, 7);
    // 벽 아래쪽 살짝 어둡게 (방 안쪽 음영)
    const g = x.createLinearGradient(0, h * 0.55, 0, h);
    g.addColorStop(0, 'rgba(150,110,200,0)');
    g.addColorStop(1, 'rgba(120,80,170,0.22)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  wallTexture.wrapS = wallTexture.wrapT = THREE.RepeatWrapping;
  wallTexture.repeat.set(2, 1);

  const glitterTexture = canvasTex(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const cols = ['#ffffff', '#ffd9f2', '#d9c8ff', '#c9ef5a', '#bde9ff'];
    for (let i = 0; i < 240; i++) {
      const cx = Math.random() * w, cy = Math.random() * h, r = 0.7 + Math.random() * 1.8;
      x.globalAlpha = 0.25 + Math.random() * 0.65;
      x.fillStyle = cols[(Math.random() * cols.length) | 0];
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 0.8;
    for (let i = 0; i < 16; i++) starShape(x, Math.random() * w, Math.random() * h, 3 + Math.random() * 5, '#ffffff');
    x.globalAlpha = 1;
  });
  glitterTexture.wrapS = glitterTexture.wrapT = THREE.RepeatWrapping;
  glitterTexture.repeat.set(4, 4);

  const sparkTexture = canvasTex(64, 64, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,236,255,0.75)');
    g.addColorStop(1, 'rgba(255,215,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });

  const screenTexture = canvasTex(128, 96, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2b1a4d'); g.addColorStop(0.5, '#5b2a7a'); g.addColorStop(1, '#2a4d7a');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#c9ef5a';
    for (let i = 0; i < 5; i++) x.fillRect(10, 14 + i * 14, 30 + Math.random() * 60, 5);
    x.fillStyle = '#ff9ed2'; x.fillRect(10, 6, 22, 5);
    x.globalAlpha = 0.18; x.fillStyle = '#000';
    for (let y = 0; y < h; y += 3) x.fillRect(0, y, w, 1);
    x.globalAlpha = 1;
  });

  const sunsetTexture = canvasTex(256, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#a7e4ff'); g.addColorStop(0.45, '#ffc2ea'); g.addColorStop(0.75, '#ffb0d0'); g.addColorStop(1, '#c9a8ff');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    // 반짝이는 수평선
    x.globalAlpha = 0.5; x.fillStyle = '#ffffff';
    for (let i = 0; i < 12; i++) x.fillRect(0, h * 0.62 + i * 7, w, 2);
    x.globalAlpha = 1;
    starShape(x, w * 0.72, h * 0.28, 16, 'rgba(255,255,255,0.9)');
  });

  /* ── 재질: 크롬 · 홀로그램 · 캔디 플라스틱 · 글리터 · 네온 ── */
  let TRANSMISSIVE = 0;   /* transmission 쓰는 물체 수 (폰 성능: 8개 이하) */
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xf4eeff, metalness: 0.96, roughness: 0.1, envMapIntensity: 2.2, clearcoat: 1 });
  const chromeSoft = new THREE.MeshPhysicalMaterial({ color: 0xa896d6, metalness: 1, roughness: 0.2, envMapIntensity: 2.4 });
  const holo = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0.9, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08,
    iridescence: 1, iridescenceIOR: 2.0, iridescenceThicknessRange: [110, 900], envMapIntensity: 1.8
  });
  const holoSoft = new THREE.MeshPhysicalMaterial({
    color: 0xf2e7ff, metalness: 0.62, roughness: 0.3, clearcoat: 0.9,
    iridescence: 0.85, iridescenceIOR: 1.7, iridescenceThicknessRange: [200, 900], envMapIntensity: 1.3
  });
  const plastic = (color, o = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color, roughness: 0.3, metalness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.22, envMapIntensity: 1.1 }, o));
  const matte = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, o));
  const neon = (color, i = 1.8) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i, roughness: 0.4, metalness: 0 });
  function candy(color) {      /* 캔디 투명 플라스틱 */
    TRANSMISSIVE++;
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.07, metalness: 0, transmission: 0.92, thickness: 0.55, ior: 1.42,
      attenuationColor: new THREE.Color(color), attenuationDistance: 2.6,
      clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5
    });
  }
  /* 풍선(비닐) 재질 — transmission 없이 반투명 광택만 (폰 성능) */
  const vinyl = (color) => new THREE.MeshPhysicalMaterial({
    color, roughness: 0.1, metalness: 0.04, clearcoat: 1, clearcoatRoughness: 0.04,
    sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.3, envMapIntensity: 1.5,
    transparent: true, opacity: 0.93
  });
  const lavaLamps = [], discoBalls = [];

  const C = {
    pink: 0xff9ed2, pinkDeep: 0xff5fb0, pinkSoft: 0xffc6e4,
    lilac: 0xc0a0ff, lilacSoft: 0xe2d4ff,
    sky: 0xa9deff, skyDeep: 0x5fc2ff,
    lime: 0xc9ef5a, mint: 0x9ff0d4, cream: 0xfff7fd,
    ink: 0x2a1a33
  };
  const MAT = {
    white: plastic(0xfffaff, { roughness: 0.22 }),
    dark: matte(C.ink, { roughness: 0.35 }),
    screen: new THREE.MeshStandardMaterial({ map: screenTexture, emissive: 0xffffff, emissiveMap: screenTexture, emissiveIntensity: 1.0, roughness: 0.2, metalness: 0 }),
    glassWin: new THREE.MeshBasicMaterial({ map: sunsetTexture, toneMapped: false }),
    leaf: plastic(0x77e0a8, { roughness: 0.35, clearcoat: 0.6 }),
    pot: plastic(0xff9ed2)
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
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, h - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.9, bevelSegments: 2, curveSegments: 4 });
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
  const floaters = [];      /* 천장에 떠서 도는 Y2K 장식 */
  function hang(obj, x, y, z, spin) { obj.position.set(x, y, z); world.add(obj); floaters.push({ obj, spin: spin || 0.2, y, phase: Math.random() * 6 }); return obj; }

  /* ── 방 바닥 · 벽 ── */
  const world = new THREE.Group(); scene.add(world);

  // 크롬 받침대 + 네온 밑단
  add(world, rbox(21.4, 0.7, 21.4, 0.5, chromeSoft), 0, -0.72, 0);
  add(world, rbox(21.1, 0.1, 21.1, 0.05, neon(0xffb9e6, 1.1)), 0, -0.24, 0);

  // 체커보드 바닥 (핑크/펄 화이트) — InstancedMesh 로 가볍게
  const TILE = 1.96, TILES = 10;
  const tileGeo = new THREE.BoxGeometry(TILE * 0.955, 0.12, TILE * 0.955);
  const pinkTiles = new THREE.InstancedMesh(tileGeo, plastic(0xff7cc4, { roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.05 }), 50);
  const pearlTiles = new THREE.InstancedMesh(tileGeo, plastic(0xfff4fb, { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 }), 50);
  {
    const m4 = new THREE.Matrix4();
    let ip = 0, iw = 0;
    for (let i = 0; i < TILES; i++) for (let j = 0; j < TILES; j++) {
      const x = -9.8 + TILE / 2 + i * TILE, z = -9.8 + TILE / 2 + j * TILE;
      m4.makeTranslation(x, 0.01, z);
      if ((i + j) % 2) pinkTiles.setMatrixAt(ip++, m4); else pearlTiles.setMatrixAt(iw++, m4);
    }
    pinkTiles.receiveShadow = pearlTiles.receiveShadow = true;
    world.add(pinkTiles, pearlTiles);
  }
  // 글리터 광택 한 겹
  {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 19.6), new THREE.MeshBasicMaterial({
      map: glitterTexture, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    g.rotation.x = -Math.PI / 2; g.position.y = 0.075; world.add(g);
  }

  // 벽 2면: 하늘 + 구름 + 별 그라데이션
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture, emissiveMap: wallTexture, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.9, metalness: 0 });
  const wallL = add(world, mesh(new THREE.BoxGeometry(0.45, 5, 20.5), wallMat), -10.2, 2.5, 0);
  const wallB = add(world, mesh(new THREE.BoxGeometry(20.5, 5, 0.45), wallMat), 0, 2.5, -10.2);
  wallL.castShadow = wallB.castShadow = false;
  // 벽 상단 크롬 몰딩 + 라임 네온 띠
  add(world, rbox(20.7, 0.22, 0.62, 0.06, chrome), 0, 4.98, -10.2);
  add(world, rbox(0.62, 0.22, 20.7, 0.06, chrome), -10.2, 4.98, 0);
  const neStripB = add(world, rbox(20.4, 0.1, 0.16, 0.03, neon(C.lime, 1.6)), 0, 4.72, -9.96);
  const neStripL = add(world, rbox(0.16, 0.1, 20.4, 0.03, neon(C.pinkDeep, 1.5)), -9.96, 4.72, 0);
  // 걸레받이 크롬
  add(world, rbox(20.6, 0.22, 0.3, 0.05, chrome), 0, 0.18, -10.0).castShadow = false;
  add(world, rbox(0.3, 0.22, 20.6, 0.05, chrome), -10.0, 0.18, 0).castShadow = false;

  // 창: 노을 그라데이션 패널 + 크롬 창틀
  function windowPane(w, h, wall) {
    const g = new THREE.Group();
    add(g, mesh(new THREE.PlaneGeometry(w, h), MAT.glassWin), 0, 0, 0);
    add(g, rbox(w + 0.3, 0.18, 0.14, 0.06, chrome), 0, h / 2 + 0.09, 0.03);
    add(g, rbox(w + 0.3, 0.18, 0.14, 0.06, chrome), 0, -h / 2 - 0.09, 0.03);
    add(g, rbox(0.18, h + 0.32, 0.14, 0.06, chrome), -w / 2 - 0.08, 0, 0.03);
    add(g, rbox(0.18, h + 0.32, 0.14, 0.06, chrome), w / 2 + 0.08, 0, 0.03);
    add(g, rbox(w + 0.34, 0.12, 0.36, 0.04, chrome), 0, -h / 2 - 0.2, 0.14);
    if (wall === 'L') g.rotation.y = Math.PI / 2;
    return g;
  }
  add(world, windowPane(3.5, 2.1), -6, 2.7, -9.94);
  add(world, windowPane(3.5, 2.1), 4.6, 2.7, -9.94);
  add(world, windowPane(3.3, 2.1, 'L'), -9.94, 2.7, 2.4);
  add(world, windowPane(3.3, 2.1, 'L'), -9.94, 2.7, -4.2);

  // 낮은 칸막이: 홀로그램 패널 + 크롬 기둥 (구역 나눔)
  function divider(w, d, h) {
    const g = new THREE.Group();
    const long = Math.max(w, d);
    const panel = rbox(w, h, d, 0.06, vinyl(0xffd6f0));
    panel.position.y = 0.16; panel.material.opacity = 0.55; g.add(panel);
    add(g, rbox(w + 0.14, 0.09, d + 0.14, 0.04, chrome), 0, h + 0.17, 0);
    add(g, rbox(long, 0.07, 0.1, 0.03, neon(w > d ? C.pinkDeep : C.lime, 1.4)), 0, h + 0.24, 0).castShadow = false;
    add(g, mesh(new THREE.CylinderGeometry(0.09, 0.11, h + 0.3, 10), chrome), -w / 2 + 0.1, (h + 0.3) / 2, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.09, 0.11, h + 0.3, 10), chrome), w / 2 - 0.1, (h + 0.3) / 2, 0);
    return g;
  }
  add(world, divider(0.5, 6.2, 0.95), 0, 0, -6.5);
  add(world, divider(6.2, 0.5, 0.95), -6.5, 0, 0);
  add(world, divider(0.5, 3.4, 0.95), 0, 0, 7.7);
  add(world, divider(3.4, 0.5, 0.95), 7.7, 0, 0);

  /* ── 방별 컬러 러그 (한눈에 방이 구분되게) ── */
  function rugPatch(color, r) {
    const g = new THREE.Group();
    const disc = mesh(new THREE.CircleGeometry(r, 40), matte(color, { roughness: 0.95 }));
    disc.rotation.x = -Math.PI / 2; disc.receiveShadow = true; g.add(disc);
    const ring = mesh(new THREE.TorusGeometry(r, 0.06, 6, 44), chrome);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; g.add(ring);
    return g;
  }
  add(world, rugPatch(0x7fd0ff, 3.5), -5, 0.1, -5);
  add(world, rugPatch(0xb18cff, 3.5), 5, 0.1, -5);
  add(world, rugPatch(0xc9ef5a, 3.5), -5, 0.1, 5);
  add(world, rugPatch(0xff8fc8, 3.8), 5, 0.1, 5);

  /* ── 벽 포스터 (네온 프레임) ── */
  function poster(color, w, h) {
    const g = new THREE.Group();
    add(g, rbox(w + 0.2, h + 0.2, 0.08, 0.06, chrome), 0, 0, 0);
    add(g, rbox(w, h, 0.06, 0.05, neon(color, 0.55)), 0, 0, 0.05);
    return g;
  }
  add(world, poster(C.sky, 1.5, 1.1), -7.6, 2.6, -9.9);
  add(world, poster(C.pinkDeep, 1.3, 1.3), 7.7, 2.5, -9.9);
  add(world, poster(C.lime, 1.2, 1.0), -9.9, 2.4, 6.6);
  add(world, poster(C.lilac, 1.4, 1.0), -9.9, 2.5, -1.2);
  // 벽면 네온 장식 (하트 · 별 · 나비)
  const wallStar = starDeco(0.55, C.lime); wallStar.material = neon(C.lime, 1.5); add(world, wallStar, 2.6, 3.5, -9.84);
  const wallHeart = heartDeco(0.5, C.pink); wallHeart.material = neon(C.pinkDeep, 1.5); add(world, wallHeart, -2.6, 3.4, -9.84);
  const wallStar2 = starDeco(0.5, C.sky); wallStar2.material = neon(C.sky, 1.4); add(world, wallStar2, -9.84, 3.6, 0.9, Math.PI / 2);
  const wallButter = butterflyDeco(0.34, C.lilac); add(world, wallButter, -9.84, 3.3, 9.0, Math.PI / 2);

  /* ── Y2K 소품 빌더 ── */
  // 디스코볼: 크롬 거울 조각 + 도는 빛줄기
  function discoBall(r = 1.0) {
    const g = new THREE.Group();
    discoBalls.push(g);
    const ball = mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshPhysicalMaterial({ color: 0xf6f2ff, metalness: 1, roughness: 0.07, flatShading: true, envMapIntensity: 2.4 }));
    g.add(ball);
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(r * 0.045, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), 24);
    const m = new THREE.Matrix4(); let i = 0;
    while (i < 24) {
      const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
      const len = v.length();
      if (len > 1 || len < 0.65) continue;
      v.normalize().multiplyScalar(r * 1.01);
      m.makeTranslation(v.x, v.y, v.z); dots.setMatrixAt(i++, m);
    }
    ball.add(dots);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(r * 3.2, r * 5.4, 22, 1, true), new THREE.MeshBasicMaterial({
      color: 0xffe6ff, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    }));
    beam.position.y = -r * 2.9; g.add(beam);
    const stem = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), chrome, 0, r + 1.2, 0); g.add(stem);
    g.userData.spin = { ball, beam };
    return g;
  }
  // 라바 램프: 크롬 받침 + 캔디 유리 + 발광 덩어리
  function lavaLamp() {
    const g = new THREE.Group();
    lavaLamps.push(g);
    add(g, mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.16, 24), chrome), 0, 0.08, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.12, 24), chromeSoft), 0, 0.2, 0);
    const body = mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.35, 26), candy(0xffa8d8));
    body.position.y = 0.92; g.add(body);
    add(g, mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.14, 20), chrome), 0, 1.65, 0);
    const blobMat = new THREE.MeshStandardMaterial({ color: 0xffe9f7, emissive: 0xff4fae, emissiveIntensity: 1.7, roughness: 0.45 });
    const blobs = [0, 1, 2].map((i) => {
      const b = mesh(new THREE.SphereGeometry(0.16 + i * 0.02, 14, 10), blobMat, 0, 0.55 + i * 0.34, 0);
      b.scale.set(1, 0.8, 1); g.add(b); return b;
    });
    g.userData.blobs = blobs;
    return g;
  }
  // 둥근 CRT 모니터 (투명 컬러 셸)
  function crtMonitor(shellColor, opts) {
    opts = opts || {};
    const w = opts.w || 1.5, h = opts.h || 1.15, d = opts.d || 1.05;
    const g = new THREE.Group();
    const shell = rbox(w, h, d, 0.3, candy(shellColor));
    shell.position.y = h / 2 + 0.05; g.add(shell);
    add(g, rbox(w * 0.86, h * 0.8, 0.07, 0.16, matte(0x241533, { roughness: 0.4 })), 0, h * 0.56, d / 2 - 0.03);
    const scr = mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.62), MAT.screen, 0, h * 0.56, d / 2 + 0.02); g.add(scr);
    // 크롬 다이얼 · 받침
    add(g, mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), chrome), w * 0.32, h * 0.16, d / 2 + 0.02).rotation.x = Math.PI / 2;
    add(g, mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 18), chrome), 0, 0.06, 0);
    g.userData.screen = scr;
    return g;
  }
  // 풍선(블로우업) 의자 — 캔디 투명 플라스틱
  function blowupChair(color) {
    const g = new THREE.Group();
    const seat = mesh(new THREE.SphereGeometry(0.72, 24, 18), vinyl(color));
    seat.scale.set(1, 0.55, 1); seat.position.y = 0.72; g.add(seat);
    const back = mesh(new THREE.SphereGeometry(0.62, 22, 16), vinyl(color));
    back.scale.set(1.05, 0.9, 0.45); back.position.set(0, 1.15, -0.42); back.rotation.x = -0.18; g.add(back);
    const leg = mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.7, 10), chrome, 0, 0.35, 0); g.add(leg);
    const foot = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 20), chrome, 0, 0.03, 0); g.add(foot);
    return g;
  }
  // CD (홀로그램 반사)
  function cdDisc(s = 0.5) {
    const g = new THREE.Group();
    const d = mesh(new THREE.RingGeometry(0.1 * s, 0.5 * s, 40), holo);
    d.rotation.x = -Math.PI / 2; d.material.side = THREE.DoubleSide; g.add(d);
    add(g, mesh(new THREE.TorusGeometry(0.5 * s, 0.02 * s, 6, 40), chrome), 0, 0, 0).rotation.x = Math.PI / 2;
    return g;
  }
  // 폴더폰 · 삐삐
  function flipPhone(color) {
    const g = new THREE.Group();
    add(g, rbox(0.34, 0.06, 0.62, 0.08, plastic(color)), 0, 0.03, 0);
    const lid = new THREE.Group(); add(g, lid, 0, 0.06, -0.29); lid.rotation.x = -1.5;
    add(lid, rbox(0.34, 0.05, 0.6, 0.08, chromeSoft), 0, 0, 0.3);
    add(lid, rbox(0.24, 0.02, 0.3, 0.04, neon(C.sky, 0.8)), 0, 0.035, 0.3);
    add(g, mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), chrome), 0.13, 0.14, -0.2);
    return g;
  }
  function pager(color) {
    const g = new THREE.Group();
    add(g, rbox(0.5, 0.1, 0.36, 0.06, plastic(color)), 0, 0.05, 0);
    add(g, rbox(0.34, 0.03, 0.18, 0.03, neon(C.lime, 0.9)), 0, 0.1, 0.02);
    add(g, rbox(0.5, 0.04, 0.12, 0.02, chrome), 0, 0.14, -0.12);
    return g;
  }
  function starDeco(s, color) {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? s * 0.42 : s, a = i / 10 * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      i ? sh.lineTo(x, y) : sh.moveTo(x, y);
    }
    const m = mesh(new THREE.ExtrudeGeometry(sh, { depth: s * 0.3, bevelEnabled: true, bevelSize: s * 0.1, bevelThickness: s * 0.1, bevelSegments: 2 }), plastic(color, { clearcoat: 1 }));
    return m;
  }
  function heartDeco(s, color) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -s);
    sh.bezierCurveTo(s * 1.1, -s * 0.2, s * 0.9, s * 0.85, s * 0.3, s * 0.6);
    sh.bezierCurveTo(0, s * 0.45, 0, s * 0.3, 0, s * 0.3);
    sh.bezierCurveTo(0, s * 0.3, 0, s * 0.45, -s * 0.3, s * 0.6);
    sh.bezierCurveTo(-s * 0.9, s * 0.85, -s * 1.1, -s * 0.2, 0, -s);
    const m = mesh(new THREE.ExtrudeGeometry(sh, { depth: s * 0.35, bevelEnabled: true, bevelSize: s * 0.12, bevelThickness: s * 0.12, bevelSegments: 2 }), plastic(color, { clearcoat: 1 }));
    return m;
  }
  function butterflyDeco(s, color) {
    const g = new THREE.Group();
    [-1, 1].forEach((side) => {
      const w = mesh(new THREE.SphereGeometry(s, 14, 10), plastic(color, { clearcoat: 1, sheen: 0.5 }));
      w.scale.set(0.9, 1.1, 0.18); w.position.set(side * s * 0.8, s * 0.35, 0); w.rotation.z = side * 0.4; g.add(w);
      const w2 = mesh(new THREE.SphereGeometry(s * 0.7, 12, 9), plastic(color, { clearcoat: 1 }));
      w2.scale.set(0.85, 0.9, 0.16); w2.position.set(side * s * 0.62, -s * 0.35, 0); w2.rotation.z = -side * 0.3; g.add(w2);
    });
    add(g, mesh(new THREE.CapsuleGeometry(s * 0.1, s * 0.9, 4, 8), chrome), 0, 0, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.012, 0.012, s * 0.8, 4), chrome), 0, s * 0.15, 0);
    return g;
  }
  function laptop(mat) {
    const g = new THREE.Group();
    add(g, rbox(1.1, 0.06, 0.75, 0.05, chrome), 0, 0, 0);
    add(g, rbox(1.0, 0.02, 0.66, 0.04, mat), 0, 0.04, 0);
    const lid = new THREE.Group(); add(g, lid, 0, 0.06, -0.36);
    add(lid, rbox(1.1, 0.05, 0.75, 0.05, mat), 0, 0, 0.375);
    lid.rotation.x = -1.25;
    const scr = mesh(new THREE.PlaneGeometry(0.95, 0.6), MAT.screen); scr.position.set(0, 0.055, 0.38); scr.rotation.x = -Math.PI / 2; scr.rotation.z = Math.PI; lid.add(scr);
    g.userData.screen = scr;
    return g;
  }
  function monitorFlat() {
    const g = new THREE.Group();
    add(g, rbox(1.4, 0.9, 0.08, 0.06, matte(0x241533)), 0, 0.55, 0);
    add(g, mesh(new THREE.PlaneGeometry(1.25, 0.75), MAT.screen), 0, 1.0, 0.05);
    add(g, mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), chrome), 0, 0.25, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), chrome), 0, 0.02, 0);
    return g;
  }
  function chair(mat, big) {
    const g = new THREE.Group();
    add(g, rbox(big ? 1.5 : 1.2, 0.25, big ? 1.4 : 1.1, 0.12, mat), 0, 0.75, 0);
    add(g, rbox(big ? 1.5 : 1.2, big ? 1.7 : 1.2, 0.22, 0.1, mat), 0, 0.95, -0.55 * (big ? 1.2 : 1));
    add(g, rbox((big ? 1.5 : 1.2) + 0.08, 0.06, (big ? 1.4 : 1.1) + 0.08, 0.03, chrome), 0, 0.64, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.75, 8), chrome), 0, 0.37, 0);
    add(g, mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16), chrome), 0, 0.03, 0);
    return g;
  }
  function desk(topMat) {
    const g = new THREE.Group();
    add(g, rbox(2.9, 0.2, 1.5, 0.1, topMat), 0, 1.15, 0);
    add(g, rbox(3.0, 0.07, 1.6, 0.04, chrome), 0, 1.07, 0);
    [[-1.3, -0.6], [1.3, -0.6], [-1.3, 0.6], [1.3, 0.6]].forEach(([x, z]) => add(g, mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), chrome), x, 0.55, z));
    add(g, rbox(1.2, 0.05, 0.8, 0.05, plastic(0xe6f7b0)), -0.7, 1.36, 0.2);
    const lp = laptop(topMat); add(g, lp, 0.1, 1.36, 0.1, Math.PI);
    g.userData.screen = lp.userData.screen;
    add(g, mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.3, 16), MAT.white), 1.05, 1.5, -0.2);
    add(g, chair(topMat), 0, 0, -1.4);
    return g;
  }
  function shelf() {
    const g = new THREE.Group();
    add(g, rbox(2.6, 3, 0.7, 0.08, plastic(0xfff3ff, { roughness: 0.25 })), 0, 0, 0);
    add(g, rbox(2.7, 0.1, 0.8, 0.03, chrome), 0, 2.98, 0);
    const cols = [C.pink, C.sky, C.lilac, C.mint, C.lime];
    for (let r = 0; r < 2; r++) {
      add(g, rbox(2.5, 0.06, 0.66, 0.02, chrome), 0, 1.05 + r * 1.25, 0.02);
      for (let i = 0; i < 6; i++) add(g, rbox(0.24, 0.7 + (i % 3) * 0.09, 0.4, 0.04, plastic(cols[(i + r) % 5])), -1 + i * 0.36, 1.12 + r * 1.25, 0.2);
    }
    return g;
  }
  function plant(s) {
    const g = new THREE.Group();
    add(g, mesh(new THREE.CylinderGeometry(0.45 * s, 0.32 * s, 0.7 * s, 18), chromeSoft), 0, 0.35 * s, 0);
    for (let i = 0; i < 7; i++) {
      const l = mesh(new THREE.SphereGeometry(0.42 * s, 12, 9), MAT.leaf);
      l.scale.set(0.55, 1, 0.3);
      const a = i / 7 * Math.PI * 2;
      l.position.set(Math.cos(a) * 0.28 * s, 1.0 * s + (i % 2) * 0.25 * s, Math.sin(a) * 0.28 * s);
      l.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5); g.add(l);
    }
    return g;
  }
  function sofa() {
    const g = new THREE.Group();
    add(g, mesh(new THREE.SphereGeometry(2.6, 28, 18), plastic(C.pinkSoft)), 0, 0.42, 0).scale.set(1, 0.34, 0.36); // 등쿠션 느낌 유지용 뒤판
    add(g, rbox(5.2, 0.9, 1.9, 0.35, plastic(C.cream, { roughness: 0.5 })), 0, 0.15, 0);
    add(g, rbox(5.2, 1.6, 0.6, 0.3, holoSoft), 0, 0.5, -0.7);
    add(g, rbox(0.6, 1.3, 1.9, 0.28, holoSoft), -2.6, 0.2, 0); add(g, rbox(0.6, 1.3, 1.9, 0.28, holoSoft), 2.6, 0.2, 0);
    add(g, rbox(2.3, 0.35, 1.4, 0.16, plastic(C.pink)), -1.2, 1.0, 0.15); add(g, rbox(2.3, 0.35, 1.4, 0.16, plastic(C.pink)), 1.2, 1.0, 0.15);
    add(g, rbox(5.34, 0.1, 0.1, 0.03, chrome), 0, 0.62, 0.96);
    const pil = mesh(new THREE.SphereGeometry(0.45, 18, 14), plastic(C.lilac)); pil.scale.set(1, 1, 0.45); pil.position.set(1.9, 1.6, -0.25); pil.rotation.z = 0.3; g.add(pil);
    return g;
  }
  function beanbag(mat) {
    const g = new THREE.Group();
    const b = mesh(new THREE.SphereGeometry(1.25, 22, 16), mat); b.scale.set(1, 0.62, 1); b.position.y = 0.7; g.add(b);
    const dent = mesh(new THREE.SphereGeometry(0.85, 20, 16), mat); dent.scale.set(1, 0.5, 0.9); dent.position.set(0, 1.08, 0.25); g.add(dent);
    add(g, mesh(new THREE.TorusGeometry(1.0, 0.06, 8, 30), chrome), 0, 0.12, 0).rotation.x = Math.PI / 2;
    return g;
  }

  /* ── 대회의실 (뒤 왼쪽): 캔디 유리 원탁 + 풍선 의자 + 디스코볼 ── */
  const meet = new THREE.Group(); add(world, meet, -5, 0, -5);
  add(meet, mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.16, 44), candy(0xd6f2ff)), 0, 1.28, 0);
  add(meet, mesh(new THREE.TorusGeometry(1.9, 0.06, 8, 44), chrome), 0, 1.32, 0).rotation.x = Math.PI / 2;
  add(meet, mesh(new THREE.CylinderGeometry(0.22, 0.42, 1.2, 16), chrome), 0, 0.6, 0);
  add(meet, mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.06, 24), chrome), 0, 0.04, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, ch = chair(i % 2 ? plastic(C.sky) : plastic(C.pink));
    add(meet, ch, Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7, -a - Math.PI / 2);
  }
  add(meet, cdDisc(0.55), 0.9, 1.38, 0.6);
  add(meet, flipPhone(C.pinkDeep), 0.2, 1.36, 0.5, 0.6);
  // 홀로그램 화이트보드/포스터
  const board = new THREE.Group(); add(meet, board, -0.3, 0, -4.9);
  add(board, rbox(4.6, 2.3, 0.12, 0.12, holoSoft), 0, 2.5, 0);
  add(board, rbox(4.75, 0.12, 0.2, 0.04, chrome), 0, 4.82, 0);
  add(board, rbox(1.5, 0.42, 0.06, 0.08, neon(C.pinkDeep, 1.1)), -1.1, 3.9, 0.1);
  add(board, rbox(1.9, 0.34, 0.06, 0.08, neon(C.lime, 1.0)), 0.8, 3.2, 0.1);
  add(board, starDeco(0.3, C.sky), 1.6, 3.95, 0.16);
  // 디스코볼
  const discoMeet = discoBall(0.95); add(meet, discoMeet, 0.2, 3.4, 0.2);

  /* ── 지휘실 (뒤 오른쪽): 큰 책상 + CRT 3대 + 풍선 대장 의자 ── */
  const cmd = new THREE.Group(); add(world, cmd, 5, 0, -5);
  add(cmd, rbox(5.2, 0.2, 2.2, 0.14, holo), 0, 1.2, -0.4);
  add(cmd, rbox(5.34, 0.07, 2.34, 0.05, chrome), 0, 1.12, -0.4);
  [-2.2, 2.2].forEach((x) => add(cmd, rbox(0.3, 1.2, 1.8, 0.08, chromeSoft), x, 0, -0.4));
  add(cmd, crtMonitor(C.sky, { w: 1.6, h: 1.2 }), 0, 1.28, -1.15);
  add(cmd, crtMonitor(C.lilac, { w: 1.3, h: 1.0 }), -1.75, 1.28, -1.15);
  add(cmd, monitorFlat(), 1.75, 1.28, -1.15);
  add(cmd, lavaLamp(), 2.26, 1.26, -0.1);
  add(cmd, pager(C.pinkDeep), -2.3, 1.26, 0.3);
  add(cmd, blowupChair(C.pinkSoft), 0, 0, 1.5, Math.PI);
  add(cmd, plant(1.1), 2.9, 0, -3.6);
  add(cmd, rbox(3.2, 1.4, 0.12, 0.1, neon(C.lime, 0.85)), 0, 2.9, -4.85);
  add(cmd, starDeco(0.42, C.pink), -1.2, 2.62, -4.72);
  add(cmd, heartDeco(0.38, C.lilac), 1.1, 2.55, -4.72);

  /* ── 작업실 (앞 왼쪽): 책상 2개 + CRT + 노트북 + 책장 ── */
  const work = new THREE.Group(); add(world, work, -5, 0, 5);
  const deskA = desk(plastic(0xff9ed2, { roughness: 0.22 })); add(work, deskA, -1.9, 0, -0.6);
  const deskB = desk(plastic(0x9ed8ff, { roughness: 0.22 })); add(work, deskB, 2.1, 0, 0.9);
  add(work, crtMonitor(C.lime, { w: 1.2, h: 0.95 }), -0.1, 1.36, 0.55, Math.PI);
  add(work, pager(C.sky), -1.5, 1.42, 0.55);
  add(work, cdDisc(0.4), 0.75, 1.42, 0.62);
  add(work, shelf(), -4.3, 0, 3.2, Math.PI / 2);
  add(work, plant(0.9), 3.9, 0, -3.8);
  add(work, blowupChair(C.lilacSoft), 3.0, 0, 1.6, Math.PI * 0.85);
  // CD 타워 — 크롬 기둥에 CD를 꽂아 둔 Y2K 소품
  const cdTower = new THREE.Group(); add(work, cdTower, -3.8, 0, 2.0);
  add(cdTower, mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.2, 10), chrome), 0, 1.1, 0);
  add(cdTower, mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 20), chrome), 0, 0.05, 0);
  for (let i = 0; i < 6; i++) { const d = cdDisc(0.34); add(cdTower, d, 0, 0.35 + i * 0.28, 0, i * 0.5); }

  /* ── 라운지 (앞 오른쪽): 풍선 소파 + 빈백 2 + 러그 + 라바 램프 ── */
  const lounge = new THREE.Group(); add(world, lounge, 5, 0, 5);
  const rug = mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.05, 48), holoSoft); add(lounge, rug, 0, 0.03, 0.4);
  add(lounge, mesh(new THREE.TorusGeometry(3.2, 0.07, 8, 48), chrome), 0, 0.05, 0.4).rotation.x = Math.PI / 2;
  add(lounge, sofa(), 0, 0, -2.6);
  add(lounge, beanbag(plastic(C.lilac, { roughness: 0.28 })), -2.2, 0, 1.8);
  add(lounge, beanbag(plastic(C.mint, { roughness: 0.28 })), 2.4, 0, 1.6);
  // 유리 티 테이블 + CD + 삐삐
  add(lounge, mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 30), holo), 0, 0.8, 0.6);
  add(lounge, mesh(new THREE.TorusGeometry(0.8, 0.05, 8, 30), chrome), 0, 0.84, 0.6).rotation.x = Math.PI / 2;
  add(lounge, mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.78, 12), chrome), 0, 0.39, 0.6);
  add(lounge, cdDisc(0.42), 0.24, 0.86, 0.62);
  add(lounge, flipPhone(C.skyDeep), -0.24, 0.85, 0.58, -0.5);
  add(lounge, plant(1.3), 3.9, 0, -3.6);
  add(lounge, lavaLamp(), -3.7, 0, -3.4);
  // 네온 플로어 램프
  const lamp = new THREE.Group(); add(lounge, lamp, 3.3, 0, -3.2);
  add(lamp, mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 8), chrome), 0, 1.4, 0);
  add(lamp, mesh(new THREE.SphereGeometry(0.44, 20, 14), neon(0xffe4a0, 1.1)), 0, 2.9, 0);
  add(lamp, mesh(new THREE.TorusGeometry(0.6, 0.05, 8, 28), chrome), 0, 2.9, 0).rotation.x = Math.PI / 2;
  add(lamp, mesh(new THREE.TorusGeometry(0.48, 0.04, 8, 24), chrome), 0, 2.9, 0).rotation.y = Math.PI / 2;
  // 하트 풍선 의자
  add(lounge, heartDeco(0.9, C.pink), 4.0, 0.9, 0.6, -0.4);
  // Y2K 붐박스 (CD 플레이어) — 크롬 케이스 + 형광 스피커
  const boombox = new THREE.Group(); add(lounge, boombox, 4.31, 0, 3.5, -0.5);
  add(boombox, rbox(2.2, 1.0, 0.7, 0.12, holoSoft), 0, 0.16, 0);
  [-0.66, 0.66].forEach((x) => {
    add(boombox, mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 22), chrome), x, 0.66, 0.36).rotation.x = Math.PI / 2;
    add(boombox, mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 20), neon(C.pinkDeep, 0.8)), x, 0.66, 0.4).rotation.x = Math.PI / 2;
  });
  add(boombox, rbox(0.6, 0.24, 0.06, 0.04, neon(C.lime, 0.9)), 0, 0.78, 0.37);
  add(boombox, mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 18), chrome), 0, 1.3, -0.1);
  add(boombox, cdDisc(0.3), 0.9, 1.2, 0.1, 0.4);

  /* ── 천장에 뜬 Y2K 장식: 나비 · 별 · CD 모빌 ── */
  hang(butterflyDeco(0.42, C.sky), -7.2, 6.4, 1.5, 0.35);
  hang(butterflyDeco(0.36, C.pink), -3.2, 6.8, -2.2, -0.3);
  hang(starDeco(0.5, C.lime), 6.6, 6.6, 3.2, 0.5);
  hang(starDeco(0.4, C.lilac), 1.6, 6.9, 3.4, -0.42);
  hang(heartDeco(0.45, C.pinkSoft), 8.0, 6.2, -1.0, 0.4);
  hang(cdDisc(0.55), -8.2, 6.0, -3.4, 0.7);

  /* ── 반짝이 파티클 ── */
  const SPARK_N = 110;
  const sparkPos = new Float32Array(SPARK_N * 3);
  const sparkSpeed = new Float32Array(SPARK_N);
  for (let i = 0; i < SPARK_N; i++) {
    sparkPos[i * 3] = (Math.random() - 0.5) * 19;
    sparkPos[i * 3 + 1] = 0.4 + Math.random() * 6.2;
    sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 19;
    sparkSpeed[i] = 0.12 + Math.random() * 0.3;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkPoints = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    size: 0.3, map: sparkTexture, transparent: true, opacity: 1, depthWrite: false,
    blending: THREE.AdditiveBlending, color: 0xffe6ff, sizeAttenuation: true
  }));
  world.add(sparkPoints);

  /* ── 비서 캐릭터 ── */
  const DEF = {
    gyuri: { c: 0xff951f, hat: 'leaf' }, gami: { c: 0xff5f2e, hat: 'calyx' },
    claude: { c: 0x9673ff, hat: 'star' }, gpt: { c: 0x33c894, hat: 'phones' }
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
    const skin = new THREE.MeshPhysicalMaterial({
      color: d.c, emissive: d.c, emissiveIntensity: 0.1, roughness: 0.26, metalness: 0.06, clearcoat: 1, clearcoatRoughness: 0.1,
      sheen: 0.45, sheenColor: 0xffffff, sheenRoughness: 0.4,
      iridescence: 0.3, iridescenceIOR: 1.35, iridescenceThicknessRange: [120, 540], envMapIntensity: 0.9
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a1a33, roughness: 0.25 });
    const body = mesh(new THREE.SphereGeometry(0.85, 32, 22), skin, 0, 0.8, 0); body.scale.set(1, 0.92, 0.95); bodyG.add(body);
    // 눈
    const eyes = new THREE.Group(); bodyG.add(eyes);
    [-0.27, 0.27].forEach((x) => {
      const e = mesh(new THREE.SphereGeometry(0.105, 16, 12), dark, x, 0.88, 0.76); e.scale.set(0.85, 1.15, 0.6); eyes.add(e);
      eyes.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), MAT.white, x + 0.03, 0.93, 0.83));
    });
    const shut = new THREE.Group(); shut.visible = false; bodyG.add(shut);
    [-0.27, 0.27].forEach((x) => { const t = mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16, Math.PI), dark, x, 0.86, 0.79); t.rotation.z = Math.PI; shut.add(t); });
    // 볼·입
    [-0.5, 0.5].forEach((x) => { const ch = mesh(new THREE.SphereGeometry(0.12, 12, 8), matte(0xff7fae), x, 0.68, 0.66); ch.scale.set(1, 0.55, 0.3); bodyG.add(ch); });
    const mouth = mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16, Math.PI), dark, 0, 0.7, 0.81); mouth.rotation.z = Math.PI; bodyG.add(mouth);
    // 모자 (크롬·홀로그램 반짝)
    if (d.hat === 'leaf') {
      add(bodyG, mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8), chrome), 0, 1.68, 0);
      const lf = mesh(new THREE.SphereGeometry(0.28, 16, 10), plastic(0x6fe0a0, { clearcoat: 1 }), 0.2, 1.76, 0); lf.scale.set(1, 0.35, 0.55); lf.rotation.z = 0.5; bodyG.add(lf);
    } else if (d.hat === 'calyx') {
      for (let i = 0; i < 4; i++) { const p = mesh(new THREE.SphereGeometry(0.22, 12, 8), plastic(0x5fd08a, { clearcoat: 1 })); p.scale.set(1, 0.22, 0.45); const a = i * Math.PI / 2; p.position.set(Math.cos(a) * 0.18, 1.6, Math.sin(a) * 0.18); p.rotation.y = -a; bodyG.add(p); }
      add(bodyG, mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.18, 8), chrome), 0, 1.7, 0);
    } else if (d.hat === 'star') {
      const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.12 : 0.28, a = i / 10 * Math.PI * 2 + Math.PI / 2; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
      const st = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: 0xffe14d, emissive: 0xffc800, emissiveIntensity: 0.5, metalness: 0.3, roughness: 0.3 }), 0, 1.98, -0.04);
      bodyG.add(st); add(bodyG, mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), chrome), 0, 1.72, 0); root.userData.star = st;
    } else {
      const band = mesh(new THREE.TorusGeometry(0.86, 0.06, 10, 40, Math.PI), chrome, 0, 0.95, 0); band.rotation.y = Math.PI / 2; bodyG.add(band);
      [-0.86, 0.86].forEach((x) => { const cup = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 20), plastic(0xff8cc4, { clearcoat: 1 }), x, 0.92, 0); cup.rotation.z = Math.PI / 2; bodyG.add(cup); });
    }
    // 앞발·뒷발
    const pawMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.c).multiplyScalar(0.85), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.1 });
    const pawL = mesh(new THREE.SphereGeometry(0.17, 14, 10), pawMat, -0.55, 0.45, 0.55), pawR = mesh(new THREE.SphereGeometry(0.17, 14, 10), pawMat, 0.55, 0.45, 0.55);
    bodyG.add(pawL, pawR);
    const footL = mesh(new THREE.SphereGeometry(0.2, 14, 10), pawMat, -0.32, 0.08, 0.2), footR = mesh(new THREE.SphereGeometry(0.2, 14, 10), pawMat, 0.32, 0.08, 0.2);
    footL.scale.set(1, 0.6, 1.3); footR.scale.set(1, 0.6, 1.3); root.add(footL, footR);
    // 홀로그램 발밑 링
    const ring = mesh(new THREE.TorusGeometry(0.8, 0.045, 6, 28), holo, 0, 0.06, 0); ring.rotation.x = Math.PI / 2; root.add(ring); root.userData.ring = ring;
    // 살짝 홀로 림라이트 — 몸 뒤쪽 면만 은은하게 빛나는 얇은 껍질
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.9, 22, 16), new THREE.MeshBasicMaterial({
      color: new THREE.Color(d.c).lerp(new THREE.Color(0xffffff), 0.45),
      transparent: true, opacity: 0.17, side: THREE.BackSide,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    rim.scale.set(1, 0.94, 0.97); rim.position.set(0, 0.8, 0); rim.castShadow = false; bodyG.add(rim);
    root.userData.rim = rim;
    // 소품: 클립보드 / 머그 / ! / Z
    const clip = new THREE.Group(); add(bodyG, clip, 0, 0.55, 0.95);
    add(clip, rbox(0.75, 0.05, 0.95, 0.05, plastic(0xffe9a8)), 0, 0, 0).rotation.x = -1.2;
    const paper = mesh(new THREE.PlaneGeometry(0.6, 0.75), MAT.white, 0, 0.06, 0.04); paper.rotation.x = -1.2 + Math.PI / 2 - Math.PI / 2; clip.add(paper);
    clip.rotation.x = 1.2 - 0.25; clip.visible = false;
    const mug = new THREE.Group(); add(bodyG, mug, 0.6, 0.55, 0.62);
    add(mug, mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.3, 16), MAT.white), 0, 0, 0);
    add(mug, mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 16), MAT.white), 0.17, 0, 0);
    mug.visible = false;
    const bang = textSprite('!', '#ff4f9e', 96); bang.scale.set(0.75, 0.75, 1); bang.position.set(0.55, 2.35, 0); bang.visible = false; root.add(bang);
    const zs = [0, 1, 2].map((i) => { const z = textSprite(i ? 'z' : 'Z', '#8f6cf0', 70 - i * 12); z.scale.set(0.5, 0.5, 1); z.visible = false; root.add(z); return z; });
    root.traverse((o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = true; } });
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
    el.innerHTML = '<span class="o3-bub"></span>';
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
  /* 말풍선이 서로 겹치지 않게 캐릭터마다 조금씩 높이를 어긋나게 */
  const TAG_LIFT = { gyuri: 0, gami: 0.16, claude: 0.32, gpt: 0.48 };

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
  /* 화면에서 말풍선끼리 겹치면 위로 밀어 올림 (4개뿐이라 가볍다) */
  function layoutTags(items) {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    const pts = items.map(([el, x, y, z, pad]) => {
      v.set(x, y, z).project(camera);
      let px = (v.x * 0.5 + 0.5) * w;
      const py = (-v.y * 0.5 + 0.5) * h;
      px = Math.max(pad, Math.min(w - pad, px));
      return { el, px, py, depth: v.z, pad };
    }).sort((a, b) => a.py - b.py);
    const used = [];
    pts.forEach((p) => {
      let py = p.py, px = p.px;
      for (let guard = 0; guard < 3; guard++) {
        const hit = used.find((u) => Math.abs(u.px - px) < 52 && Math.abs(u.py - py) < 40);
        if (!hit) break;
        // 겹치면 살짝 위로 + 바깥쪽으로 밀기 (말풍선 꼬리가 머리 근처에 남게)
        py = hit.py - 34;
        px = p.px + (p.px < w / 2 ? -18 : 18);
        px = Math.max(p.pad, Math.min(w - p.pad, px));
      }
      if (py < 14) py = 14;
      used.push({ px, py });
      p.el.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
      p.el.style.zIndex = String(1000 - Math.round(p.depth * 500));
    });
  }

  /* ── 루프 ── */
  const clock = new THREE.Clock();
  function visible() { const p = wrap.closest('[hidden]'); return !p && !document.hidden; }
  let last = 0;
  function tick(ms) {
    requestAnimationFrame(tick);
    if (dead || !visible()) return;
    if (ms - last < 32) return; /* 약 30fps — 폰 배터리 아끼기 */
    last = ms;
    const t = clock.getElapsedTime(), now = performance.now();
    const sway = drag ? 0 : Math.sin(t * 0.15) * 0.05;
    const a = camAngle + sway;
    camera.position.set(Math.cos(a) * CAM_R, CAM_Y, Math.sin(a) * CAM_R);
    camera.lookAt(0, 0.2, 0);

    // 네온 숨쉬기 · 디스코볼 회전 · 라바 램프
    neonPink.intensity = 11 + Math.sin(t * 1.3) * 3;
    neonBlue.intensity = 9 + Math.sin(t * 1.1 + 1.7) * 2.5;
    neStripB.material.emissiveIntensity = 1.4 + Math.sin(t * 2.1) * 0.35;
    neStripL.material.emissiveIntensity = 1.3 + Math.sin(t * 1.8 + 2) * 0.3;
    discoBalls.forEach((d) => { const s = d.userData.spin; if (!s) return; s.ball.rotation.y = t * 0.55; s.ball.rotation.x = Math.sin(t * 0.2) * 0.12; s.beam.rotation.y = -t * 0.35; s.beam.material.opacity = 0.06 + Math.sin(t * 1.6) * 0.015; });
    lavaLamps.forEach((g) => { const blobs = g.userData.blobs; if (!blobs) return; blobs.forEach((b, i) => { b.position.y = 0.5 + i * 0.34 + Math.sin(t * 1.1 + i * 1.6) * 0.1; const k = 1 + Math.sin(t * 1.4 + i) * 0.14; b.scale.set(k, 0.8 * k, k); }); });
    // 떠 있는 장식 (나비·별·CD)
    floaters.forEach((f, i) => { f.obj.rotation.y = t * f.spin + f.phase; f.obj.position.y = f.y + Math.sin(t * 0.9 + i) * 0.18; });
    // 반짝이
    const sp = sparkGeo.attributes.position.array;
    for (let i = 0; i < SPARK_N; i++) {
      sp[i * 3 + 1] += sparkSpeed[i] * 0.012;
      sp[i * 3] += Math.sin(t * 0.7 + i) * 0.0016;
      if (sp[i * 3 + 1] > 6.9) { sp[i * 3 + 1] = 0.3; sp[i * 3] = (Math.random() - 0.5) * 19; sp[i * 3 + 2] = (Math.random() - 0.5) * 19; }
    }
    sparkGeo.attributes.position.needsUpdate = true;

    screens.forEach((s, i) => { if (s) s.material.emissiveIntensity = 0.75 + Math.sin(t * 6 + i) * 0.2; });
    Object.values(crew).forEach((c) => {
      const u = c.userData, ph = t + u.phase;
      if (u.ring) u.ring.rotation.z = ph * 0.6;
      if (u.rim) u.rim.material.opacity = 0.14 + Math.sin(ph * 1.6) * 0.05;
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
    layoutTags(Object.keys(crew).map((id) => { const c = crew[id]; return [tags[id], c.position.x, c.position.y + 3.45 + TAG_LIFT[id], c.position.z, 60]; }));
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
        const bub = el.querySelector('.o3-bub');
        bub.innerHTML = '<span class="o3-name"></span><span class="cb-t"></span>' + (s.more ? '<b>+' + s.more + '</b>' : '');
        bub.querySelector('.cb-t').textContent = s.line || '';
        bub.querySelector('.o3-name').textContent = s.name + (s.mode === 'work' ? ' · 작업 중' : s.mode === 'check' ? ' · 확인 대기' : ' · 휴식');
        if (s.url) el.dataset.url = s.url; else delete el.dataset.url;
      });
    }
  };
  document.dispatchEvent(new CustomEvent('office3d-ready'));
}
