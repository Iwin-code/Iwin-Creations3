import * as THREE from 'three';
import { MaterialTextureSet } from './textures';
import { LootDescriptor, WeaponId } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isFloor?: boolean;
}

export interface CompoundSite {
  name: string;
  x: number;
  z: number;
  radius: number;
  baseY: number;
}

export interface WorldData {
  worldGroup: THREE.Group;
  colliders: ColliderBox[];
  compounds: CompoundSite[];
  initialLoot: LootDescriptor[];
  blueZoneMesh: THREE.Mesh;
  blueZoneUniforms: {
    uTime: { value: number };
    uColor: { value: THREE.Color };
  };
  grassUniforms: {
    uTime: { value: number };
  };
  waterMesh: THREE.Mesh;
  groundHeightAt: (x: number, z: number) => number;
  surfaceHeightAt: (x: number, z: number, currentY?: number) => number;
  renderMinimapTerrain: (canvas: HTMLCanvasElement) => void;
}

export const WORLD_PLAYABLE_RADIUS = 175;
export const WORLD_TERRAIN_SIZE = 520;

const COMPOUNDS: CompoundSite[] = [
  { name: 'Pochinki Central', x: 0, z: 0, radius: 34, baseY: 4.5 },
  { name: 'Sosnovka Depot', x: -72, z: 68, radius: 30, baseY: 3.4 },
  { name: 'Rozhok Ridge', x: 74, z: -64, radius: 28, baseY: 8.8 },
  { name: 'Georgopol Yards', x: -76, z: -72, radius: 32, baseY: 2.8 },
  { name: 'Mylta Outpost', x: 82, z: 72, radius: 26, baseY: 4.2 },
  { name: 'Watchtower Hill', x: 12, z: -108, radius: 18, baseY: 12.2 },
  { name: 'South Bunker', x: -12, z: 112, radius: 20, baseY: 5.5 },
];

// Deterministic value noise for natural terrain
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let v = 0;
  let amp = 0.55;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * (smoothNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.48;
  }
  return v;
}

export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  // Base rolling hills
  let h =
    5.2 +
    fbm(x * 0.011 + 3.1, z * 0.011 - 1.7) * 8.5 +
    fbm(x * 0.032 - 4.2, z * 0.032 + 2.5) * 2.1;

  // High northern ridge
  if (z < -40) {
    h += Math.min(8, ((-z - 40) / 110) * 6.5);
  }

  // Island coastal slope down into sea beyond 170m
  if (dist > 152) {
    const t = Math.min(1, (dist - 152) / 55);
    const smoothT = t * t * (3 - 2 * t);
    h = THREE.MathUtils.lerp(h, -4.5, smoothT);
  }

  // Smoothly flatten compound pads so buildings sit flush
  for (let i = 0; i < COMPOUNDS.length; i++) {
    const c = COMPOUNDS[i];
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < c.radius + 14) {
      const blend =
        d <= c.radius
          ? 1
          : 1 - THREE.MathUtils.smoothstep(d, c.radius, c.radius + 14);
      h = THREE.MathUtils.lerp(h, c.baseY, blend);
    }
  }

  return h;
}

export function buildBattlegroundWorld(
  textures: MaterialTextureSet,
  isSoftwareGl: boolean
): WorldData {
  const worldGroup = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const initialLoot: LootDescriptor[] = [];
  let nextLootUid = 1;

  const pushLoot = (
    kind: LootDescriptor['kind'],
    x: number,
    y: number,
    z: number,
    opts: Partial<LootDescriptor> = {}
  ) => {
    initialLoot.push({
      uid: nextLootUid++,
      kind,
      label: opts.label || 'Supplies',
      sublabel: opts.sublabel || '',
      x,
      y,
      z,
      ...opts,
    });
  };

  // 1. Atmospheric Sky Dome
  const skyGeo = new THREE.SphereGeometry(420, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#3b6a9c') },
      uMidColor: { value: new THREE.Color('#8cb4cf') },
      uHorizonColor: { value: new THREE.Color('#d9ccb8') },
      uSunDir: { value: new THREE.Vector3(0.65, 0.36, -0.66).normalize() },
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
      varying vec3 vWorldPos;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += vec3(1.0, 0.86, 0.62) * pow(sunAmt, 42.0) * 0.65;
        col += vec3(1.0, 0.94, 0.82) * smoothstep(0.9985, 0.9996, sunAmt) * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  worldGroup.add(skyDome);

  // 2. Terrain Mesh with Vertex Splatting + Grass PBR Texture
  const segs = isSoftwareGl ? 110 : 160;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_TERRAIN_SIZE, WORLD_TERRAIN_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrass = new THREE.Color(0x889962);
  const cLush = new THREE.Color(0x6e824d);
  const cDirt = new THREE.Color(0x968568);
  const cRock = new THREE.Color(0x7d7a72);
  const cSand = new THREE.Color(0xc4b38b);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const hRight = groundHeightAt(x + 1.5, z);
    const hUp = groundHeightAt(x, z + 1.5);
    const slope = Math.hypot(hRight - y, hUp - y) / 1.5;
    const n = smoothNoise(x * 0.06, z * 0.06);

    if (y < 0.8) {
      tmpColor.copy(cSand);
    } else if (slope > 0.45) {
      tmpColor.copy(cRock);
    } else {
      tmpColor.copy(cGrass).lerp(cLush, n);
      if (slope > 0.24) {
        tmpColor.lerp(cDirt, THREE.MathUtils.clamp((slope - 0.24) * 3.5, 0, 0.8));
      }
    }

    // Subtle compound gravel tint
    for (let j = 0; j < COMPOUNDS.length; j++) {
      const c = COMPOUNDS[j];
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.radius * 0.85) {
        tmpColor.lerp(cDirt, 0.45);
      }
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.grassColor,
    bumpMap: textures.grassBump,
    bumpScale: 0.22,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // 3. Coastal Ocean Water Plane
  const waterGeo = new THREE.PlaneGeometry(WORLD_TERRAIN_SIZE + 260, WORLD_TERRAIN_SIZE + 260);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1d4759,
    roughness: 0.16,
    metalness: 0.65,
    transparent: true,
    opacity: 0.92,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -0.35;
  waterMesh.receiveShadow = true;
  worldGroup.add(waterMesh);

  // 4. Road Network connecting compounds (polygonOffset prevents Z-fighting)
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadColor,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const buildRoadStrip = (ax: number, az: number, bx: number, bz: number, width = 5.4) => {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(8, Math.floor(dist / 4));
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const dx = (bx - ax) / dist;
    const dz = (bz - az) / dist;
    const px = -dz * (width * 0.5);
    const pz = dx * (width * 0.5);

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = THREE.MathUtils.lerp(ax, bx, t);
      const cz = THREE.MathUtils.lerp(az, bz, t);
      const yL = groundHeightAt(cx + px, cz + pz) + 0.06;
      const yR = groundHeightAt(cx - px, cz - pz) + 0.06;

      verts.push(cx + px, yL, cz + pz);
      verts.push(cx - px, yR, cz - pz);
      uvs.push(0, t * (dist / 12));
      uvs.push(1, t * (dist / 12));

      if (s < steps) {
        const base = s * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, roadMat);
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
  };

  buildRoadStrip(0, 0, -72, 68);
  buildRoadStrip(0, 0, 74, -64);
  buildRoadStrip(0, 0, -76, -72);
  buildRoadStrip(0, 0, 82, 72);
  buildRoadStrip(-72, 68, -12, 112);

  // Shared Architectural PBR Materials
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concreteColor,
    bumpMap: textures.concreteBump,
    bumpScale: 0.14,
    roughness: 0.85,
    metalness: 0.06,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickColor,
    bumpMap: textures.brickBump,
    bumpScale: 0.16,
    roughness: 0.82,
    metalness: 0.04,
  });
  const roofMetalMat = new THREE.MeshStandardMaterial({
    map: textures.metalColor,
    bumpMap: textures.metalBump,
    bumpScale: 0.12,
    color: 0x6a7069,
    roughness: 0.45,
    metalness: 0.65,
  });
  const woodBeamMat = new THREE.MeshStandardMaterial({
    map: textures.woodColor,
    roughness: 0.78,
    metalness: 0.05,
  });

  const addWorldCollider = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    isFloor = false
  ) => {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minY: cy - h * 0.5,
      maxY: cy + h * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      isFloor,
    });
  };

  // 5. Composite Buildings & Tactical Cover
  // A) Compound House (walkable concrete slab, brick walls with doorways, sloped metal roof, sandbags)
  const buildCompoundHouse = (
    cx: number,
    cz: number,
    rotY: number,
    width = 9.0,
    depth = 7.4,
    wallH = 3.6
  ) => {
    const baseY = groundHeightAt(cx, cz);
    const group = new THREE.Group();
    group.position.set(cx, baseY, cz);
    group.rotation.y = rotY;

    // Foundation slab (extends slightly down so edges never float)
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.6, 0.5, depth + 0.6),
      concreteMat
    );
    slab.position.y = 0.0;
    slab.receiveShadow = true;
    slab.castShadow = true;
    group.add(slab);

    // Helper to place local wall + transform collider into world AABB
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const placePart = (
      lx: number,
      ly: number,
      lz: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      withCollider = true,
      isFloor = false
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(lx, ly, lz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      if (withCollider) {
        const wx = cx + lx * cos + lz * sin;
        const wz = cz - lx * sin + lz * cos;
        const ww = Math.abs(w * cos) + Math.abs(d * sin);
        const wd = Math.abs(w * sin) + Math.abs(d * cos);
        addWorldCollider(wx, baseY + ly, wz, ww, h, wd, isFloor);
      }
      return mesh;
    };

    const t = 0.34; // wall thickness
    const doorW = 1.9;
    const sideSegW = (width - doorW) * 0.5;

    // Front wall with doorway
    placePart(-width * 0.5 + sideSegW * 0.5, 0.25 + wallH * 0.5, depth * 0.5, sideSegW, wallH, t, brickMat);
    placePart(width * 0.5 - sideSegW * 0.5, 0.25 + wallH * 0.5, depth * 0.5, sideSegW, wallH, t, brickMat);
    // Lintel over front door
    placePart(0, 0.25 + wallH - 0.55, depth * 0.5, doorW, 1.1, t, concreteMat, false);

    // Back wall with doorway
    placePart(-width * 0.5 + sideSegW * 0.5, 0.25 + wallH * 0.5, -depth * 0.5, sideSegW, wallH, t, brickMat);
    placePart(width * 0.5 - sideSegW * 0.5, 0.25 + wallH * 0.5, -depth * 0.5, sideSegW, wallH, t, brickMat);
    placePart(0, 0.25 + wallH - 0.55, -depth * 0.5, doorW, 1.1, t, concreteMat, false);

    // Side walls with window cutouts (lower parapet + upper header + corner piers)
    const winDepth = 2.0;
    const pierD = (depth - winDepth) * 0.5;
    [-width * 0.5, width * 0.5].forEach((sx) => {
      placePart(sx, 0.25 + wallH * 0.5, -depth * 0.5 + pierD * 0.5, t, wallH, pierD, brickMat);
      placePart(sx, 0.25 + wallH * 0.5, depth * 0.5 - pierD * 0.5, t, wallH, pierD, brickMat);
      placePart(sx, 0.25 + 0.55, 0, t, 1.1, winDepth, brickMat);
      placePart(sx, 0.25 + wallH - 0.55, 0, t, 1.1, winDepth, concreteMat, false);
    });

    // Interior wooden crate cover
    placePart(-width * 0.25, 0.25 + 0.55, 0.2, 1.1, 1.1, 1.1, woodBeamMat);

    // Pitched corrugated metal roof (2 sloped panels + gable triangles)
    const roofSlopeW = width * 0.56;
    const roofAngle = 0.28;
    const roofY = 0.25 + wallH + 0.55;
    const roofL = new THREE.Mesh(
      new THREE.BoxGeometry(roofSlopeW, 0.16, depth + 1.0),
      roofMetalMat
    );
    roofL.position.set(-width * 0.25, roofY, 0);
    roofL.rotation.z = roofAngle;
    roofL.castShadow = true;
    roofL.receiveShadow = true;

    const roofR = new THREE.Mesh(
      new THREE.BoxGeometry(roofSlopeW, 0.16, depth + 1.0),
      roofMetalMat
    );
    roofR.position.set(width * 0.25, roofY, 0);
    roofR.rotation.z = -roofAngle;
    roofR.castShadow = true;
    roofR.receiveShadow = true;
    group.add(roofL, roofR);

    // Ridge beam
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.22, depth + 1.1),
      woodBeamMat
    );
    ridge.position.set(0, roofY + 0.68, 0);
    group.add(ridge);

    worldGroup.add(group);

    // Interior loot spawn points
    const lootWeapons: WeaponId[] = ['m416', 'ump45', 'kar98k', 's1897', 'p1911'];
    const pickW = lootWeapons[Math.floor(Math.abs(Math.sin(cx * 1.7 + cz) * 100)) % lootWeapons.length];
    pushLoot('weapon', cx, baseY + 0.28, cz, {
      weaponId: pickW,
      label: pickW.toUpperCase(),
      sublabel: 'Primary Firearm',
    });
    pushLoot('ammo', cx + 1.4 * cos, baseY + 0.28, cz - 1.4 * sin, {
      ammoType: pickW === 'kar98k' ? '7.62mm' : pickW === 's1897' ? '12ga' : pickW === 'm416' ? '5.56mm' : '45acp',
      amount: 30,
      label: pickW === 'kar98k' ? '7.62mm (30)' : pickW === 's1897' ? '12ga (15)' : pickW === 'm416' ? '5.56mm (30)' : '.45 ACP (30)',
      sublabel: 'Ammunition',
    });
  };

  // B) Shipping Container (Composite corrugated steel + corner castings + door bars)
  const buildShippingContainer = (
    cx: number,
    cz: number,
    rotY: number,
    colorHex: number,
    openEnd = false
  ) => {
    const baseY = groundHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    g.rotation.y = rotY;

    const w = 2.6;
    const h = 2.7;
    const d = 6.2;

    const mat = new THREE.MeshStandardMaterial({
      map: textures.metalColor,
      bumpMap: textures.metalBump,
      bumpScale: 0.14,
      color: colorHex,
      roughness: 0.5,
      metalness: 0.62,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x202325,
      roughness: 0.4,
      metalness: 0.8,
    });

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const addBox = (lx: number, ly: number, lz: number, bw: number, bh: number, bd: number, boxMat: THREE.Material, collide = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), boxMat);
      m.position.set(lx, ly, lz);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      if (collide) {
        const wx = cx + lx * cos + lz * sin;
        const wz = cz - lx * sin + lz * cos;
        const ww = Math.abs(bw * cos) + Math.abs(bd * sin);
        const wd = Math.abs(bw * sin) + Math.abs(bd * cos);
        addWorldCollider(wx, baseY + ly, wz, ww, bh, wd);
      }
    };

    if (openEnd) {
      // Floor, roof, 2 side walls, 1 back wall
      addBox(0, 0.08, 0, w, 0.16, d, trimMat, false);
      addBox(0, h, 0, w, 0.14, d, mat, false);
      addBox(-w * 0.5 + 0.08, h * 0.5, 0, 0.16, h, d, mat, true);
      addBox(w * 0.5 - 0.08, h * 0.5, 0, 0.16, h, d, mat, true);
      addBox(0, h * 0.5, -d * 0.5 + 0.08, w, h, 0.16, mat, true);
      pushLoot('vest', cx, baseY + 0.18, cz, {
        tier: 2,
        label: 'Police Vest (Lv.2)',
        sublabel: 'Body Armor',
      });
    } else {
      addBox(0, h * 0.5, 0, w, h, d, mat, true);
    }

    // Steel corner frame posts
    [-w * 0.48, w * 0.48].forEach((px) => {
      [-d * 0.48, d * 0.48].forEach((pz) => {
        addBox(px, h * 0.5, pz, 0.18, h + 0.06, 0.18, trimMat, false);
      });
    });

    worldGroup.add(g);
  };

  // C) Guard Watchtower (Stilts, accessible ramp, sandbag parapet, canopy roof)
  const buildWatchtower = (cx: number, cz: number) => {
    const baseY = groundHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3b403c,
      roughness: 0.48,
      metalness: 0.72,
    });

    // 4 Support pillars
    [
      [-1.7, -1.7],
      [1.7, -1.7],
      [-1.7, 1.7],
      [1.7, 1.7],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.2, 0.24), steelMat);
      post.position.set(px, 3.1, pz);
      post.castShadow = true;
      g.add(post);
    });

    // Deck platform at y=3.6
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.24, 4.0), woodBeamMat);
    deck.position.y = 3.6;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    addWorldCollider(cx, baseY + 3.6, cz, 4.0, 0.24, 4.0, true);

    // Waist-high cover parapet
    [
      [0, 1.9, 3.8, 0.2],
      [0, -1.9, 3.8, 0.2],
      [-1.9, 0, 0.2, 3.8],
      [1.9, 0, 0.2, 3.8],
    ].forEach(([px, pz, w, d]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, d), concreteMat);
      wall.position.set(px, 4.18, pz);
      wall.castShadow = true;
      g.add(wall);
    });

    // Roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.1, 4), roofMetalMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 6.65;
    roof.castShadow = true;
    g.add(roof);

    // Loot on ground underneath tower
    pushLoot('helmet', cx, baseY + 0.05, cz, {
      tier: 2,
      label: 'Military Helmet (Lv.2)',
      sublabel: 'Head Protection',
    });

    worldGroup.add(g);
  };

  // D) Military UAZ Jeep (10-part composite static tactical cover)
  const buildMilitaryJeep = (cx: number, cz: number, rotY: number) => {
    const baseY = groundHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    g.rotation.y = rotY;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x454f38,
      roughness: 0.48,
      metalness: 0.45,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x1b1c1e,
      roughness: 0.85,
      metalness: 0.06,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x4b5142,
      roughness: 0.4,
      metalness: 0.72,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b525e,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    const canvasMat = new THREE.MeshStandardMaterial({
      color: 0x5c5b43,
      roughness: 0.9,
      metalness: 0.03,
    });

    // Lower hull + hood
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.78, 4.15), bodyMat);
    chassis.position.y = 0.75;
    g.add(chassis);

    // Canvas roof cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.82, 2.35), canvasMat);
    cab.position.set(0, 1.52, 0.65);
    g.add(cab);

    // Slanted windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.64, 0.12), glassMat);
    windshield.position.set(0, 1.4, -0.58);
    windshield.rotation.x = -0.3;
    g.add(windshield);

    // Bumpers
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 0.22), tireMat);
    bumper.position.set(0, 0.48, -2.14);
    g.add(bumper);

    // 4 wheels + spare tire
    const wheelCoords: [number, number, number][] = [
      [-0.96, 0.42, -1.35],
      [0.96, 0.42, -1.35],
      [-0.96, 0.42, 1.35],
      [0.96, 0.42, 1.35],
    ];
    wheelCoords.forEach(([wx, wy, wz]) => {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, wy, wz);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10), rimMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, wy, wz);
      g.add(tire, rim);
    });

    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14), tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 0.95, 2.15);
    g.add(spare);

    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    worldGroup.add(g);

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const ww = Math.abs(1.95 * cos) + Math.abs(4.2 * sin);
    const wd = Math.abs(1.95 * sin) + Math.abs(4.2 * cos);
    addWorldCollider(cx, baseY + 0.95, cz, ww, 1.9, wd);
  };

  // E) Sandbag / Concrete Cover Barriers
  const buildCoverBarrier = (cx: number, cz: number, rotY: number) => {
    const baseY = groundHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    g.rotation.y = rotY;

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 0.65), concreteMat);
    base.position.y = 0.575;
    base.castShadow = true;
    base.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.2, 0.42), concreteMat);
    cap.position.y = 1.22;
    cap.castShadow = true;
    g.add(base, cap);
    worldGroup.add(g);

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const ww = Math.abs(3.2 * cos) + Math.abs(0.65 * sin);
    const wd = Math.abs(3.2 * sin) + Math.abs(0.65 * cos);
    addWorldCollider(cx, baseY + 0.65, cz, ww, 1.35, wd);
  };

  // Populate Compounds
  // 1. Pochinki Central
  buildCompoundHouse(-12, -10, 0.1);
  buildCompoundHouse(14, -8, Math.PI * 0.5);
  buildCompoundHouse(-10, 14, -0.2);
  buildCompoundHouse(15, 13, Math.PI);
  buildMilitaryJeep(0, 2, 0.45);
  buildCoverBarrier(0, -18, 0.1);
  buildCoverBarrier(-22, 2, Math.PI * 0.48);

  // 2. Sosnovka Depot
  buildCompoundHouse(-78, 56, 0.2, 10, 8);
  buildShippingContainer(-62, 68, 0.1, 0x8a3a2f, true);
  buildShippingContainer(-62, 74, 0.1, 0x315266, false);
  buildShippingContainer(-74, 82, Math.PI * 0.5, 0x4b5d3f, true);
  buildMilitaryJeep(-85, 76, 1.1);
  buildCoverBarrier(-56, 58, -0.6);

  // 3. Rozhok Ridge
  buildCompoundHouse(66, -70, 0.3);
  buildCompoundHouse(84, -56, -1.2);
  buildWatchtower(74, -50);
  buildCoverBarrier(62, -52, 0.7);
  buildMilitaryJeep(82, -74, -0.5);

  // 4. Georgopol Yards
  buildShippingContainer(-84, -64, 0, 0x8a3a2f, true);
  buildShippingContainer(-78, -64, 0, 0x315266, false);
  buildShippingContainer(-70, -80, Math.PI * 0.5, 0x4b5d3f, true);
  buildCompoundHouse(-62, -62, -0.4);
  buildCoverBarrier(-84, -82, 0.4);

  // 5. Mylta Outpost
  buildCompoundHouse(86, 64, 0.8);
  buildCompoundHouse(74, 80, -0.5);
  buildShippingContainer(92, 82, 0.2, 0x4b5d3f, true);
  buildMilitaryJeep(72, 62, 0.2);

  // 6. Watchtower Hill & South Bunker
  buildWatchtower(12, -108);
  buildCoverBarrier(6, -102, 0.5);
  buildCoverBarrier(18, -102, -0.5);

  buildCompoundHouse(-12, 112, 0.0, 10.5, 8.2);
  buildCoverBarrier(-12, 101, 0);
  buildCoverBarrier(-2, 114, Math.PI * 0.5);

  // Scatter extra field loot (medkits, energy drinks, scopes, vests, helmets) across compounds
  const extraLootSpots: Array<[number, number, LootDescriptor['kind'], Partial<LootDescriptor>]> = [
    [2, 5, 'medkit', { label: 'First Aid Kit', sublabel: 'Restores 75 HP' }],
    [-6, -4, 'helmet', { tier: 1, label: 'Motorcycle Helmet (Lv.1)', sublabel: 'Head Armor' }],
    [9, 4, 'scope', { scopeType: '4x', label: '4x ACOG Scope', sublabel: 'Optic Attachment' }],
    [-70, 62, 'medkit', { label: 'First Aid Kit', sublabel: 'Restores 75 HP' }],
    [-66, 72, 'energy', { label: 'Energy Drink', sublabel: '+40 Boost' }],
    [76, -64, 'weapon', { weaponId: 'kar98k', label: 'Kar98k', sublabel: '7.62mm Bolt Rifle' }],
    [72, -60, 'ammo', { ammoType: '7.62mm', amount: 25, label: '7.62mm (25)', sublabel: 'Ammunition' }],
    [-74, -70, 'weapon', { weaponId: 'm416', label: 'M416', sublabel: '5.56mm Rifle' }],
    [-72, -74, 'energy', { label: 'Energy Drink', sublabel: '+40 Boost' }],
    [80, 72, 'helmet', { tier: 2, label: 'Military Helmet (Lv.2)', sublabel: 'Head Armor' }],
    [84, 70, 'medkit', { label: 'First Aid Kit', sublabel: 'Restores 75 HP' }],
    [12, -106, 'scope', { scopeType: '4x', label: '4x ACOG Scope', sublabel: 'Optic Attachment' }],
    [-10, 108, 'vest', { tier: 2, label: 'Police Vest (Lv.2)', sublabel: 'Body Armor' }],
    [-14, 110, 'weapon', { weaponId: 'm416', label: 'M416', sublabel: '5.56mm Rifle' }],
    [40, 26, 'medkit', { label: 'First Aid Kit', sublabel: 'Restores 75 HP' }],
    [-38, -28, 'energy', { label: 'Energy Drink', sublabel: '+40 Boost' }],
  ];
  extraLootSpots.forEach(([lx, lz, kind, opts]) => {
    pushLoot(kind, lx, groundHeightAt(lx, lz) + 0.05, lz, opts);
  });

  // 6. Instanced Pine Trees (Trunk + 3-tier Needle Canopy) & Boulders
  const treeCount = 240;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 4.4, 7);
  trunkGeo.translate(0, 2.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.barkColor,
    roughness: 0.92,
    metalness: 0.02,
  });

  const canopy1Geo = new THREE.ConeGeometry(2.1, 3.6, 8);
  canopy1Geo.translate(0, 4.3, 0);
  const canopy2Geo = new THREE.ConeGeometry(1.65, 3.2, 8);
  canopy2Geo.translate(0, 6.2, 0);
  const canopy3Geo = new THREE.ConeGeometry(1.1, 2.6, 8);
  canopy3Geo.translate(0, 7.9, 0);

  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const c1Inst = new THREE.InstancedMesh(canopy1Geo, canopyMat, treeCount);
  const c2Inst = new THREE.InstancedMesh(canopy2Geo, canopyMat, treeCount);
  const c3Inst = new THREE.InstancedMesh(canopy3Geo, canopyMat, treeCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  c1Inst.castShadow = true;
  c2Inst.castShadow = true;
  c3Inst.castShadow = true;

  const dummy = new THREE.Object3D();
  const cTemp = new THREE.Color();
  let placedTrees = 0;
  let attempt = 0;

  while (placedTrees < treeCount && attempt < 3000) {
    attempt++;
    const ang = hash2(attempt, 11) * Math.PI * 2;
    const rad = 22 + Math.sqrt(hash2(attempt, 23)) * 155;
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    const ty = groundHeightAt(tx, tz);
    if (ty < 1.0) continue;

    // Keep clear of compound pads
    let nearCompound = false;
    for (let j = 0; j < COMPOUNDS.length; j++) {
      if (Math.hypot(tx - COMPOUNDS[j].x, tz - COMPOUNDS[j].z) < COMPOUNDS[j].radius + 4) {
        nearCompound = true;
        break;
      }
    }
    if (nearCompound) continue;

    const sc = 0.85 + hash2(attempt, 37) * 0.4;
    dummy.position.set(tx, ty - 0.15, tz);
    dummy.rotation.set(0, hash2(attempt, 53) * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(placedTrees, dummy.matrix);
    c1Inst.setMatrixAt(placedTrees, dummy.matrix);
    c2Inst.setMatrixAt(placedTrees, dummy.matrix);
    c3Inst.setMatrixAt(placedTrees, dummy.matrix);

    const shade = 0.78 + hash2(attempt, 71) * 0.34;
    cTemp.setRGB(0.18 * shade, 0.31 * shade, 0.15 * shade);
    c1Inst.setColorAt(placedTrees, cTemp);
    c2Inst.setColorAt(placedTrees, cTemp);
    c3Inst.setColorAt(placedTrees, cTemp);

    // Trunk collision cylinder approximated as narrow AABB
    addWorldCollider(tx, ty + 1.8, tz, 0.75 * sc, 3.6, 0.75 * sc);
    placedTrees++;
  }

  trunkInst.count = placedTrees;
  c1Inst.count = placedTrees;
  c2Inst.count = placedTrees;
  c3Inst.count = placedTrees;
  trunkInst.instanceMatrix.needsUpdate = true;
  c1Inst.instanceMatrix.needsUpdate = true;
  c2Inst.instanceMatrix.needsUpdate = true;
  c3Inst.instanceMatrix.needsUpdate = true;
  if (c1Inst.instanceColor) c1Inst.instanceColor.needsUpdate = true;
  if (c2Inst.instanceColor) c2Inst.instanceColor.needsUpdate = true;
  if (c3Inst.instanceColor) c3Inst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  c1Inst.computeBoundingSphere();
  c2Inst.computeBoundingSphere();
  c3Inst.computeBoundingSphere();
  worldGroup.add(trunkInst, c1Inst, c2Inst, c3Inst);

  // 7. Instanced Tactical Cover Boulders
  const rockCount = 135;
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 1);
  const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 0.82 + 0.32 * hash2(Math.round(vx * 10), Math.round(vz * 10 + vy * 7));
    rPos.setXYZ(i, vx * n, vy * (0.7 + n * 0.25), vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: textures.concreteBump,
    bumpScale: 0.2,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  let placedRocks = 0;
  for (let i = 0; i < rockCount * 3 && placedRocks < rockCount; i++) {
    const ang = hash2(i + 500, 17) * Math.PI * 2;
    const rad = 16 + hash2(i + 500, 29) * 160;
    const rx = Math.cos(ang) * rad;
    const rz = Math.sin(ang) * rad;
    const ry = groundHeightAt(rx, rz);
    if (ry < 0.6) continue;

    let nearCompound = false;
    for (let j = 0; j < COMPOUNDS.length; j++) {
      if (Math.hypot(rx - COMPOUNDS[j].x, rz - COMPOUNDS[j].z) < COMPOUNDS[j].radius * 0.72) {
        nearCompound = true;
        break;
      }
    }
    if (nearCompound) continue;

    const sx = 0.85 + hash2(i, 91) * 1.35;
    const sy = 0.7 + hash2(i, 97) * 0.9;
    const sz = 0.85 + hash2(i, 103) * 1.35;
    dummy.position.set(rx, ry + sy * 0.22, rz);
    dummy.rotation.set(hash2(i, 3) * 0.3, hash2(i, 5) * Math.PI * 2, hash2(i, 7) * 0.3);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);

    const gTone = 0.42 + hash2(i, 113) * 0.2;
    cTemp.setRGB(gTone, gTone * 0.98, gTone * 0.92);
    rockInst.setColorAt(placedRocks, cTemp);

    addWorldCollider(rx, ry + sy * 0.45, rz, sx * 1.55, sy * 1.4, sz * 1.55);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  worldGroup.add(rockInst);

  // 8. Instanced Wind-Swaying Wild Grass Tufts (Extended PBR onBeforeCompile)
  const grassUniforms = { uTime: { value: 0 } };
  const grassCount = isSoftwareGl ? 1400 : 3200;
  const bladeGeo = new THREE.PlaneGeometry(0.42, 0.58, 1, 2);
  bladeGeo.translate(0, 0.29, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float sway = sin(uTime * 2.1 + instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.25) * 0.14;
        transformed.x += sway * (position.y / 0.58);
        `
      );
  };

  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  grassInst.receiveShadow = true;
  let placedGrass = 0;
  for (let i = 0; i < grassCount * 2 && placedGrass < grassCount; i++) {
    const ang = hash2(i + 2000, 19) * Math.PI * 2;
    const rad = Math.sqrt(hash2(i + 2000, 41)) * 155;
    const gx = Math.cos(ang) * rad;
    const gz = Math.sin(ang) * rad;
    const gy = groundHeightAt(gx, gz);
    if (gy < 1.2) continue;

    dummy.position.set(gx, gy - 0.04, gz);
    dummy.rotation.set(0, hash2(i, 61) * Math.PI, 0);
    const sc = 0.75 + hash2(i, 79) * 0.75;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass, dummy.matrix);

    const gVar = 0.75 + hash2(i, 83) * 0.45;
    cTemp.setRGB(0.32 * gVar, 0.41 * gVar, 0.18 * gVar);
    grassInst.setColorAt(placedGrass, cTemp);
    placedGrass++;
  }
  grassInst.count = placedGrass;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  worldGroup.add(grassInst);

  // 9. Glowing Shrinking Blue Zone Wall
  const blueZoneUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0x2890ff) },
  };
  const zoneGeo = new THREE.CylinderGeometry(1, 1, 160, 64, 1, true);
  const zoneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: blueZoneUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColor;
      void main() {
        float wave = sin(vUv.y * 42.0 - uTime * 3.0) * 0.5 + 0.5;
        float grid = abs(sin(vUv.x * 140.0));
        float alpha = (0.18 + 0.14 * wave + 0.08 * smoothstep(0.92, 1.0, grid)) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
        gl_FragColor = vec4(uColor * (1.0 + wave * 0.45), alpha);
      }
    `,
  });
  const blueZoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
  blueZoneMesh.position.y = 40;
  worldGroup.add(blueZoneMesh);

  // Surface height query including elevated walkable floors (house slabs, watchtower decks)
  const surfaceHeightAt = (x: number, z: number, currentY?: number): number => {
    let h = groundHeightAt(x, z);
    const refY = currentY !== undefined ? currentY + 0.8 : 999;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.isFloor) continue;
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
        if (c.maxY <= refY && c.maxY > h) {
          h = c.maxY;
        }
      }
    }
    return h;
  };

  // Pre-render crisp topographic tactical minimap terrain canvas
  const renderMinimapTerrain = (canvas: HTMLCanvasElement) => {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(w, h);
    const span = WORLD_PLAYABLE_RADIUS * 2.15;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const wx = ((px / w) - 0.5) * span;
        const wz = ((py / h) - 0.5) * span;
        const elev = groundHeightAt(wx, wz);
        const idx = (py * w + px) * 4;
        if (elev < 0.0) {
          img.data[idx] = 28;
          img.data[idx + 1] = 58;
          img.data[idx + 2] = 74;
          img.data[idx + 3] = 255;
        } else {
          const shade = Math.min(1, Math.max(0, (elev + 1) / 17));
          img.data[idx] = Math.floor(58 + shade * 48);
          img.data[idx + 1] = Math.floor(72 + shade * 46);
          img.data[idx + 2] = Math.floor(46 + shade * 30);
          img.data[idx + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // Draw roads on minimap
    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx / span) + 0.5) * w,
      ((wz / span) + 0.5) * h,
    ];
    ctx.strokeStyle = 'rgba(195, 182, 154, 0.55)';
    ctx.lineWidth = 2.5;
    const roadPairs: Array<[number, number, number, number]> = [
      [0, 0, -72, 68],
      [0, 0, 74, -64],
      [0, 0, -76, -72],
      [0, 0, 82, 72],
      [-72, 68, -12, 112],
    ];
    roadPairs.forEach(([x1, z1, x2, z2]) => {
      const [p1x, p1y] = toPx(x1, z1);
      const [p2x, p2y] = toPx(x2, z2);
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.stroke();
    });

    // Draw compound building squares
    ctx.fillStyle = 'rgba(220, 212, 196, 0.72)';
    COMPOUNDS.forEach((c) => {
      const [cx, cy] = toPx(c.x, c.z);
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
    });
  };

  return {
    worldGroup,
    colliders,
    compounds: COMPOUNDS,
    initialLoot,
    blueZoneMesh,
    blueZoneUniforms,
    grassUniforms,
    waterMesh,
    groundHeightAt,
    surfaceHeightAt,
    renderMinimapTerrain,
  };
}
