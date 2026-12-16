import {
  ARENA_HALF_HEIGHT,
  ARENA_RADIUS,
  ARENA_SURFACE_Y,
  ICHIBAN_PILLARS,
  ICE_CORE_RADIUS,
  ICE_TILE_COUNT,
  ICE_TILE_RADIUS,
  PLANE_BODY_HALF_X,
  PLANE_BODY_HALF_Z,
  PLANE_BODY_Y,
  PLANE_WING_HALF_X,
  PLANE_WING_HALF_Z,
  RING_OUT_Y,
  SOCCER_FIELD_HALF_X,
  SOCCER_FIELD_HALF_Z,
  SOCCER_GOAL_HALF_WIDTH,
  SUB_BRIDGE_HALF_X,
  SUB_BRIDGE_HALF_Z,
  SUB_BRIDGE_Y,
  SUB_HALF_X,
  SUB_HALF_Z,
  getIceTileCenter,
  type MapId,
  type MapRuntimeSnapshot,
  type ModeRuntimeSnapshot,
} from '@party/shared';
import * as THREE from 'three';

export interface ArenaTheme {
  fogColor: string;
  hemiSky: string;
  hemiGround: string;
  sunColor: string;
  sunIntensity: number;
}

export interface ArenaVisual {
  mapId: MapId;
  theme: ArenaTheme;
  skyGroup: THREE.Group;
  stageGroup: THREE.Group;
  update: (
    elapsed: number,
    dt: number,
    mapState: MapRuntimeSnapshot | undefined,
    modeState: ModeRuntimeSnapshot | undefined,
  ) => void;
  dispose: () => void;
}

function flatMat(color: number | string, roughness = 0.72, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
}

function createSkyDome(top: string, mid: string, bot: string): { mesh: THREE.Mesh; geo: THREE.BufferGeometry; mat: THREE.Material } {
  const geo = new THREE.SphereGeometry(128, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(top) },
      uMid: { value: new THREE.Color(mid) },
      uBot: { value: new THREE.Color(bot) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(uBot, uMid, smoothstep(-0.18, 0.22, h));
        col = mix(col, uTop, smoothstep(0.22, 0.78, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), geo, mat };
}

function createIchibanTopTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2;

    ctx.fillStyle = '#f8e6c1';
    ctx.fillRect(0, 0, size, size);

    // Subtle wood plank lines
    ctx.strokeStyle = 'rgba(176, 124, 66, 0.16)';
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Radial dojo wedges
    const wedges = 16;
    for (let i = 0; i < wedges; i++) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.84, (i / wedges) * Math.PI * 2, ((i + 1) / wedges) * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 241, 208, 0.55)' : 'rgba(235, 202, 148, 0.45)';
      ctx.fill();
    }

    // Outer crimson danger band with diagonal hazard stripes
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.arc(cx, cy, r * 0.83, 0, Math.PI * 2, true);
    ctx.fillStyle = '#e75a45';
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.83, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff9ee';
    ctx.lineWidth = 14;
    ctx.setLineDash([34, 20]);
    ctx.stroke();
    ctx.restore();

    // Decorative mid golden ring
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(217, 134, 54, 0.52)';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Center dojo medallion + paw emblem
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#fff9ee';
    ctx.stroke();

    // Cute center paw print
    ctx.fillStyle = '#d96b38';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 42, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [ox, oy] of [
      [-46, -24],
      [-16, -42],
      [16, -42],
      [46, -24],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, 15, 20, ox * 0.008, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createIceTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#f4fbff');
    grad.addColorStop(0.65, '#d6f1ff');
    grad.addColorStop(1, '#9cd9f9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Translucent ice facets
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let i = 0; i < 18; i++) {
      const x = ((i * 137) % 440) + 36;
      const y = ((i * 211) % 440) + 36;
      ctx.beginPath();
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x + 42, y + 12);
      ctx.lineTo(x - 24, y + 36);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp glacial crack lines
    ctx.strokeStyle = 'rgba(56, 152, 212, 0.38)';
    ctx.lineWidth = 3;
    const cracks = [
      [80, 90, 175, 160, 260, 145],
      [410, 120, 320, 210, 355, 310],
      [130, 380, 230, 315, 290, 390],
      [256, 256, 180, 240, 110, 290],
    ];
    for (const c of cracks) {
      ctx.beginPath();
      ctx.moveTo(c[0]!, c[1]!);
      ctx.lineTo(c[2]!, c[3]!);
      ctx.lineTo(c[4]!, c[5]!);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSubDeckTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3b4a5e';
    ctx.fillRect(0, 0, w, h);

    // Steel armor plate grid
    ctx.strokeStyle = '#253140';
    ctx.lineWidth = 5;
    for (let x = 0; x <= w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Rivets
    ctx.fillStyle = '#64748b';
    for (let x = 10; x < w; x += 64) {
      for (let y = 10; y < h; y += 64) {
        ctx.fillRect(x, y, 5, 5);
        ctx.fillRect(x + 42, y + 42, 5, 5);
      }
    }

    // Yellow/black hazard edge bands top & bottom
    for (const yBand of [0, h - 26]) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, yBand, w, 26);
      ctx.fillStyle = '#1e293b';
      for (let x = -32; x < w + 32; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, yBand);
        ctx.lineTo(x + 22, yBand);
        ctx.lineTo(x + 6, yBand + 26);
        ctx.lineTo(x - 16, yBand + 26);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Center deck runway line
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 18]);
    ctx.beginPath();
    ctx.moveTo(20, h / 2);
    ctx.lineTo(w - 20, h / 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createAirplaneWingTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dce5ef';
    ctx.fillRect(0, 0, w, h);

    // Metallic panel seams
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    for (let x = 0; x <= w; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 85) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Leading/trailing edge dark metallic strips
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, h - 56, w, 56);

    // Yellow walk-zone warning frames
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(110, 86, 260, h - 172);
    ctx.strokeRect(w - 370, 86, 260, h - 172);

    // Bold aviation star roundels on wings
    for (const cx of [240, w - 240]) {
      ctx.beginPath();
      ctx.arc(cx, h / 2, 54, 0, Math.PI * 2);
      ctx.fillStyle = '#1d4ed8';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, h / 2, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, h / 2, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSoccerFieldTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#36a868' : '#2c8e58';
      ctx.fillRect((i / stripes) * w, 0, w / stripes + 1, h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 8;
    ctx.strokeRect(44, 30, w - 88, h - 60);
    // Halfway line + center circle + kickoff spot
    ctx.beginPath();
    ctx.moveTo(w / 2, 30);
    ctx.lineTo(w / 2, h - 30);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes & goal areas
    ctx.strokeRect(44, h / 2 - 150, 150, 300);
    ctx.strokeRect(44, h / 2 - 80, 62, 160);
    ctx.strokeRect(w - 194, h / 2 - 150, 150, 300);
    ctx.strokeRect(w - 106, h / 2 - 80, 62, 160);
    // Subtle team tint circles
    ctx.fillStyle = 'rgba(59, 130, 246, 0.16)';
    ctx.fillRect(48, 34, w / 2 - 52, h - 68);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
    ctx.fillRect(w / 2 + 4, 34, w / 2 - 52, h - 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGoalNetTexture(hex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = hex;
    ctx.lineWidth = 3;
    for (let i = 0; i <= size; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function addClouds(
  parent: THREE.Group,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  color = '#f2fbff',
  yOffset = 0,
): THREE.InstancedMesh {
  const puffs = [
    { x: -30, y: 1.5 + yOffset, z: -30, sx: 5.0, sy: 2.1, sz: 3.1 },
    { x: -26, y: 2.6 + yOffset, z: -29, sx: 3.2, sy: 2.2, sz: 2.6 },
    { x: 28, y: 2.5 + yOffset, z: -34, sx: 5.4, sy: 2.2, sz: 3.2 },
    { x: 32, y: 3.5 + yOffset, z: -33, sx: 3.2, sy: 2.1, sz: 2.5 },
    { x: 2, y: 4.5 + yOffset, z: -46, sx: 5.6, sy: 2.0, sz: 3.0 },
    { x: -38, y: -0.5 + yOffset, z: -6, sx: 4.6, sy: 1.8, sz: 2.8 },
    { x: 38, y: 0.5 + yOffset, z: -2, sx: 4.8, sy: 1.9, sz: 2.9 },
  ];
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
  const inst = new THREE.InstancedMesh(geo, mat, puffs.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < puffs.length; i++) {
    const c = puffs[i]!;
    dummy.position.set(c.x, c.y, c.z);
    dummy.scale.set(c.sx, c.sy, c.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  geometries.push(geo);
  materials.push(mat);
  return inst;
}

export function createArenaVisual(mapId: MapId = 'ichiban'): ArenaVisual {
  const skyGroup = new THREE.Group();
  const stageGroup = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const scratchDummy = new THREE.Object3D();

  let theme: ArenaTheme = {
    fogColor: '#b5e4ff',
    hemiSky: '#d6f0ff',
    hemiGround: '#f3cfa0',
    sunColor: '#fff6e0',
    sunIntensity: 1.95,
  };

  // Shared KOTH capture zone beacon
  const kothGroup = new THREE.Group();
  kothGroup.visible = false;
  const kothRingGeo = new THREE.RingGeometry(2.55, 2.95, 36);
  kothRingGeo.rotateX(-Math.PI / 2);
  const kothRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const kothRing = new THREE.Mesh(kothRingGeo, kothRingMat);
  kothRing.position.y = 0.06;
  const kothCylGeo = new THREE.CylinderGeometry(2.85, 2.85, 4.0, 32, 1, true);
  const kothCylMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.17,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const kothCyl = new THREE.Mesh(kothCylGeo, kothCylMat);
  kothCyl.position.y = 2.0;
  kothGroup.add(kothRing, kothCyl);
  stageGroup.add(kothGroup);
  geometries.push(kothRingGeo, kothCylGeo);
  materials.push(kothRingMat, kothCylMat);

  // Per-map animation references (no allocations inside update!)
  let waterMesh: THREE.Mesh | null = null;
  let cloudsMesh: THREE.InstancedMesh | null = null;
  let gasMesh: THREE.Mesh | null = null;
  let gasRingMesh: THREE.Mesh | null = null;
  let gasBubbles: THREE.InstancedMesh | null = null;
  const balloons: Array<{ grp: THREE.Group; baseY: number; phase: number }> = [];
  const iceTiles: Array<{ grp: THREE.Group; mat: THREE.MeshStandardMaterial; baseX: number; baseZ: number; fallY: number }> = [];
  let snowInst: THREE.InstancedMesh | null = null;
  let auroraMat: THREE.ShaderMaterial | null = null;
  let waveGroup: THREE.Group | null = null;
  let radarDish: THREE.Group | null = null;
  let subPropeller: THREE.Group | null = null;
  let beaconMat: THREE.MeshBasicMaterial | null = null;
  let rainInst: THREE.InstancedMesh | null = null;
  const turbineFans: THREE.Group[] = [];
  let cloudSeaInst: THREE.InstancedMesh | null = null;
  const windStreaks: THREE.Mesh[] = [];
  let crowdInst: THREE.InstancedMesh | null = null;
  const crowdBase: Array<{ x: number; y: number; z: number; phase: number }> = [];

  if (mapId === 'ichiban') {
    const sky = createSkyDome('#2274d0', '#6bc4ff', '#e4f6ff');
    skyGroup.add(sky.mesh);
    geometries.push(sky.geo);
    materials.push(sky.mat);

    const topTex = createIchibanTopTexture();
    textures.push(topTex);
    const topGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS, ARENA_HALF_HEIGHT * 2, 48, 1);
    const sideMat = flatMat('#c84b3b', 0.6);
    const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.7 });
    const bottomMat = flatMat('#6d4c41', 0.9);
    const platform = new THREE.Mesh(topGeo, [sideMat, topMat, bottomMat]);
    platform.position.y = ARENA_SURFACE_Y - ARENA_HALF_HEIGHT;
    platform.receiveShadow = true;
    stageGroup.add(platform);

    // Beveled stone/gold rim ring around arena edge
    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 0.04, 0.2, 6, 48);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = flatMat('#ffd166', 0.45, 0.15);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -0.14;
    stageGroup.add(rim);

    // 4 Dojo pillars with glowing Japanese paper lanterns & pagoda roofs
    const pilGeo = new THREE.CylinderGeometry(0.52, 0.6, 1.85, 8);
    const pilMat = flatMat('#b93829', 0.55);
    const baseStoneGeo = new THREE.CylinderGeometry(0.7, 0.78, 0.28, 8);
    const stoneMat = flatMat('#64748b', 0.82);
    const roofGeo = new THREE.ConeGeometry(0.95, 0.42, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roofMat = flatMat('#2c3e50', 0.6);
    const lanternGeo = new THREE.SphereGeometry(0.22, 8, 6);
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffe599 });

    for (const p of ICHIBAN_PILLARS) {
      const grp = new THREE.Group();
      grp.position.set(p.x, 0, p.z);
      const base = new THREE.Mesh(baseStoneGeo, stoneMat);
      base.position.y = 0.14;
      const col = new THREE.Mesh(pilGeo, pilMat);
      col.position.y = 0.95;
      col.castShadow = true;
      col.receiveShadow = true;
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = 2.02;
      roof.castShadow = true;
      const lantern = new THREE.Mesh(lanternGeo, lanternMat);
      lantern.position.set(-Math.sign(p.x) * 0.62, 1.68, -Math.sign(p.z) * 0.62);
      grp.add(base, col, roof, lantern);
      stageGroup.add(grp);
    }

    // Floating craggy island cliff underside
    const baseGeo = new THREE.CylinderGeometry(ARENA_RADIUS * 0.95, ARENA_RADIUS * 0.36, 4.4, 14);
    const baseMat = flatMat('#8b6b56', 0.92);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = ARENA_SURFACE_Y - ARENA_HALF_HEIGHT * 2 - 2.15;
    stageGroup.add(baseMesh);

    const rockGeo = new THREE.DodecahedronGeometry(2.2, 0);
    const rockMat = flatMat('#6f5443', 0.92);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const rk = new THREE.Mesh(rockGeo, rockMat);
      rk.position.set(Math.cos(ang) * 6.5, -2.5 - (i % 2) * 0.7, Math.sin(ang) * 6.5);
      rk.scale.set(1.2, 0.9, 1.1);
      rk.rotation.set(i, i * 0.7, 0);
      stageGroup.add(rk);
    }

    // Distant floating scenic islands & hot-air balloons
    const bgIslandGeo = new THREE.ConeGeometry(4.5, 6.5, 7);
    bgIslandGeo.rotateX(Math.PI);
    const bgTopGeo = new THREE.CylinderGeometry(4.6, 4.3, 0.9, 7);
    const grassMat = flatMat('#52b788', 0.8);
    for (const [ix, iy, iz, sc] of [
      [-26, -1.5, -22, 1.1],
      [28, 0.5, -25, 1.3],
      [-2, -2.5, -36, 1.5],
    ] as const) {
      const isl = new THREE.Group();
      isl.position.set(ix, iy, iz);
      isl.scale.setScalar(sc);
      const cone = new THREE.Mesh(bgIslandGeo, baseMat);
      cone.position.y = -3.2;
      const top = new THREE.Mesh(bgTopGeo, grassMat);
      isl.add(cone, top);
      skyGroup.add(isl);
    }

    const balGeo = new THREE.SphereGeometry(1.7, 10, 8);
    const baskGeo = new THREE.BoxGeometry(0.75, 0.65, 0.75);
    const balColors = [0xff6b4a, 0xffca28];
    for (let i = 0; i < 2; i++) {
      const bMat = flatMat(balColors[i]!, 0.55);
      materials.push(bMat);
      const grp = new THREE.Group();
      const bx = i === 0 ? -18 : 21;
      const by = i === 0 ? 7.5 : 9.2;
      const bz = i === 0 ? -19 : -22;
      grp.position.set(bx, by, bz);
      const env = new THREE.Mesh(balGeo, bMat);
      env.scale.set(1, 1.22, 1);
      const bask = new THREE.Mesh(baskGeo, baseMat);
      bask.position.y = -2.4;
      grp.add(env, bask);
      skyGroup.add(grp);
      balloons.push({ grp, baseY: by, phase: i * 2.1 });
    }

    // Toxic gas shrinking curtain + rising bubbles
    const gasGeo = new THREE.CylinderGeometry(1, 1, 5.4, 48, 1, true);
    const gasMat = new THREE.MeshBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    gasMesh = new THREE.Mesh(gasGeo, gasMat);
    gasMesh.position.y = 2.5;
    gasMesh.visible = false;
    stageGroup.add(gasMesh);

    const gRingGeo = new THREE.RingGeometry(0.95, 1.05, 48);
    gRingGeo.rotateX(-Math.PI / 2);
    const gRingMat = new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.9, depthWrite: false });
    gasRingMesh = new THREE.Mesh(gRingGeo, gRingMat);
    gasRingMesh.position.y = 0.06;
    gasRingMesh.visible = false;
    stageGroup.add(gasRingMesh);

    const bubGeo = new THREE.IcosahedronGeometry(0.28, 0);
    const bubMat = new THREE.MeshBasicMaterial({ color: '#86efac', transparent: true, opacity: 0.65 });
    gasBubbles = new THREE.InstancedMesh(bubGeo, bubMat, 24);
    gasBubbles.visible = false;
    stageGroup.add(gasBubbles);

    const waterGeo = new THREE.CircleGeometry(118, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({ color: '#18a4c8', roughness: 0.25, transparent: true, opacity: 0.92 });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = RING_OUT_Y - 0.1;
    skyGroup.add(waterMesh);
    cloudsMesh = addClouds(skyGroup, geometries, materials);

    geometries.push(
      topGeo,
      rimGeo,
      pilGeo,
      baseStoneGeo,
      roofGeo,
      lanternGeo,
      baseGeo,
      rockGeo,
      bgIslandGeo,
      bgTopGeo,
      balGeo,
      baskGeo,
      gasGeo,
      gRingGeo,
      bubGeo,
      waterGeo,
    );
    materials.push(
      sideMat,
      topMat,
      bottomMat,
      rimMat,
      pilMat,
      stoneMat,
      roofMat,
      lanternMat,
      baseMat,
      rockMat,
      grassMat,
      gasMat,
      gRingMat,
      bubMat,
      waterMat,
    );
  } else if (mapId === 'icebreaker') {
    theme = {
      fogColor: '#bfe6ff',
      hemiSky: '#d8f3ff',
      hemiGround: '#38bdf8',
      sunColor: '#f0f9ff',
      sunIntensity: 2.0,
    };
    const sky = createSkyDome('#0b2545', '#1d6fa3', '#bfe6ff');
    skyGroup.add(sky.mesh);
    geometries.push(sky.geo);
    materials.push(sky.mat);

    // Shimmering arctic aurora curtain in background sky
    const aurGeo = new THREE.PlaneGeometry(110, 26, 20, 4);
    auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          pos.z += sin(pos.x * 0.08 + uTime * 0.7) * 5.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float wave = 0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 1.1);
          float alpha = sin(vUv.y * 3.14159) * smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * (0.18 + 0.22 * wave);
          vec3 col = mix(vec3(0.18, 0.95, 0.68), vec3(0.45, 0.55, 1.0), vUv.y);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const aurora = new THREE.Mesh(aurGeo, auroraMat);
    aurora.position.set(0, 24, -58);
    skyGroup.add(aurora);

    const iceTex = createIceTexture();
    textures.push(iceTex);

    // Core hexagonal iceberg floe (snow top + glacial blue body + submerged jagged keel)
    const coreGeo = new THREE.CylinderGeometry(ICE_CORE_RADIUS, ICE_CORE_RADIUS * 0.93, 1.5, 6);
    const coreTopMat = new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.22, metalness: 0.08 });
    const iceSideMat = flatMat('#6ec6f5', 0.24, 0.1);
    const iceKeelMat = flatMat('#2980b9', 0.35, 0.1);
    const coreMesh = new THREE.Mesh(coreGeo, [iceSideMat, coreTopMat, iceKeelMat]);
    coreMesh.position.y = -0.75;
    coreMesh.receiveShadow = true;
    stageGroup.add(coreMesh);

    const coreKeelGeo = new THREE.ConeGeometry(ICE_CORE_RADIUS * 0.88, 3.8, 6);
    coreKeelGeo.rotateX(Math.PI);
    const coreKeel = new THREE.Mesh(coreKeelGeo, iceKeelMat);
    coreKeel.position.y = -3.3;
    stageGroup.add(coreKeel);

    // Outer 6 collapsible floes with jagged under-icebergs
    const tileGeo = new THREE.CylinderGeometry(ICE_TILE_RADIUS, ICE_TILE_RADIUS * 0.9, 1.5, 6);
    const tileKeelGeo = new THREE.ConeGeometry(ICE_TILE_RADIUS * 0.82, 2.8, 6);
    tileKeelGeo.rotateX(Math.PI);
    for (let i = 0; i < ICE_TILE_COUNT; i++) {
      const c = getIceTileCenter(i);
      const tTopMat = new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.2, metalness: 0.1 });
      const grp = new THREE.Group();
      grp.position.set(c.x, 0, c.z);
      const slab = new THREE.Mesh(tileGeo, [iceSideMat, tTopMat, iceKeelMat]);
      slab.position.y = -0.75;
      slab.receiveShadow = true;
      const keel = new THREE.Mesh(tileKeelGeo, iceKeelMat);
      keel.position.y = -2.8;
      grp.add(slab, keel);
      stageGroup.add(grp);
      materials.push(tTopMat);
      iceTiles.push({ grp, mat: tTopMat, baseX: c.x, baseZ: c.z, fallY: 0 });
    }

    // Majestic distant icebergs around the arctic sea
    const bergGeo = new THREE.ConeGeometry(5.5, 13, 5);
    const bergMat = flatMat('#e2f4ff', 0.35);
    for (const [bx, bz, sx, sy] of [
      [-28, -26, 1.4, 1.3],
      [26, -30, 1.7, 1.6],
      [-34, 4, 1.2, 1.1],
      [35, -4, 1.3, 1.2],
      [0, -42, 2.2, 1.8],
      [-14, -36, 1.1, 0.9],
    ] as const) {
      const b = new THREE.Mesh(bergGeo, bergMat);
      b.position.set(bx, RING_OUT_Y + 4.5 * sy, bz);
      b.scale.set(sx, sy, sx * 0.9);
      b.rotation.y = bx * 0.3;
      skyGroup.add(b);
    }

    // Falling snow particles (InstancedMesh)
    const snowGeo = new THREE.OctahedronGeometry(0.1, 0);
    const snowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    snowInst = new THREE.InstancedMesh(snowGeo, snowMat, 64);
    skyGroup.add(snowInst);

    const waterGeo = new THREE.CircleGeometry(120, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({ color: '#035388', roughness: 0.18, metalness: 0.22 });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = RING_OUT_Y + 0.4;
    skyGroup.add(waterMesh);

    geometries.push(aurGeo, coreGeo, coreKeelGeo, tileGeo, tileKeelGeo, bergGeo, snowGeo, waterGeo);
    materials.push(auroraMat, coreTopMat, iceSideMat, iceKeelMat, bergMat, snowMat, waterMat);
  } else if (mapId === 'submarine') {
    theme = {
      fogColor: '#475569',
      hemiSky: '#94a3b8',
      hemiGround: '#1e293b',
      sunColor: '#e2e8f0',
      sunIntensity: 1.75,
    };
    const sky = createSkyDome('#0f172a', '#334155', '#64748b');
    skyGroup.add(sky.mesh);
    geometries.push(sky.geo);
    materials.push(sky.mat);

    const deckTex = createSubDeckTexture();
    textures.push(deckTex);
    const hullMat = flatMat('#263242', 0.52, 0.38);
    const hullLightMat = flatMat('#475569', 0.56, 0.32);
    const deckTopMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.58, metalness: 0.28 });
    const stripeMat = flatMat('#f59e0b', 0.45, 0.12);
    const brassMat = flatMat('#d97706', 0.32, 0.65);
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

    // Main submarine hull + lower cylindrical pressure hull
    const deckGeo = new THREE.BoxGeometry(SUB_HALF_X * 2, 1.6, SUB_HALF_Z * 2);
    const deck = new THREE.Mesh(deckGeo, [hullMat, hullMat, deckTopMat, hullMat, hullMat, hullMat]);
    deck.position.y = -0.8;
    deck.receiveShadow = true;
    stageGroup.add(deck);

    const lowerHullGeo = new THREE.CylinderGeometry(SUB_HALF_Z * 1.04, SUB_HALF_Z * 1.04, SUB_HALF_X * 2.0, 12);
    lowerHullGeo.rotateZ(Math.PI / 2);
    const lowerHull = new THREE.Mesh(lowerHullGeo, hullMat);
    lowerHull.position.y = -2.2;
    stageGroup.add(lowerHull);

    // Tapered bow & stern cones
    const bowGeo = new THREE.SphereGeometry(SUB_HALF_Z, 12, 8);
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(bowGeo, hullMat);
      cap.position.set(side * SUB_HALF_X, -1.1, 0);
      cap.scale.set(0.95, 0.72, 1.0);
      stageGroup.add(cap);
    }

    // Missile silo hatches on fore/aft decks
    const hatchGeo = new THREE.CylinderGeometry(0.95, 1.02, 0.12, 10);
    for (const hx of [-8.2, -5.8, 5.8, 8.2]) {
      for (const hz of [-1.4, 1.4]) {
        const h = new THREE.Mesh(hatchGeo, hullLightMat);
        h.position.set(hx, 0.06, hz);
        stageGroup.add(h);
      }
    }

    // Deck bollards / safety posts along edges (purely visual outside core lane)
    const postGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.55, 6);
    for (let px = -9.5; px <= 9.5; px += 3.8) {
      for (const pz of [-SUB_HALF_Z + 0.15, SUB_HALF_Z - 0.15]) {
        const post = new THREE.Mesh(postGeo, stripeMat);
        post.position.set(px, 0.25, pz);
        stageGroup.add(post);
      }
    }

    // Conning tower (high ground!) with glowing bridge windows, rotating radar, periscope & blinking red beacon
    const bridgeGeo = new THREE.BoxGeometry(SUB_BRIDGE_HALF_X * 2, SUB_BRIDGE_Y, SUB_BRIDGE_HALF_Z * 2);
    const bridge = new THREE.Mesh(bridgeGeo, hullMat);
    bridge.position.y = SUB_BRIDGE_Y * 0.5;
    bridge.receiveShadow = true;
    bridge.castShadow = true;
    stageGroup.add(bridge);

    const trimGeo = new THREE.BoxGeometry(SUB_BRIDGE_HALF_X * 2 + 0.14, 0.2, SUB_BRIDGE_HALF_Z * 2 + 0.14);
    const trim = new THREE.Mesh(trimGeo, stripeMat);
    trim.position.y = SUB_BRIDGE_Y - 0.14;
    stageGroup.add(trim);

    // Bridge glowing viewport strip
    const winGeo = new THREE.BoxGeometry(SUB_BRIDGE_HALF_X * 1.5, 0.34, SUB_BRIDGE_HALF_Z * 2 + 0.08);
    const winMesh = new THREE.Mesh(winGeo, glassMat);
    winMesh.position.y = SUB_BRIDGE_Y - 0.52;
    stageGroup.add(winMesh);

    // Stepped ramps
    const step1Geo = new THREE.BoxGeometry(1.1, 1.04, 2.6);
    const step2Geo = new THREE.BoxGeometry(1.1, 0.48, 2.6);
    for (const side of [-1, 1]) {
      const s1 = new THREE.Mesh(step1Geo, hullLightMat);
      s1.position.set(side * (SUB_BRIDGE_HALF_X + 0.55), 0.52, 0);
      s1.receiveShadow = true;
      stageGroup.add(s1);
      const s2 = new THREE.Mesh(step2Geo, hullLightMat);
      s2.position.set(side * (SUB_BRIDGE_HALF_X + 1.45), 0.24, 0);
      s2.receiveShadow = true;
      stageGroup.add(s2);
    }

    // Periscope & rotating radar mast (placed at back edge of bridge so players don't snag visually)
    const mastGeo = new THREE.CylinderGeometry(0.14, 0.18, 2.2, 8);
    const mast = new THREE.Mesh(mastGeo, hullLightMat);
    mast.position.set(-1.1, SUB_BRIDGE_Y + 1.1, -1.1);
    stageGroup.add(mast);

    radarDish = new THREE.Group();
    radarDish.position.set(1.1, SUB_BRIDGE_Y + 1.4, -1.1);
    const rPole = new THREE.Mesh(mastGeo, hullLightMat);
    rPole.scale.set(0.6, 0.65, 0.6);
    rPole.position.y = -0.6;
    const dishGeo = new THREE.BoxGeometry(1.15, 0.32, 0.14);
    const dish = new THREE.Mesh(dishGeo, stripeMat);
    radarDish.add(rPole, dish);
    stageGroup.add(radarDish);

    const beaconGeo = new THREE.SphereGeometry(0.18, 8, 6);
    beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(-1.1, SUB_BRIDGE_Y + 2.25, -1.1);
    stageGroup.add(beacon);

    // Stern brass spinning propeller
    subPropeller = new THREE.Group();
    subPropeller.position.set(-SUB_HALF_X - 3.6, -1.4, 0);
    const bladeGeo = new THREE.BoxGeometry(0.18, 2.6, 0.55);
    const b1 = new THREE.Mesh(bladeGeo, brassMat);
    const b2 = new THREE.Mesh(bladeGeo, brassMat);
    b2.rotation.x = Math.PI / 2;
    subPropeller.add(b1, b2);
    stageGroup.add(subPropeller);

    // Rising ocean water plane
    const waterGeo = new THREE.PlaneGeometry(200, 200);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#0c5c75',
      roughness: 0.18,
      metalness: 0.22,
      transparent: true,
      opacity: 0.86,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -5.5;
    skyGroup.add(waterMesh);

    // Sweeping wave wall with frothy white foam crest
    waveGroup = new THREE.Group();
    waveGroup.visible = false;
    const waveBodyGeo = new THREE.CylinderGeometry(1.4, 1.8, SUB_HALF_Z * 3.6, 10);
    waveBodyGeo.rotateX(Math.PI / 2);
    const waveMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      roughness: 0.25,
      transparent: true,
      opacity: 0.72,
    });
    const wBody = new THREE.Mesh(waveBodyGeo, waveMat);
    const foamGeo = new THREE.CylinderGeometry(0.55, 0.65, SUB_HALF_Z * 3.6, 8);
    foamGeo.rotateX(Math.PI / 2);
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.88 });
    const wFoam = new THREE.Mesh(foamGeo, foamMat);
    wFoam.position.y = 1.35;
    waveGroup.add(wBody, wFoam);
    stageGroup.add(waveGroup);

    // Storm rain streaks (InstancedMesh)
    const rainGeo = new THREE.BoxGeometry(0.04, 1.35, 0.04);
    const rainMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.42 });
    rainInst = new THREE.InstancedMesh(rainGeo, rainMat, 72);
    skyGroup.add(rainInst);

    geometries.push(
      deckGeo,
      lowerHullGeo,
      bowGeo,
      hatchGeo,
      postGeo,
      bridgeGeo,
      trimGeo,
      winGeo,
      step1Geo,
      step2Geo,
      mastGeo,
      dishGeo,
      beaconGeo,
      bladeGeo,
      waterGeo,
      waveBodyGeo,
      foamGeo,
      rainGeo,
    );
    materials.push(
      hullMat,
      hullLightMat,
      deckTopMat,
      stripeMat,
      brassMat,
      glassMat,
      beaconMat,
      waterMat,
      waveMat,
      foamMat,
      rainMat,
    );
  } else if (mapId === 'airplane') {
    theme = {
      fogColor: '#bae6fd',
      hemiSky: '#e0f2fe',
      hemiGround: '#fde68a',
      sunColor: '#fffbeb',
      sunIntensity: 2.15,
    };
    const sky = createSkyDome('#1a47b8', '#60a5fa', '#e0f2fe');
    skyGroup.add(sky.mesh);
    geometries.push(sky.geo);
    materials.push(sky.mat);

    const wingTex = createAirplaneWingTexture();
    textures.push(wingTex);
    const wingTopMat = new THREE.MeshStandardMaterial({ map: wingTex, roughness: 0.4, metalness: 0.25 });
    const wingSideMat = flatMat('#cbd5e1', 0.45, 0.25);
    const bodyMat = flatMat('#f8fafc', 0.36, 0.2);
    const redMat = flatMat('#ef4444', 0.42);
    const engMat = flatMat('#475569', 0.38, 0.48);
    const cockpitMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.12,
      metalness: 0.65,
      flatShading: true,
    });
    const burnerMat = new THREE.MeshBasicMaterial({ color: 0xff8c00 });

    const wingGeo = new THREE.BoxGeometry(PLANE_WING_HALF_X * 2, 1.5, PLANE_WING_HALF_Z * 2);
    const wing = new THREE.Mesh(wingGeo, [
      wingSideMat,
      wingSideMat,
      wingTopMat,
      wingSideMat,
      wingSideMat,
      wingSideMat,
    ]);
    wing.position.y = -0.75;
    wing.receiveShadow = true;
    stageGroup.add(wing);

    // Wing red hazard tips + angled winglets + port/starboard nav lights
    const tipGeo = new THREE.BoxGeometry(1.1, 1.54, PLANE_WING_HALF_Z * 2 + 0.06);
    const wingletGeo = new THREE.BoxGeometry(0.28, 1.9, PLANE_WING_HALF_Z * 1.4);
    const navGeo = new THREE.SphereGeometry(0.22, 8, 6);
    const redLightMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(tipGeo, redMat);
      tip.position.set(side * (PLANE_WING_HALF_X - 0.55), -0.75, 0);
      stageGroup.add(tip);

      const wl = new THREE.Mesh(wingletGeo, redMat);
      wl.position.set(side * (PLANE_WING_HALF_X + 0.22), 0.55, 0.3);
      wl.rotation.z = -side * 0.24;
      stageGroup.add(wl);

      const nav = new THREE.Mesh(navGeo, side < 0 ? redLightMat : greenLightMat);
      nav.position.set(side * (PLANE_WING_HALF_X + 0.42), 1.42, -1.8);
      stageGroup.add(nav);
    }

    // Central fuselage spine + nose cockpit + giant vertical tail fin
    const bodyGeo = new THREE.BoxGeometry(PLANE_BODY_HALF_X * 2, 1.5, PLANE_BODY_HALF_Z * 2);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = PLANE_BODY_Y - 0.75;
    body.receiveShadow = true;
    stageGroup.add(body);

    // Nose cone & cockpit windshield (front, -Z)
    const noseGeo = new THREE.ConeGeometry(PLANE_BODY_HALF_X * 1.05, 4.2, 8);
    noseGeo.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, bodyMat);
    nose.position.set(0, -0.45, -PLANE_BODY_HALF_Z - 2.0);
    stageGroup.add(nose);

    const cockpitGeo = new THREE.BoxGeometry(2.6, 0.9, 1.8);
    const cockpit = new THREE.Mesh(cockpitGeo, cockpitMat);
    cockpit.position.set(0, 0.25, -PLANE_BODY_HALF_Z - 0.5);
    cockpit.rotation.x = 0.28;
    stageGroup.add(cockpit);

    // Giant vertical tail fin (back, +Z)
    const tailFinGeo = new THREE.BoxGeometry(0.45, 4.8, 3.6);
    const tailFin = new THREE.Mesh(tailFinGeo, redMat);
    tailFin.position.set(0, 2.2, PLANE_BODY_HALF_Z + 1.4);
    tailFin.rotation.x = -0.25;
    stageGroup.add(tailFin);

    // Twin jet turbine engines with spinning fan blades & glowing afterburners
    const engGeo = new THREE.CylinderGeometry(1.05, 0.95, 3.8, 12);
    engGeo.rotateX(Math.PI / 2);
    const fanBladeGeo = new THREE.BoxGeometry(1.75, 0.26, 0.1);
    const burnerGeo = new THREE.CylinderGeometry(0.65, 0.25, 1.2, 8);
    burnerGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const eng = new THREE.Mesh(engGeo, engMat);
      eng.position.set(side * 5.2, -1.55, -1.5);
      stageGroup.add(eng);

      const fan = new THREE.Group();
      fan.position.set(side * 5.2, -1.55, -3.45);
      for (let b = 0; b < 3; b++) {
        const bl = new THREE.Mesh(fanBladeGeo, wingSideMat);
        bl.rotation.z = (b / 3) * Math.PI;
        fan.add(bl);
      }
      stageGroup.add(fan);
      turbineFans.push(fan);

      const burner = new THREE.Mesh(burnerGeo, burnerMat);
      burner.position.set(side * 5.2, -1.55, 0.65);
      stageGroup.add(burner);
    }

    // Wind gust streak bars
    const streakGeo = new THREE.BoxGeometry(0.08, 0.08, 5.2);
    const streakMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    for (let i = 0; i < 14; i++) {
      const st = new THREE.Mesh(streakGeo, streakMat);
      st.position.set((i - 6.5) * 1.45, 0.55 + (i % 3) * 0.72, 0);
      st.visible = false;
      stageGroup.add(st);
      windStreaks.push(st);
    }

    // Fast-scrolling cloud sea beneath the airplane (gives thrilling sense of flight!)
    const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf8fdff, transparent: true, opacity: 0.92 });
    cloudSeaInst = new THREE.InstancedMesh(cloudGeo, cloudMat, 28);
    skyGroup.add(cloudSeaInst);

    geometries.push(
      wingGeo,
      tipGeo,
      wingletGeo,
      navGeo,
      bodyGeo,
      noseGeo,
      cockpitGeo,
      tailFinGeo,
      engGeo,
      fanBladeGeo,
      burnerGeo,
      streakGeo,
      cloudGeo,
    );
    materials.push(
      wingTopMat,
      wingSideMat,
      bodyMat,
      redMat,
      engMat,
      cockpitMat,
      burnerMat,
      redLightMat,
      greenLightMat,
      streakMat,
      cloudMat,
    );
  } else {
    // Party Stadium (Soccer Festival Arena!)
    theme = {
      fogColor: '#bfdbfe',
      hemiSky: '#dbeafe',
      hemiGround: '#86efac',
      sunColor: '#fffbeb',
      sunIntensity: 2.05,
    };
    const sky = createSkyDome('#1d4ed8', '#60a5fa', '#dbeafe');
    skyGroup.add(sky.mesh);
    geometries.push(sky.geo);
    materials.push(sky.mat);

    const grassTex = createSoccerFieldTexture();
    const blueNetTex = createGoalNetTexture('rgba(147, 197, 253, 0.9)');
    const redNetTex = createGoalNetTexture('rgba(252, 165, 165, 0.9)');
    textures.push(grassTex, blueNetTex, redNetTex);

    const floorGeo = new THREE.BoxGeometry(SOCCER_FIELD_HALF_X * 2 + 6.4, 1.6, SOCCER_FIELD_HALF_Z * 2 + 2.4);
    const floorTopMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.82 });
    const floorSideMat = flatMat('#1e293b', 0.72);
    const floor = new THREE.Mesh(floorGeo, [
      floorSideMat,
      floorSideMat,
      floorTopMat,
      floorSideMat,
      floorSideMat,
      floorSideMat,
    ]);
    floor.position.y = -0.8;
    floor.receiveShadow = true;
    stageGroup.add(floor);

    // Translucent arena bounce walls + top white rail
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.22,
      transparent: true,
      opacity: 0.25,
    });
    const railMat = flatMat('#f8fafc', 0.45);
    const sideWallGeo = new THREE.BoxGeometry(SOCCER_FIELD_HALF_X * 2 + 0.6, 1.45, 0.32);
    const railGeo = new THREE.BoxGeometry(SOCCER_FIELD_HALF_X * 2 + 0.8, 0.18, 0.42);
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(sideWallGeo, wallMat);
      sw.position.set(0, 0.72, side * (SOCCER_FIELD_HALF_Z + 0.16));
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(0, 1.48, side * (SOCCER_FIELD_HALF_Z + 0.16));
      stageGroup.add(sw, rail);
    }

    // Tiered spectator bleachers around north & south sides + cheerful jumping crowd (InstancedMesh)
    const standMat = flatMat('#334155', 0.78);
    const seatMat = flatMat('#475569', 0.7);
    const standGeo = new THREE.BoxGeometry(SOCCER_FIELD_HALF_X * 2 + 4, 1.2, 2.2);
    for (const side of [-1, 1]) {
      for (let tier = 0; tier < 3; tier++) {
        const st = new THREE.Mesh(standGeo, tier % 2 === 0 ? standMat : seatMat);
        st.position.set(0, 0.5 + tier * 1.15, side * (SOCCER_FIELD_HALF_Z + 2.4 + tier * 1.9));
        stageGroup.add(st);
        for (let sx = -11; sx <= 11; sx += 1.45) {
          crowdBase.push({
            x: sx + (tier % 2) * 0.4,
            y: 1.45 + tier * 1.15,
            z: side * (SOCCER_FIELD_HALF_Z + 2.3 + tier * 1.9),
            phase: sx * 0.9 + tier * 1.7 + side,
          });
        }
      }
    }

    const crowdGeo = new THREE.CapsuleGeometry(0.24, 0.32, 4, 6);
    const crowdMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, flatShading: true });
    crowdInst = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdBase.length);
    const paletteColors = [0xff6b4a, 0x38bdf8, 0xffd166, 0x4ade80, 0xf472b6, 0xa78bfa];
    const tmpCol = new THREE.Color();
    for (let i = 0; i < crowdBase.length; i++) {
      tmpCol.setHex(paletteColors[i % paletteColors.length]!);
      crowdInst.setColorAt(i, tmpCol);
    }
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    stageGroup.add(crowdInst);

    // 4 Corner Stadium Floodlight Towers
    const towerPoleGeo = new THREE.CylinderGeometry(0.25, 0.38, 12.5, 6);
    const lightHeadGeo = new THREE.BoxGeometry(2.8, 1.4, 0.45);
    const lightGlowMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pole = new THREE.Mesh(towerPoleGeo, standMat);
        pole.position.set(sx * (SOCCER_FIELD_HALF_X + 3.2), 5.6, sz * (SOCCER_FIELD_HALF_Z + 2.8));
        const head = new THREE.Mesh(lightHeadGeo, lightGlowMat);
        head.position.set(sx * (SOCCER_FIELD_HALF_X + 2.8), 11.8, sz * (SOCCER_FIELD_HALF_Z + 2.4));
        head.lookAt(0, 0, 0);
        stageGroup.add(pole, head);
      }
    }

    // North Scoreboard Arch
    const sbGeo = new THREE.BoxGeometry(9.6, 2.8, 0.6);
    const sb = new THREE.Mesh(sbGeo, floorSideMat);
    sb.position.set(0, 6.2, -(SOCCER_FIELD_HALF_Z + 7.2));
    const sbScreenGeo = new THREE.BoxGeometry(8.6, 1.9, 0.65);
    const sbScreenMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const sbScreen = new THREE.Mesh(sbScreenGeo, sbScreenMat);
    sbScreen.position.set(0, 6.2, -(SOCCER_FIELD_HALF_Z + 7.18));
    stageGroup.add(sb, sbScreen);

    // Blue (Left, -X) & Red (Right, +X) 3D Goals with woven net texture
    const postGeo = new THREE.CylinderGeometry(0.16, 0.16, 3.3, 10);
    const barGeo = new THREE.CylinderGeometry(0.16, 0.16, SOCCER_GOAL_HALF_WIDTH * 2, 10);
    barGeo.rotateX(Math.PI / 2);
    const netGeo = new THREE.BoxGeometry(2.45, 3.15, SOCCER_GOAL_HALF_WIDTH * 2);

    for (const team of [0, 1]) {
      const side = team === 0 ? -1 : 1;
      const col = team === 0 ? 0x2563eb : 0xef4444;
      const postMat = flatMat(col, 0.32, 0.2);
      const netMat = new THREE.MeshBasicMaterial({
        map: team === 0 ? blueNetTex : redNetTex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
      materials.push(postMat, netMat);

      const gx = side * SOCCER_FIELD_HALF_X;
      const p1 = new THREE.Mesh(postGeo, postMat);
      p1.position.set(gx, 1.65, -SOCCER_GOAL_HALF_WIDTH);
      const p2 = new THREE.Mesh(postGeo, postMat);
      p2.position.set(gx, 1.65, SOCCER_GOAL_HALF_WIDTH);
      const bar = new THREE.Mesh(barGeo, postMat);
      bar.position.set(gx, 3.25, 0);
      const net = new THREE.Mesh(netGeo, netMat);
      net.position.set(gx + side * 1.22, 1.6, 0);
      stageGroup.add(p1, p2, bar, net);
    }

    cloudsMesh = addClouds(skyGroup, geometries, materials, '#ffffff', 4);
    geometries.push(
      floorGeo,
      sideWallGeo,
      railGeo,
      standGeo,
      crowdGeo,
      towerPoleGeo,
      lightHeadGeo,
      sbGeo,
      sbScreenGeo,
      postGeo,
      barGeo,
      netGeo,
    );
    materials.push(floorTopMat, floorSideMat, wallMat, railMat, standMat, seatMat, crowdMat, lightGlowMat, sbScreenMat);
  }

  return {
    mapId,
    theme,
    skyGroup,
    stageGroup,
    update(elapsed, dt, mapState, modeState) {
      if (cloudsMesh) {
        cloudsMesh.position.x = Math.sin(elapsed * 0.08) * 2.6;
      }

      // KOTH capture zone beacon
      if (modeState?.mode === 'koth') {
        kothGroup.visible = true;
        kothGroup.position.set(modeState.kothX, 0.03, modeState.kothZ);
        const owner = modeState.kothOwner;
        if (owner === -1) {
          kothRingMat.color.setHex(0xffd166);
          kothCylMat.color.setHex(0xffd166);
        } else if (modeState.teamMode === 'teams') {
          const hex = owner === 0 ? 0x3b82f6 : 0xef4444;
          kothRingMat.color.setHex(hex);
          kothCylMat.color.setHex(hex);
        } else {
          kothRingMat.color.setHex(0x22c55e);
          kothCylMat.color.setHex(0x22c55e);
        }
        const pulse = 1 + Math.sin(elapsed * 5.0) * 0.04;
        kothRing.scale.set(pulse, 1, pulse);
      } else {
        kothGroup.visible = false;
      }

      if (mapId === 'ichiban') {
        if (waterMesh) waterMesh.position.y = RING_OUT_Y - 0.1 + Math.sin(elapsed * 1.4) * 0.12;
        for (let i = 0; i < balloons.length; i++) {
          const b = balloons[i]!;
          b.grp.position.y = b.baseY + Math.sin(elapsed * 0.7 + b.phase) * 0.9;
        }
        if (mapState && gasMesh && gasRingMesh && gasBubbles) {
          const showGas = mapState.gasRadius < ARENA_RADIUS + 0.6;
          gasMesh.visible = showGas;
          gasRingMesh.visible = showGas;
          gasBubbles.visible = showGas;
          if (showGas) {
            gasMesh.scale.set(mapState.gasRadius, 1, mapState.gasRadius);
            gasRingMesh.scale.set(mapState.gasRadius, 1, mapState.gasRadius);
            gasMesh.rotation.y = elapsed * 0.35;
            for (let i = 0; i < 24; i++) {
              const ang = (i / 24) * Math.PI * 2 + elapsed * 0.15;
              const r = mapState.gasRadius + 0.35 + (i % 3) * 0.45;
              const y = ((elapsed * 1.4 + i * 0.7) % 3.6) + 0.2;
              const sc = 0.7 + Math.sin(elapsed * 4 + i) * 0.25;
              scratchDummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
              scratchDummy.scale.setScalar(sc);
              scratchDummy.rotation.set(0, 0, 0);
              scratchDummy.updateMatrix();
              gasBubbles.setMatrixAt(i, scratchDummy.matrix);
            }
            gasBubbles.instanceMatrix.needsUpdate = true;
          }
        }
      } else if (mapId === 'icebreaker') {
        if (auroraMat) auroraMat.uniforms.uTime!.value = elapsed;
        if (waterMesh) waterMesh.position.y = RING_OUT_Y + 0.4 + Math.sin(elapsed * 1.8) * 0.14;
        if (snowInst) {
          for (let i = 0; i < 64; i++) {
            const sx = (((i * 29) % 36) - 18) + Math.sin(elapsed + i) * 0.8;
            const sz = (((i * 19) % 32) - 16) + Math.cos(elapsed * 0.8 + i) * 0.8;
            const sy = 14 - ((elapsed * (2.2 + (i % 3) * 0.6) + i * 1.9) % 18);
            scratchDummy.position.set(sx, sy, sz);
            scratchDummy.scale.setScalar(0.8 + (i % 3) * 0.25);
            scratchDummy.rotation.set(elapsed, elapsed * 0.7, 0);
            scratchDummy.updateMatrix();
            snowInst.setMatrixAt(i, scratchDummy.matrix);
          }
          snowInst.instanceMatrix.needsUpdate = true;
        }
        if (mapState) {
          for (let i = 0; i < iceTiles.length; i++) {
            const tile = iceTiles[i]!;
            const bit = 1 << i;
            const fallen = (mapState.iceFallenMask & bit) !== 0;
            const cracking = (mapState.iceCrackingMask & bit) !== 0;
            if (fallen) {
              tile.fallY = Math.max(-8.0, tile.fallY - 6.5 * dt);
              tile.grp.position.set(tile.baseX, tile.fallY, tile.baseZ);
              tile.grp.rotation.x += dt * 0.85;
              tile.mat.emissive.setRGB(0, 0, 0);
            } else if (cracking) {
              tile.fallY = 0;
              const jitter = Math.sin(elapsed * 42 + i) * 0.12;
              tile.grp.position.set(tile.baseX + jitter, 0, tile.baseZ - jitter);
              tile.grp.rotation.set(0, 0, 0);
              const flash = Math.sin(elapsed * 16) * 0.5 + 0.5;
              tile.mat.emissive.setRGB(flash * 0.55, 0.08, 0.08);
            } else {
              tile.fallY = 0;
              tile.grp.position.set(tile.baseX, 0, tile.baseZ);
              tile.grp.rotation.set(0, 0, 0);
              tile.mat.emissive.setRGB(0, 0, 0);
            }
          }
        }
      } else if (mapId === 'submarine') {
        if (radarDish) radarDish.rotation.y = elapsed * 2.4;
        if (subPropeller) subPropeller.rotation.x = elapsed * 8.5;
        if (beaconMat) {
          const blink = Math.sin(elapsed * 7.5) > 0 ? 1 : 0.2;
          beaconMat.color.setRGB(blink, 0.12 * blink, 0.1 * blink);
        }
        if (rainInst) {
          for (let i = 0; i < 72; i++) {
            const rx = ((i * 23) % 34) - 17;
            const rz = ((i * 17) % 24) - 12;
            const ry = 14 - ((elapsed * 19 + i * 2.3) % 18);
            scratchDummy.position.set(rx, ry, rz);
            scratchDummy.rotation.set(0, 0, 0.14);
            scratchDummy.scale.set(1, 1, 1);
            scratchDummy.updateMatrix();
            rainInst.setMatrixAt(i, scratchDummy.matrix);
          }
          rainInst.instanceMatrix.needsUpdate = true;
        }
        if (mapState) {
          if (waterMesh) {
            waterMesh.position.y = mapState.waterLevel + Math.sin(elapsed * 2.2) * 0.1;
          }
          if (waveGroup) {
            const active = mapState.waveProgress > 0;
            waveGroup.visible = active;
            if (active) {
              const wx = mapState.waveDirX * (-12.5 + mapState.waveProgress * 25.0);
              waveGroup.position.set(wx, 0.65, 0);
            }
          }
        }
      } else if (mapId === 'airplane') {
        for (let i = 0; i < turbineFans.length; i++) {
          turbineFans[i]!.rotation.z = elapsed * 22;
        }
        if (cloudSeaInst) {
          for (let i = 0; i < 28; i++) {
            const cx = ((i * 31) % 76) - 38;
            const cz = (((elapsed * 18 + i * 11.7) % 90) - 45);
            const cy = -8.5 - (i % 4) * 1.4;
            scratchDummy.position.set(cx, cy, cz);
            scratchDummy.rotation.set(0, i, 0);
            scratchDummy.scale.set(3.8 + (i % 3) * 1.4, 1.5, 3.2 + (i % 2) * 1.2);
            scratchDummy.updateMatrix();
            cloudSeaInst.setMatrixAt(i, scratchDummy.matrix);
          }
          cloudSeaInst.instanceMatrix.needsUpdate = true;
        }
        if (mapState) {
          const windy = Math.abs(mapState.windZ) > 0.5;
          for (let i = 0; i < windStreaks.length; i++) {
            const st = windStreaks[i]!;
            st.visible = windy;
            if (windy) {
              st.position.z = ((elapsed * 30 + i * 3.7) % 16) - 8;
            }
          }
        }
      } else if (mapId === 'stadium') {
        if (crowdInst) {
          const excited = (modeState?.goalFlashTimer ?? 0) > 0;
          const speed = excited ? 14 : 4.2;
          const amp = excited ? 0.42 : 0.1;
          for (let i = 0; i < crowdBase.length; i++) {
            const c = crowdBase[i]!;
            const hop = Math.abs(Math.sin(elapsed * speed + c.phase)) * amp;
            scratchDummy.position.set(c.x, c.y + hop, c.z);
            scratchDummy.rotation.set(0, 0, 0);
            scratchDummy.scale.set(1, 1, 1);
            scratchDummy.updateMatrix();
            crowdInst.setMatrixAt(i, scratchDummy.matrix);
          }
          crowdInst.instanceMatrix.needsUpdate = true;
        }
      }
    },
    dispose() {
      for (const t of textures) t.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
