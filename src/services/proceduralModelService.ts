import { Dish } from '../types/cafe';

/**
 * Rebuilt Procedural 3D / AR Model Generator for Triveni Coffee Houzz (Phase 8)
 * - Checks static /models/<slug>.glb first (if present on server, uses it directly).
 * - Otherwise generates accurate, metre-scale PBR 3D models via Three.js r169 + GLTFExporter
 *   for all 18 dishes and their visual variants, outputting binary .glb Blob URLs.
 */

type ThreeModule = Record<string, any>;
interface GLTFExporterLike {
  parse(
    input: unknown,
    onDone: (result: ArrayBuffer | Record<string, unknown>) => void,
    onError: (error: unknown) => void,
    options?: { binary?: boolean }
  ): void;
}

const THREE_CDN_URL = 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';
const GLTF_EXPORTER_CDN_URL =
  'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/exporters/GLTFExporter.js';

let threePromise: Promise<{ THREE: ThreeModule; GLTFExporter: new () => GLTFExporterLike }> | null =
  null;
const glbCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<string>>();
const staticModelProbeCache = new Map<string, string | null>();

async function loadThreeLibs() {
  if (!threePromise) {
    threePromise = (async () => {
      const THREE = (await import(/* @vite-ignore */ THREE_CDN_URL)) as ThreeModule;
      const exporterMod = (await import(/* @vite-ignore */ GLTF_EXPORTER_CDN_URL)) as {
        GLTFExporter: new () => GLTFExporterLike;
      };
      return { THREE, GLTFExporter: exporterMod.GLTFExporter };
    })();
  }
  return threePromise;
}

/** Check if /models/<slug>.glb exists statically before falling back to procedural build */
async function probeStaticGlb(slug: string): Promise<string | null> {
  if (!slug || typeof fetch === 'undefined') return null;
  if (staticModelProbeCache.has(slug)) return staticModelProbeCache.get(slug) ?? null;
  const url = `/models/${slug}.glb`;
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && !ct.includes('text/html')) {
      staticModelProbeCache.set(slug, url);
      return url;
    }
  } catch {
    // Ignore missing static model
  }
  staticModelProbeCache.set(slug, null);
  return null;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTexture(
  THREE: ThreeModule,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFlatbreadTexture(
  THREE: ThreeModule,
  opts: {
    baseHex: string;
    edgeHex: string;
    charHex: string;
    seed: number;
    cheese?: boolean;
    garlicHerbs?: boolean;
    sesame?: boolean;
    butterGlaze?: boolean;
  }
) {
  const rand = mulberry32(opts.seed);
  return makeCanvasTexture(THREE, 512, 512, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.48, h * 0.48, 22, w * 0.5, h * 0.5, w * 0.52);
    grad.addColorStop(0, opts.baseHex);
    grad.addColorStop(0.72, opts.baseHex);
    grad.addColorStop(1, opts.edgeHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle flour & baked dough warmth
    for (let i = 0; i < 60; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 8 + rand() * 30;
      ctx.fillStyle = `rgba(128, 76, 32, ${0.09 + rand() * 0.16})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Authentic tandoor blister char marks
    for (let i = 0; i < 28; i++) {
      const x = 52 + rand() * (w - 104);
      const y = 52 + rand() * (h - 104);
      const r = 4 + rand() * 14;
      ctx.fillStyle = opts.charHex;
      ctx.globalAlpha = 0.28 + rand() * 0.42;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.55 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (opts.butterGlaze) {
      const bGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.44);
      bGrad.addColorStop(0, 'rgba(255, 226, 138, 0.36)');
      bGrad.addColorStop(1, 'rgba(255, 226, 138, 0)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, 0, w, h);
    }

    if (opts.cheese) {
      for (let i = 0; i < 20; i++) {
        const x = 76 + rand() * (w - 152);
        const y = 76 + rand() * (h - 152);
        const r = 16 + rand() * 32;
        ctx.fillStyle = 'rgba(255, 232, 150, 0.78)';
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.72, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (opts.garlicHerbs) {
      for (let i = 0; i < 42; i++) {
        const x = 64 + rand() * (w - 128);
        const y = 64 + rand() * (h - 128);
        ctx.fillStyle = '#F7E7B4';
        ctx.fillRect(x, y, 4 + rand() * 4, 3 + rand() * 4);
      }
      for (let i = 0; i < 36; i++) {
        const x = 64 + rand() * (w - 128);
        const y = 64 + rand() * (h - 128);
        ctx.fillStyle = '#2F6B43';
        ctx.beginPath();
        ctx.ellipse(x, y, 5 + rand() * 4, 2.5 + rand() * 2, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (opts.sesame) {
      // Fine toasted white & black sesame seeds + light herb flecks
      for (let i = 0; i < 65; i++) {
        const x = 60 + rand() * (w - 120);
        const y = 60 + rand() * (h - 120);
        ctx.fillStyle = i % 3 === 0 ? '#2C221C' : '#FBF2DC';
        ctx.beginPath();
        ctx.ellipse(x, y, 3.2, 1.7, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 18; i++) {
        const x = 75 + rand() * (w - 150);
        const y = 75 + rand() * (h - 150);
        ctx.fillStyle = '#3C7548';
        ctx.beginPath();
        ctx.ellipse(x, y, 4.5, 2.2, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function createSwirlTexture(THREE: ThreeModule, baseHex: string, swirlHex: string, speckles = false) {
  const rand = mulberry32(77);
  return makeCanvasTexture(THREE, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = swirlHex;
    ctx.lineWidth = 20;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const startX = (i / 7) * w + 24;
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.bezierCurveTo(startX + 38, h * 0.34, startX - 36, h * 0.68, startX + 14, h);
      ctx.stroke();
    }
    if (speckles) {
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = i % 4 === 0 ? '#1C130E' : '#3A261C';
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 1.8 + rand() * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function createVerticalGradientTexture(THREE: ThreeModule, stops: Array<[number, string]>) {
  return makeCanvasTexture(THREE, 256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(([offset, color]) => grad.addColorStop(offset, color));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

function addContactShadow(THREE: ThreeModule, group: any, radius: number) {
  const tex = makeCanvasTexture(THREE, 256, 256, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(36, 24, 18, 0.42)');
    grad.addColorStop(0.55, 'rgba(36, 24, 18, 0.16)');
    grad.addColorStop(1, 'rgba(36, 24, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 36),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.0005;
  group.add(mesh);
}

/** Warm stoneware ceramic plate (Terracotta Courtyard style) */
function addStonewarePlate(THREE: ThreeModule, group: any, radius = 0.125) {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.68, 0),
    new THREE.Vector2(radius * 0.78, 0.007),
    new THREE.Vector2(radius, 0.014),
    new THREE.Vector2(radius, 0.017),
    new THREE.Vector2(radius * 0.76, 0.01),
    new THREE.Vector2(0, 0.008),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf9f3e8,
    roughness: 0.32,
    metalness: 0.02,
  });
  group.add(new THREE.Mesh(geo, mat));

  // Subtle toasted terracotta ceramic rim band
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.985, 0.0017, 12, 64),
    new THREE.MeshStandardMaterial({ color: 0xb5472a, roughness: 0.42, metalness: 0.05 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.0158;
  group.add(rim);
  addContactShadow(THREE, group, radius * 1.12);
}

/** Smooth white ceramic bowl (katori / rice / yogurt) */
function addCeramicBowl(
  THREE: ThreeModule,
  group: any,
  outerRadius = 0.075,
  height = 0.058,
  color = 0xfffcf6
) {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(outerRadius * 0.56, 0),
    new THREE.Vector2(outerRadius * 0.85, height * 0.35),
    new THREE.Vector2(outerRadius, height * 0.88),
    new THREE.Vector2(outerRadius, height),
    new THREE.Vector2(outerRadius * 0.92, height),
    new THREE.Vector2(outerRadius * 0.82, height * 0.35),
    new THREE.Vector2(outerRadius * 0.5, 0.008),
    new THREE.Vector2(0, 0.008),
  ];
  const bowl = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 48),
    new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.02 })
  );
  group.add(bowl);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(outerRadius * 0.96, 0.0015, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0xd9c5ae, roughness: 0.35 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = height;
  group.add(rim);
  addContactShadow(THREE, group, outerRadius * 1.12);
}

/** Clear café glass (highball, shake glass, or stemmed glass) */
function addClearGlass(
  THREE: ThreeModule,
  group: any,
  opts: {
    bottomR: number;
    topR: number;
    height: number;
    baseY?: number;
    stemmed?: boolean;
  }
) {
  const baseY = opts.baseY ?? 0;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    metalness: 0.0,
    transparent: true,
    opacity: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  if (opts.stemmed) {
    // Footed glass stem + base
    const stemPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(opts.bottomR * 1.15, 0),
      new THREE.Vector2(opts.bottomR * 1.12, 0.005),
      new THREE.Vector2(0.008, 0.012),
      new THREE.Vector2(0.007, baseY),
      new THREE.Vector2(opts.bottomR, baseY + 0.01),
    ];
    const stemMesh = new THREE.Mesh(new THREE.LatheGeometry(stemPts, 36), glassMat);
    group.add(stemMesh);
  }

  // Outer + inner shell profile for glass wall
  const wallPts = [
    new THREE.Vector2(opts.bottomR, baseY),
    new THREE.Vector2(opts.topR, baseY + opts.height),
    new THREE.Vector2(opts.topR - 0.0028, baseY + opts.height),
    new THREE.Vector2(opts.bottomR - 0.0032, baseY + 0.012),
    new THREE.Vector2(0, baseY + 0.012),
  ];
  const wall = new THREE.Mesh(new THREE.LatheGeometry(wallPts, 44), glassMat);
  group.add(wall);

  // Subtle rim highlight ring
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(opts.topR - 0.0014, 0.0015, 10, 48),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.1,
      transparent: true,
      opacity: 0.55,
    })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = baseY + opts.height;
  group.add(rim);

  addContactShadow(THREE, group, Math.max(opts.bottomR * 1.35, 0.055));
}

function addWhippedCreamDome(THREE: ThreeModule, group: any, yBase: number, radius = 0.036) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xfffaf1,
    roughness: 0.42,
    metalness: 0.0,
  });
  const tiers = [
    { r: radius, tube: radius * 0.33, y: yBase + 0.007 },
    { r: radius * 0.72, tube: radius * 0.28, y: yBase + 0.02 },
    { r: radius * 0.42, tube: radius * 0.23, y: yBase + 0.031 },
  ];
  tiers.forEach((t) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(t.r, t.tube, 14, 32), mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = t.y;
    group.add(m);
  });
  const peak = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.36, 0.022, 20), mat);
  peak.position.y = yBase + 0.044;
  group.add(peak);
}

function addPaperStraw(
  THREE: ThreeModule,
  group: any,
  height = 0.21,
  baseY = 0.02,
  xOffset = 0.015,
  color = 0xb5472a
) {
  const tex = makeCanvasTexture(THREE, 64, 256, (ctx, w, h) => {
    ctx.fillStyle = '#FFF8EE';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    for (let y = -h; y < h * 2; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + 14);
      ctx.lineTo(w, y + 23);
      ctx.lineTo(0, y + 9);
      ctx.closePath();
      ctx.fill();
    }
  });
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0036, 0.0036, height, 16),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 })
  );
  straw.position.set(xOffset, baseY + height * 0.5, -0.008);
  straw.rotation.z = -0.14;
  straw.rotation.x = 0.06;
  group.add(straw);
}

function addIceCubes(THREE: ThreeModule, group: any, yCenter: number, radius: number, count = 6) {
  const rand = mulberry32(41);
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0xf0f9ff,
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1,
  });
  for (let i = 0; i < count; i++) {
    const size = 0.016 + rand() * 0.006;
    const cube = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), iceMat);
    const angle = (i / count) * Math.PI * 2 + rand() * 0.5;
    const dist = rand() * (radius * 0.58);
    cube.position.set(
      Math.cos(angle) * dist,
      yCenter + (rand() - 0.5) * 0.022,
      Math.sin(angle) * dist
    );
    cube.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    group.add(cube);
  }
}

function addMintSprig(THREE: ThreeModule, group: any, x: number, y: number, z: number) {
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d46,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.01, 0.012, 0, 0.028);
  leafShape.quadraticCurveTo(-0.01, 0.012, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 10);

  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(x, y + i * 0.004, z);
    leaf.rotation.set(-0.65 - i * 0.12, (i * Math.PI) / 2 + 0.4, 0.25);
    group.add(leaf);
  }
}

function addLimeWheel(THREE: ThreeModule, group: any, x: number, y: number, z: number, rotZ = 0.5) {
  const tex = makeCanvasTexture(THREE, 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#3A8B3C';
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F2F9E4';
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9AD65A';
    for (let i = 0; i < 8; i++) {
      const a0 = (i * Math.PI) / 4 + 0.08;
      const a1 = ((i + 1) * Math.PI) / 4 - 0.08;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, w * 0.39, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
  });
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.005, 28),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 })
  );
  wheel.position.set(x, y, z);
  wheel.rotation.set(Math.PI / 2.2, 0.2, rotZ);
  group.add(wheel);
}

function addIceCreamScoop(
  THREE: ThreeModule,
  group: any,
  x: number,
  y: number,
  z: number,
  radius: number,
  colorHex: number,
  seed: number
) {
  const rand = mulberry32(seed);
  const geo = new THREE.SphereGeometry(radius, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const bump = 1 + (Math.sin(vx * 90 + seed) * Math.cos(vz * 90) * 0.045 + (rand() - 0.5) * 0.03);
    pos.setXYZ(i, vx * bump, vy * (vy < 0 ? 0.78 : bump), vz * bump);
  }
  geo.computeVertexNormals();
  const scoop = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.48, metalness: 0.0 })
  );
  scoop.position.set(x, y, z);
  group.add(scoop);

  // Scalloped base rim of scoop
  const skirt = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.88, radius * 0.16, 10, 28),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5 })
  );
  skirt.rotation.x = Math.PI / 2;
  skirt.position.set(x, y - radius * 0.42, z);
  group.add(skirt);
}

function addCherry(THREE: ThreeModule, group: any, x: number, y: number, z: number) {
  const cherry = new THREE.Mesh(
    new THREE.SphereGeometry(0.0095, 20, 16),
    new THREE.MeshPhysicalMaterial({
      color: 0xb81d24,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    })
  );
  cherry.position.set(x, y, z);
  group.add(cherry);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, y + 0.008, z),
    new THREE.Vector3(x + 0.005, y + 0.024, z),
    new THREE.Vector3(x + 0.013, y + 0.032, z + 0.003),
  ]);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 12, 0.001, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x3b6e2f, roughness: 0.6 })
  );
  group.add(stem);
}

/** Build each of the 18 realistic dishes */
function buildDishScene(THREE: ThreeModule, dish: Dish, variantLabel?: string) {
  const root = new THREE.Group();
  const id = (dish.modelPrompt || dish.slug || dish.id).toLowerCase();
  const variant = (variantLabel || dish.options?.[0]?.label || '').toLowerCase();

  // ── 1. ROTI (18cm thin stacked / gently folded flatbreads) ──────────────────
  if (id.includes('roti')) {
    addStonewarePlate(THREE, root, 0.12);
    const isButter = variant.includes('makhan') || variant.includes('butter');
    const tex = createFlatbreadTexture(THREE, {
      baseHex: '#D8B079',
      edgeHex: '#A67844',
      charHex: '#4E2C12',
      seed: 101,
      butterGlaze: isButter,
    });
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: isButter ? 0.3 : 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    // 3 thin (3mm) 18cm-diameter soft rotis stacked with organic wave + top folded lightly
    for (let layer = 0; layer < 3; layer++) {
      const geo = new THREE.CylinderGeometry(0.088, 0.088, 0.003, 44, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const wave = Math.sin(vx * 24 + layer * 1.4) * Math.cos(vz * 24 - layer) * 0.0022;
        const edgeLift = layer === 2 && vx > 0.02 ? (vx - 0.02) * 0.14 : 0;
        pos.setY(i, vy + wave + edgeLift);
      }
      geo.computeVertexNormals();
      const roti = new THREE.Mesh(geo, mat);
      roti.position.set((layer - 1) * 0.007, 0.012 + layer * 0.0045, (layer - 1) * 0.004);
      roti.rotation.y = layer * 0.65;
      root.add(roti);
    }
    return root;
  }

  // ── 2. NAAN (26x16cm teardrop/oval with puffed rim) ─────────────────────────
  if (id.includes('naan')) {
    addStonewarePlate(THREE, root, 0.14);
    const isCheese = variant.includes('cheese');
    const isLasooni = variant.includes('lasooni') || variant.includes('garlic');
    const isButter = variant.includes('makhan') || variant.includes('butter');

    const tex = createFlatbreadTexture(THREE, {
      baseHex: '#E5BF86',
      edgeHex: '#AE7A3E',
      charHex: '#43200B',
      seed: 202,
      cheese: isCheese,
      garlicHerbs: isLasooni,
      butterGlaze: isButter || isLasooni,
    });
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: isButter || isCheese ? 0.32 : 0.68,
      metalness: 0.0,
    });

    // Teardrop/oval naan shape (26cm x 16cm) with puffed rim
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.125);
    shape.bezierCurveTo(0.082, -0.115, 0.088, 0.015, 0.056, 0.085);
    shape.bezierCurveTo(0.032, 0.132, -0.032, 0.132, -0.056, 0.085);
    shape.bezierCurveTo(-0.088, 0.015, -0.082, -0.115, 0, -0.125);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0055,
      bevelSize: 0.008,
      bevelSegments: 5,
      curveSegments: 32,
    });
    extrudeGeo.rotateX(-Math.PI / 2);

    // Sculpt puffed bubbles + raised edge rim
    const pos = extrudeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      if (vy > 0.004) {
        const radial = Math.sqrt((vx / 0.08) ** 2 + (vz / 0.125) ** 2);
        const rimPuff = radial > 0.62 ? Math.sin((radial - 0.62) * 3.8) * 0.006 : 0;
        const blister = Math.max(0, Math.sin(vx * 36) * Math.cos(vz * 28)) * 0.0055;
        pos.setY(i, vy + rimPuff + blister);
      }
    }
    extrudeGeo.computeVertexNormals();

    const naan = new THREE.Mesh(extrudeGeo, mat);
    naan.position.set(0, 0.012, 0);
    naan.rotation.y = 0.25;
    root.add(naan);
    return root;
  }

  // ── 3. STUFFED KULCHA (16cm round thick flatbread + sesame + ONE cutaway wedge) ─
  // STRICTLY NO butter cube, NO peas, NO floating balls!
  if (id.includes('kulcha')) {
    addStonewarePlate(THREE, root, 0.12);
    const tex = createFlatbreadTexture(THREE, {
      baseHex: '#DCA964',
      edgeHex: '#9C6229',
      charHex: '#522A0E',
      seed: 303,
      sesame: true,
      butterGlaze: true,
    });
    const crustMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.48,
      metalness: 0.0,
    });

    const fillingColor = variant.includes('paneer')
      ? 0xf4ead3
      : variant.includes('onion')
      ? 0xa8504c
      : 0xc98a3b;
    const fillingMat = new THREE.MeshStandardMaterial({
      color: fillingColor,
      roughness: 0.82,
    });

    // Main 3/4 + 1/12 round kulcha body (leave a clean 55-degree cutaway wedge)
    const cutAngle = Math.PI * 0.31;
    const mainBodyGeo = new THREE.CylinderGeometry(
      0.08,
      0.078,
      0.014,
      44,
      2,
      false,
      cutAngle,
      Math.PI * 2 - cutAngle
    );
    // Gently dome the top surface of the kulcha
    const mp = mainBodyGeo.attributes.position;
    for (let i = 0; i < mp.count; i++) {
      const vx = mp.getX(i);
      const vy = mp.getY(i);
      const vz = mp.getZ(i);
      if (vy > 0) {
        const r = Math.sqrt(vx * vx + vz * vz);
        const dome = Math.cos((r / 0.08) * (Math.PI / 2)) * 0.0065;
        mp.setY(i, vy + Math.max(0, dome));
      }
    }
    mainBodyGeo.computeVertexNormals();
    const mainBody = new THREE.Mesh(mainBodyGeo, crustMat);
    mainBody.position.set(0, 0.018, 0);
    root.add(mainBody);

    // Visible stuffed filling layer inside the cutaway cross-section
    const fillingBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.076, 0.076, 0.0055, 36, 1, false, cutAngle, Math.PI * 2 - cutAngle),
      fillingMat
    );
    fillingBand.position.set(0, 0.0175, 0);
    root.add(fillingBand);

    // ONE cutaway wedge slightly pulled outward & tilted so the filling layer is clearly readable
    const wedgeGroup = new THREE.Group();
    const wedgeCrust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.079, 0.077, 0.014, 16, 1, false, 0.04, cutAngle - 0.08),
      crustMat
    );
    const wedgeFilling = new THREE.Mesh(
      new THREE.CylinderGeometry(0.077, 0.077, 0.0055, 16, 1, false, 0.04, cutAngle - 0.08),
      fillingMat
    );
    wedgeFilling.position.y = -0.0005;
    wedgeGroup.add(wedgeCrust, wedgeFilling);
    wedgeGroup.position.set(0.014, 0.019, 0.01);
    wedgeGroup.rotation.z = -0.04;
    root.add(wedgeGroup);

    return root;
  }

  // ── 4. STEAMED RICE (Ceramic bowl + fluffy long-grain basmati mound) ───────
  if (id.includes('rice')) {
    addCeramicBowl(THREE, root, 0.082, 0.062, 0xfffcf5);
    const baseMound = new THREE.Mesh(
      new THREE.SphereGeometry(0.074, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
      new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.65 })
    );
    baseMound.scale.set(1, 0.68, 1);
    baseMound.position.y = 0.044;
    root.add(baseMound);

    const rand = mulberry32(404);
    const grainGeo = new THREE.CapsuleGeometry(0.0017, 0.0055, 3, 6);
    const srcGeo = grainGeo.index ? grainGeo.toNonIndexed() : grainGeo;
    const srcPos = srcGeo.getAttribute('position');
    const srcNorm = srcGeo.getAttribute('normal');
    const vertsPerGrain = srcPos.count;
    const count = 220;

    // Merge all rice grains into a single standard Mesh (avoids EXT_mesh_gpu_instancing,
    // which causes <model-viewer> 3.5.0 to log "Mesh is missing primitive index association").
    const positions = new Float32Array(count * vertsPerGrain * 3);
    const normals = new Float32Array(count * vertsPerGrain * 3);
    const dummy = new THREE.Object3D();
    const posVec = new THREE.Vector3();
    const normVec = new THREE.Vector3();
    const normMat = new THREE.Matrix3();

    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(1 - v * 0.72);
      const r = 0.073;
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = 0.045 + r * Math.cos(phi) * 0.66;
      const z = r * Math.sin(phi) * Math.sin(theta);
      dummy.position.set(x, y, z);
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      dummy.updateMatrix();
      normMat.getNormalMatrix(dummy.matrix);

      const baseOffset = i * vertsPerGrain * 3;
      for (let k = 0; k < vertsPerGrain; k++) {
        posVec.fromBufferAttribute(srcPos, k).applyMatrix4(dummy.matrix);
        normVec.fromBufferAttribute(srcNorm, k).applyMatrix3(normMat).normalize();
        const o = baseOffset + k * 3;
        positions[o] = posVec.x;
        positions[o + 1] = posVec.y;
        positions[o + 2] = posVec.z;
        normals[o] = normVec.x;
        normals[o + 1] = normVec.y;
        normals[o + 2] = normVec.z;
      }
    }

    const mergedGrainsGeo = new THREE.BufferGeometry();
    mergedGrainsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    mergedGrainsGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (srcGeo !== grainGeo) srcGeo.dispose();
    grainGeo.dispose();

    const grainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
    const grainsMesh = new THREE.Mesh(mergedGrainsGeo, grainMat);
    root.add(grainsMesh);
    return root;
  }

  // ── 5. GARDEN SALAD (Stoneware platter with cucumber, tomato, carrot, onion, lime) ─
  if (id.includes('salad')) {
    addStonewarePlate(THREE, root, 0.125);
    const rand = mulberry32(505);

    // Bed of crisp lettuce leaves
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x4f9a44,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), leafMat);
      leaf.scale.set(1.25, 0.85, 1);
      leaf.position.set(Math.cos(a) * 0.048, 0.014 + (i % 2) * 0.003, Math.sin(a) * 0.048);
      leaf.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.25, a, 0);
      root.add(leaf);
    }

    // Cucumber slices (separate skin + flesh meshes so every exported primitive is single-material)
    const cucSkin = new THREE.MeshStandardMaterial({ color: 0x2d7a36, roughness: 0.45 });
    const cucFlesh = new THREE.MeshStandardMaterial({ color: 0xd9f2c7, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      const slice = new THREE.Group();
      const skinRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.0038, 24),
        cucSkin
      );
      const fleshCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0156, 0.0156, 0.0042, 24),
        cucFlesh
      );
      slice.add(skinRing, fleshCore);
      slice.position.set(Math.cos(a) * 0.056, 0.02 + (i % 2) * 0.003, Math.sin(a) * 0.056);
      slice.rotation.set((rand() - 0.5) * 0.25, a, 0.14);
      root.add(slice);
    }

    // Juicy red tomato wedges
    const tomMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.28 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.6;
      const wedge = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 16, 12, 0, Math.PI * 0.55),
        tomMat
      );
      wedge.position.set(Math.cos(a) * 0.04, 0.024, Math.sin(a) * 0.04);
      wedge.rotation.set(0.5, a, 0.4);
      root.add(wedge);
    }

    // Purple-white onion rings
    const onionMat = new THREE.MeshStandardMaterial({ color: 0xb96c9e, roughness: 0.38 });
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018 - i * 0.002, 0.0024, 10, 28), onionMat);
      ring.rotation.x = Math.PI / 2 + (i - 1.5) * 0.12;
      ring.position.set((i - 1.5) * 0.016, 0.032 + i * 0.002, (i % 2 === 0 ? 1 : -1) * 0.012);
      root.add(ring);
    }

    // Orange carrot coins + lime wedge in centre
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xeb7823, roughness: 0.48 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 20), carrotMat);
      coin.position.set(Math.cos(a) * 0.025, 0.027, Math.sin(a) * 0.025);
      coin.rotation.z = 0.22;
      root.add(coin);
    }
    addLimeWheel(THREE, root, 0, 0.038, 0, 0.35);
    return root;
  }

  // ── 6. PAPAD OF YOUR CHOICE (16cm thin rippled slightly translucent wafer) ──
  if (id.includes('papad')) {
    addStonewarePlate(THREE, root, 0.12);
    const isMasala = variant.includes('masala');
    const isFried = variant.includes('fried');

    const tex = createFlatbreadTexture(THREE, {
      baseHex: isFried ? '#E6B75B' : '#DFC482',
      edgeHex: '#B68A41',
      charHex: '#7A4E1D',
      seed: 606,
    });
    const geo = new THREE.CylinderGeometry(0.082, 0.082, 0.0022, 56, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const angle = Math.atan2(vz, vx);
      const r = Math.sqrt(vx * vx + vz * vz);
      const ripple = Math.sin(angle * 7) * (r / 0.082) * (isFried ? 0.007 : 0.0045);
      pos.setY(i, vy + ripple + r * r * 0.35);
    }
    geo.computeVertexNormals();

    const papad = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: isFried ? 0.42 : 0.72,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
      })
    );
    papad.position.y = 0.015;
    root.add(papad);

    if (isMasala) {
      const rand = mulberry32(616);
      const colors = [0xd6362b, 0xf2e4ee, 0x3b8648, 0xe8b642];
      for (let i = 0; i < 64; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 0.062;
        const bit = new THREE.Mesh(
          new THREE.BoxGeometry(0.0045, 0.0032, 0.0045),
          new THREE.MeshStandardMaterial({
            color: colors[i % colors.length],
            roughness: 0.5,
          })
        );
        bit.position.set(Math.cos(a) * r, 0.019 + rand() * 0.003, Math.sin(a) * r);
        bit.rotation.set(rand(), rand(), rand());
        root.add(bit);
      }
    }
    return root;
  }

  // ── 7. YOGURT OF YOUR CHOICE (White ceramic bowl + smooth swirled curd) ────
  if (id.includes('yogurt')) {
    addCeramicBowl(THREE, root, 0.074, 0.056, 0xfffdf9);
    const isVeg = variant.includes('veg');
    const isPineapple = variant.includes('pineapple');

    // Smooth glossy curd surface with gentle concentric spoon swirl
    const curdGeo = new THREE.CircleGeometry(0.067, 48);
    curdGeo.rotateX(-Math.PI / 2);
    const cp = curdGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const vx = cp.getX(i);
      const vz = cp.getZ(i);
      const r = Math.sqrt(vx * vx + vz * vz);
      const angle = Math.atan2(vz, vx);
      const swirl = Math.sin(r * 130 - angle * 2) * 0.0014 * (1 - r / 0.072);
      cp.setY(i, swirl);
    }
    curdGeo.computeVertexNormals();
    const curd = new THREE.Mesh(
      curdGeo,
      new THREE.MeshPhysicalMaterial({
        color: isPineapple ? 0xfff8e6 : 0xfffdf8,
        roughness: 0.18,
        clearcoat: 0.45,
      })
    );
    curd.position.y = 0.047;
    root.add(curd);

    const rand = mulberry32(707);
    if (isPineapple) {
      const pineMat = new THREE.MeshStandardMaterial({ color: 0xf4c842, roughness: 0.35 });
      for (let i = 0; i < 16; i++) {
        const a = rand() * Math.PI * 2;
        const r = rand() * 0.046;
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.004, 0.007), pineMat);
        chunk.position.set(Math.cos(a) * r, 0.048, Math.sin(a) * r);
        chunk.rotation.y = rand() * Math.PI;
        root.add(chunk);
      }
    } else if (isVeg) {
      const vCols = [0x4b9944, 0xd84638, 0xf09336];
      for (let i = 0; i < 36; i++) {
        const a = rand() * Math.PI * 2;
        const r = rand() * 0.05;
        const speck = new THREE.Mesh(
          new THREE.BoxGeometry(0.0045, 0.0025, 0.0045),
          new THREE.MeshStandardMaterial({ color: vCols[i % vCols.length], roughness: 0.45 })
        );
        speck.position.set(Math.cos(a) * r, 0.048, Math.sin(a) * r);
        root.add(speck);
      }
    } else {
      // Plain curd: subtle roasted cumin dust & fresh mint leaf
      const cuminMat = new THREE.MeshStandardMaterial({ color: 0x7b4c26, roughness: 0.8 });
      for (let i = 0; i < 18; i++) {
        const a = rand() * Math.PI * 2;
        const r = rand() * 0.028;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0014, 6, 6), cuminMat);
        dot.position.set(Math.cos(a) * r, 0.0485, Math.sin(a) * r);
        root.add(dot);
      }
      addMintSprig(THREE, root, 0, 0.049, 0);
    }
    return root;
  }

  // ── 8. TRIBENI SPECIAL (Tall stemmed glass, 3 distinct layers, cream & cherry) ─
  if (id.includes('tribeni-special')) {
    addClearGlass(THREE, root, { bottomR: 0.032, topR: 0.046, height: 0.135, baseY: 0.045, stemmed: true });

    const layerTex = createVerticalGradientTexture(THREE, [
      [0.0, '#F3B64B'],  // golden mango-cream top layer
      [0.33, '#F3B64B'],
      [0.35, '#FFF5E1'], // creamy vanilla custard middle layer
      [0.66, '#FFF5E1'],
      [0.68, '#B8364A'], // rich berry-rose compote base layer
      [1.0, '#8E2336'],
    ]);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.028, 0.122, 40),
      new THREE.MeshStandardMaterial({ map: layerTex, roughness: 0.3 })
    );
    body.position.y = 0.045 + 0.012 + 0.061;
    root.add(body);

    addWhippedCreamDome(THREE, root, 0.172, 0.036);
    // Diced fruit accents around cream base
    const fruitCols = [0xf2a72b, 0x56a346, 0xd43b48];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const f = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.007, 0.008),
        new THREE.MeshStandardMaterial({ color: fruitCols[i % 3], roughness: 0.32 })
      );
      f.position.set(Math.cos(a) * 0.03, 0.18, Math.sin(a) * 0.03);
      f.rotation.set(0.3, a, 0.4);
      root.add(f);
    }
    addCherry(THREE, root, 0, 0.223, 0);
    return root;
  }

  // ── 9. COFFEE HOUZZ FRESH FRUIT SUNDAE (3 scoops + drizzle + fruit + wafer + cherry) ─
  if (id.includes('sundae')) {
    addClearGlass(THREE, root, { bottomR: 0.038, topR: 0.064, height: 0.082, baseY: 0.038, stemmed: true });

    // Layered fruit base inside wide glass cup
    const baseFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.034, 0.062, 36),
      new THREE.MeshStandardMaterial({ color: 0xffe4b8, roughness: 0.4 })
    );
    baseFill.position.y = 0.038 + 0.01 + 0.031;
    root.add(baseFill);

    // 3 overlapping scoops (vanilla, chocolate, strawberry)
    addIceCreamScoop(THREE, root, -0.021, 0.118, 0.014, 0.026, 0xfff4d8, 11);
    addIceCreamScoop(THREE, root, 0.022, 0.118, 0.012, 0.026, 0x613821, 22);
    addIceCreamScoop(THREE, root, 0.0, 0.132, -0.016, 0.027, 0xf29aa6, 33);

    // Dark glossy chocolate drizzle ribbons
    const drizzleMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b1f12,
      roughness: 0.15,
      clearcoat: 0.9,
    });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.01, 0.155, Math.sin(a) * 0.01),
        new THREE.Vector3(Math.cos(a + 0.3) * 0.028, 0.138, Math.sin(a + 0.3) * 0.028),
        new THREE.Vector3(Math.cos(a + 0.1) * 0.044, 0.116, Math.sin(a + 0.1) * 0.044),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.0022, 8, false), drizzleMat));
    }

    // Fresh fruit chunks tucked around scoops
    const fruitCols = [0xf5a623, 0xd4313d, 0x65ab45, 0xf7d046];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const chunk = new THREE.Mesh(
        new THREE.BoxGeometry(0.01, 0.008, 0.009),
        new THREE.MeshStandardMaterial({ color: fruitCols[i % fruitCols.length], roughness: 0.32 })
      );
      chunk.position.set(Math.cos(a) * 0.045, 0.116, Math.sin(a) * 0.045);
      chunk.rotation.set(0.4, a, 0.3);
      root.add(chunk);
    }

    // Crisp rolled wafer stick angled out
    const wafer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.088, 16),
      new THREE.MeshStandardMaterial({ color: 0xc98b49, roughness: 0.65 })
    );
    wafer.position.set(0.032, 0.158, -0.012);
    wafer.rotation.z = -0.45;
    root.add(wafer);

    addCherry(THREE, root, 0, 0.163, -0.006);
    return root;
  }

  // ── 10. CHOICE OF YOUR ICE CREAM (2 scoops + crisp wafer + flavour switch) ─
  if (id.includes('ice-cream') && !id.includes('coffee')) {
    addClearGlass(THREE, root, { bottomR: 0.034, topR: 0.056, height: 0.062, baseY: 0.028, stemmed: true });

    const isChoco = variant.includes('choc');
    const isStraw = variant.includes('straw');
    const scoopA = isChoco ? 0x5c341d : isStraw ? 0xf39ba8 : 0xfff5dc;
    const scoopB = isChoco ? 0x6e4026 : isStraw ? 0xe98294 : 0xf9e9c4;

    addIceCreamScoop(THREE, root, -0.018, 0.095, 0.006, 0.026, scoopA, 51);
    addIceCreamScoop(THREE, root, 0.018, 0.102, -0.006, 0.026, scoopB, 52);

    // Crisp triangular fan wafer
    const waferShape = new THREE.Shape();
    waferShape.moveTo(0, 0);
    waferShape.lineTo(0.026, 0.042);
    waferShape.quadraticCurveTo(0, 0.052, -0.026, 0.042);
    waferShape.closePath();
    const wafer = new THREE.Mesh(
      new THREE.ExtrudeGeometry(waferShape, { depth: 0.0025, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xd49a56, roughness: 0.68 })
    );
    wafer.position.set(-0.022, 0.102, -0.022);
    wafer.rotation.set(-0.22, 0.35, 0.28);
    root.add(wafer);
    return root;
  }

  // ── 11, 12, 13, 14. SHAKES & COLD COFFEE ───────────────────────────────────
  if (id.includes('shake') || id.includes('cold-coffee')) {
    const isOreo = id.includes('oreo');
    const isKitkat = id.includes('kitkat');
    const isCoffee = id.includes('cold-coffee');

    addClearGlass(THREE, root, { bottomR: 0.032, topR: 0.044, height: 0.155, baseY: 0.0 });

    const swirlTex = createSwirlTexture(
      THREE,
      isCoffee ? '#8F6240' : isOreo ? '#7E6454' : '#532C18',
      isCoffee ? '#4B2814' : '#2B1208',
      isOreo
    );
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0405, 0.029, 0.136, 40),
      new THREE.MeshStandardMaterial({ map: swirlTex, roughness: 0.34 })
    );
    liquid.position.y = 0.012 + 0.068;
    root.add(liquid);

    if (isCoffee) {
      // Cold Coffee: translucent ice cubes + generous floating vanilla ice cream scoop + chocolate drizzle
      addIceCubes(THREE, root, 0.136, 0.034, 5);
      addIceCreamScoop(THREE, root, 0, 0.156, 0, 0.028, 0xfff5dd, 91);
      const drizzleMat = new THREE.MeshPhysicalMaterial({
        color: 0x3b1f12,
        roughness: 0.15,
        clearcoat: 0.9,
      });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.184, 0),
          new THREE.Vector3(Math.cos(a) * 0.02, 0.172, Math.sin(a) * 0.02),
          new THREE.Vector3(Math.cos(a + 0.4) * 0.028, 0.152, Math.sin(a + 0.4) * 0.028),
        ]);
        root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.002, 8, false), drizzleMat));
      }
      addPaperStraw(THREE, root, 0.215, 0.018, 0.016, 0x7b4c26);
    } else {
      addWhippedCreamDome(THREE, root, 0.148, 0.035);
      addPaperStraw(THREE, root, 0.215, 0.018, 0.016, 0xb5472a);

      if (isOreo) {
        // Whole Oreo sandwich cookie perched on top + cookie crumbles
        const oreoGroup = new THREE.Group();
        const biscuitMat = new THREE.MeshStandardMaterial({ color: 0x221713, roughness: 0.82 });
        const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.55 });
        const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.0035, 28), biscuitMat);
        topDisc.position.y = 0.0035;
        const midCream = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.0032, 28), creamMat);
        const botDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.0035, 28), biscuitMat);
        botDisc.position.y = -0.0035;
        oreoGroup.add(topDisc, midCream, botDisc);
        oreoGroup.position.set(-0.012, 0.188, 0.01);
        oreoGroup.rotation.set(0.35, 0.2, 0.55);
        root.add(oreoGroup);

        const rand = mulberry32(808);
        for (let i = 0; i < 24; i++) {
          const a = rand() * Math.PI * 2;
          const r = rand() * 0.034;
          const crumb = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.004), biscuitMat);
          crumb.position.set(Math.cos(a) * r, 0.162 + (1 - r / 0.036) * 0.025, Math.sin(a) * r);
          root.add(crumb);
        }
      } else if (isKitkat) {
        // Two crisp chocolate-coated KitKat wafer fingers angled into cream
        const chocoMat = new THREE.MeshStandardMaterial({ color: 0x4b2615, roughness: 0.36 });
        const finger1 = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.072, 0.009), chocoMat);
        finger1.position.set(-0.014, 0.195, 0.006);
        finger1.rotation.set(0.12, 0.3, 0.32);
        const finger2 = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.068, 0.009), chocoMat);
        finger2.position.set(-0.002, 0.192, -0.006);
        finger2.rotation.set(-0.08, -0.25, 0.16);
        root.add(finger1, finger2);
      } else {
        // Chocolate Shake: chocolate drizzle + cocoa shavings
        const drizzleMat = new THREE.MeshPhysicalMaterial({
          color: 0x3b1f12,
          roughness: 0.15,
          clearcoat: 0.9,
        });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0.192, 0),
            new THREE.Vector3(Math.cos(a) * 0.022, 0.174, Math.sin(a) * 0.022),
            new THREE.Vector3(Math.cos(a + 0.35) * 0.034, 0.156, Math.sin(a + 0.35) * 0.034),
          ]);
          root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0018, 8, false), drizzleMat));
        }
      }
    }
    return root;
  }

  // ── 15. VIRGIN MOJITO (Highball + sparkling lime-mint + crystal ice + lime + mint) ─
  if (id.includes('mojito')) {
    addClearGlass(THREE, root, { bottomR: 0.032, topR: 0.037, height: 0.158, baseY: 0.0 });

    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.029, 0.132, 36),
      new THREE.MeshPhysicalMaterial({
        color: 0xe6f9e2,
        roughness: 0.08,
        transparent: true,
        opacity: 0.56,
        clearcoat: 0.8,
      })
    );
    liquid.position.y = 0.012 + 0.066;
    root.add(liquid);

    addIceCubes(THREE, root, 0.115, 0.026, 7);
    addLimeWheel(THREE, root, -0.028, 0.156, 0.012, 0.55);
    addLimeWheel(THREE, root, 0.01, 0.07, 0.01, 0.9);
    addMintSprig(THREE, root, 0.004, 0.145, 0.004);
    addPaperStraw(THREE, root, 0.21, 0.016, 0.014, 0x2f4a3a);
    return root;
  }

  // ── 16. THE QUEEN CHOICE (Ruby cranberry-lime sparkler + floating cranberries) ─
  if (id.includes('queen')) {
    addClearGlass(THREE, root, { bottomR: 0.032, topR: 0.039, height: 0.158, baseY: 0.0 });

    const gradTex = createVerticalGradientTexture(THREE, [
      [0.0, '#D92E4C'],
      [0.55, '#B2183A'],
      [1.0, '#720F28'],
    ]);
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0355, 0.029, 0.132, 36),
      new THREE.MeshPhysicalMaterial({
        map: gradTex,
        roughness: 0.12,
        transparent: true,
        opacity: 0.86,
        clearcoat: 0.9,
      })
    );
    liquid.position.y = 0.012 + 0.066;
    root.add(liquid);

    addIceCubes(THREE, root, 0.122, 0.026, 6);

    // Floating whole ruby cranberries
    const berryMat = new THREE.MeshPhysicalMaterial({
      color: 0x9e122c,
      roughness: 0.16,
      clearcoat: 1,
    });
    const rand = mulberry32(916);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const r = 0.008 + rand() * 0.017;
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 14, 12), berryMat);
      berry.position.set(Math.cos(a) * r, 0.142 + (rand() - 0.5) * 0.006, Math.sin(a) * r);
      root.add(berry);
    }

    addLimeWheel(THREE, root, -0.03, 0.158, 0.01, 0.5);
    addPaperStraw(THREE, root, 0.21, 0.016, 0.015, 0xb5472a);
    return root;
  }

  // ── 17. VIRGIN CARIBBEAN SUNSET (Hurricane glass + layered tropical + pineapple wedge & leaf) ─
  if (id.includes('caribbean') || id.includes('sunset')) {
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      transparent: true,
      opacity: 0.26,
      clearcoat: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Authentic curved hurricane glass silhouette
    const hurrPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.034, 0),
      new THREE.Vector2(0.032, 0.006),
      new THREE.Vector2(0.008, 0.016),
      new THREE.Vector2(0.008, 0.036),
      new THREE.Vector2(0.044, 0.068), // lower bulb
      new THREE.Vector2(0.036, 0.118), // pinched waist
      new THREE.Vector2(0.046, 0.178), // flared tulip mouth
      new THREE.Vector2(0.0435, 0.178),
      new THREE.Vector2(0.0335, 0.118),
      new THREE.Vector2(0.041, 0.068),
      new THREE.Vector2(0.008, 0.042),
    ];
    root.add(new THREE.Mesh(new THREE.LatheGeometry(hurrPts, 44), glassMat));
    addContactShadow(THREE, root, 0.056);

    // Layered sunset tropical liquid inside hurricane contour
    const liqPts = [
      new THREE.Vector2(0.005, 0.046),
      new THREE.Vector2(0.039, 0.07),
      new THREE.Vector2(0.032, 0.118),
      new THREE.Vector2(0.041, 0.164),
      new THREE.Vector2(0, 0.164),
    ];
    const sunsetTex = createVerticalGradientTexture(THREE, [
      [0.0, '#FFF5D6'],   // creamy coconut top
      [0.36, '#F7C948'],  // golden pineapple mid
      [0.72, '#EC7A3B'],  // tropical sunset orange
      [1.0, '#C83B32'],   // warm grenadine sunset base
    ]);
    const liqGeo = new THREE.LatheGeometry(liqPts, 44);
    root.add(
      new THREE.Mesh(
        liqGeo,
        new THREE.MeshStandardMaterial({ map: sunsetTex, roughness: 0.25 })
      )
    );

    // Golden triangular pineapple wedge perched on rim
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(0, 0);
    wedgeShape.lineTo(0.034, 0.012);
    wedgeShape.lineTo(0.008, 0.036);
    wedgeShape.closePath();
    const pineapple = new THREE.Mesh(
      new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.008, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001 }),
      new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.42 })
    );
    pineapple.position.set(-0.048, 0.164, -0.004);
    pineapple.rotation.set(0.1, 0.2, 0.18);
    root.add(pineapple);

    // Green pineapple frond leaf
    const frondShape = new THREE.Shape();
    frondShape.moveTo(0, 0);
    frondShape.quadraticCurveTo(0.008, 0.025, 0, 0.056);
    frondShape.quadraticCurveTo(-0.008, 0.025, 0, 0);
    const frond = new THREE.Mesh(
      new THREE.ShapeGeometry(frondShape, 10),
      new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.5, side: THREE.DoubleSide })
    );
    frond.position.set(-0.028, 0.172, -0.006);
    frond.rotation.set(-0.15, 0.3, 0.45);
    root.add(frond);

    addPaperStraw(THREE, root, 0.21, 0.045, 0.014, 0xd9a441);
    return root;
  }

  // ── 18. CUCUMBER FREEZER (Highball + pale jade sparkler + spiral cucumber ribbon + mint) ─
  addClearGlass(THREE, root, { bottomR: 0.031, topR: 0.036, height: 0.165, baseY: 0.0 });

  const cLiquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.033, 0.028, 0.14, 36),
    new THREE.MeshPhysicalMaterial({
      color: 0xd9f5dc,
      roughness: 0.08,
      transparent: true,
      opacity: 0.58,
      clearcoat: 0.85,
    })
  );
  cLiquid.position.y = 0.012 + 0.07;
  root.add(cLiquid);

  // Continuous spiral cucumber ribbon coiled inside glass wall
  const spiralPts: any[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const angle = t * Math.PI * 3.6;
    const radius = 0.026 + t * 0.004;
    const y = 0.028 + t * 0.118;
    spiralPts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
  const ribbon = new THREE.Mesh(
    new THREE.TubeGeometry(spiralCurve, 80, 0.0026, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x3b8e48, roughness: 0.38 })
  );
  ribbon.scale.set(1, 1.02, 1);
  root.add(ribbon);

  addIceCubes(THREE, root, 0.12, 0.024, 6);
  addMintSprig(THREE, root, -0.006, 0.152, 0.006);
  addPaperStraw(THREE, root, 0.215, 0.016, 0.014, 0x2f4a3a);
  return root;
}

/**
 * Generates (or loads cached / static) binary .glb URL for any dish & optional variant label.
 */
export async function generateDishGlb(dish: Dish, variantLabel?: string): Promise<string> {
  if (dish.modelSrc?.trim()) {
    return dish.modelSrc.trim();
  }

  // Phase 8 rule: Check /models/<slug>.glb first
  const staticGlb = await probeStaticGlb(dish.slug);
  if (staticGlb) {
    return staticGlb;
  }

  const key = `${dish.id}::${variantLabel || dish.options?.[0]?.label || 'default'}`;
  const cached = glbCache.get(key);
  if (cached) return cached;

  const existing = inFlightCache.get(key);
  if (existing) return existing;

  const task = (async () => {
    const { THREE, GLTFExporter } = await loadThreeLibs();
    const scene = new THREE.Scene();
    const group = buildDishScene(THREE, dish, variantLabel);
    scene.add(group);
    scene.updateMatrixWorld(true);

    // Ensure every mesh uses a single material (clean single-primitive glTF nodes for <model-viewer>)
    scene.traverse((obj: any) => {
      if (obj?.isMesh && Array.isArray(obj.material) && obj.material.length > 0) {
        obj.material = obj.material[0];
        if (obj.geometry && typeof obj.geometry.clearGroups === 'function') {
          obj.geometry.clearGroups();
        }
      }
    });

    const exporter = new GLTFExporter();
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        scene,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(result);
          } else {
            reject(new Error('Expected binary GLB output'));
          }
        },
        (err) => reject(err),
        { binary: true }
      );
    });

    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    glbCache.set(key, url);
    return url;
  })().finally(() => {
    inFlightCache.delete(key);
  });

  inFlightCache.set(key, task);
  return task;
}

/**
 * Inspect real-world metre bounding box dimensions for Self-Test check (w).
 */
export async function inspectDishModelBounds(
  dish: Dish,
  variantLabel?: string
): Promise<{ widthM: number; heightM: number; depthM: number; meshCount: number }> {
  const { THREE } = await loadThreeLibs();
  const group = buildDishScene(THREE, dish, variantLabel);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);
  let meshCount = 0;
  group.traverse((obj: any) => {
    if (obj.isMesh || obj.isInstancedMesh) meshCount++;
  });
  return {
    widthM: Number(size.x.toFixed(3)),
    heightM: Number(size.y.toFixed(3)),
    depthM: Number(size.z.toFixed(3)),
    meshCount,
  };
}
