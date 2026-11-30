import * as THREE from 'three';

export interface MaterialTextureSet {
  grassColor: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  concreteColor: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  brickColor: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  metalColor: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  roadColor: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  barkColor: THREE.CanvasTexture;
  camoColor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): MaterialTextureSet {
  const texturesToDispose: THREE.Texture[] = [];

  // 1. Grass & Soil Detail Texture + Bump
  const [grassC, grassCtx] = makeCanvas(512);
  const [grassBC, grassBCtx] = makeCanvas(512);
  const rGrass = seededRand(101);
  grassCtx.fillStyle = '#5c6b3d';
  grassCtx.fillRect(0, 0, 512, 512);
  grassBCtx.fillStyle = '#707070';
  grassBCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4800; i++) {
    const x = rGrass() * 512;
    const y = rGrass() * 512;
    const len = 5 + rGrass() * 14;
    const ang = (rGrass() - 0.5) * 0.8;
    const shade = rGrass();
    grassCtx.strokeStyle =
      shade < 0.3
        ? 'rgba(72, 86, 42, 0.55)'
        : shade < 0.72
          ? 'rgba(104, 118, 62, 0.5)'
          : 'rgba(132, 134, 72, 0.45)';
    grassCtx.lineWidth = 1.2 + rGrass() * 1.4;
    grassCtx.beginPath();
    grassCtx.moveTo(x, y);
    grassCtx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    grassCtx.stroke();

    const bVal = Math.floor(110 + rGrass() * 110);
    grassBCtx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
    grassBCtx.lineWidth = 1.5;
    grassBCtx.beginPath();
    grassBCtx.moveTo(x, y);
    grassBCtx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    grassBCtx.stroke();
  }
  // Soil pebbles
  for (let i = 0; i < 350; i++) {
    const x = rGrass() * 512;
    const y = rGrass() * 512;
    const rad = 1.5 + rGrass() * 4;
    grassCtx.fillStyle = rGrass() > 0.5 ? 'rgba(92,78,56,0.35)' : 'rgba(65,58,42,0.35)';
    grassCtx.beginPath();
    grassCtx.arc(x, y, rad, 0, Math.PI * 2);
    grassCtx.fill();
  }

  const grassColor = finalizeTexture(grassC, true, 48, 48, maxAniso);
  const grassBump = finalizeTexture(grassBC, false, 48, 48, maxAniso);
  texturesToDispose.push(grassColor, grassBump);

  // 2. Weathered Concrete + Bump
  const [concC, concCtx] = makeCanvas(512);
  const [concBC, concBCtx] = makeCanvas(512);
  const rConc = seededRand(202);
  concCtx.fillStyle = '#8b8d87';
  concCtx.fillRect(0, 0, 512, 512);
  concBCtx.fillStyle = '#808080';
  concBCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6000; i++) {
    const x = rConc() * 512;
    const y = rConc() * 512;
    const s = 1 + rConc() * 5;
    const v = Math.floor(115 + rConc() * 45);
    concCtx.fillStyle = `rgba(${v},${v + 1},${v - 3},0.32)`;
    concCtx.fillRect(x, y, s, s);
    const bv = Math.floor(95 + rConc() * 65);
    concBCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    concBCtx.fillRect(x, y, s, s);
  }
  // Formwork seams & weathered streaks
  concCtx.strokeStyle = 'rgba(48,50,46,0.38)';
  concCtx.lineWidth = 2;
  concBCtx.strokeStyle = 'rgba(30,30,30,0.6)';
  concBCtx.lineWidth = 2;
  for (let y = 128; y < 512; y += 128) {
    concCtx.beginPath();
    concCtx.moveTo(0, y);
    concCtx.lineTo(512, y);
    concCtx.stroke();
    concBCtx.beginPath();
    concBCtx.moveTo(0, y);
    concBCtx.lineTo(512, y);
    concBCtx.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const x = rConc() * 512;
    const y = rConc() * 512;
    const h = 40 + rConc() * 120;
    const grad = concCtx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(42,44,38,0.28)');
    grad.addColorStop(1, 'rgba(42,44,38,0)');
    concCtx.fillStyle = grad;
    concCtx.fillRect(x, y, 6 + rConc() * 14, h);
  }
  const concreteColor = finalizeTexture(concC, true, 2, 2, maxAniso);
  const concreteBump = finalizeTexture(concBC, false, 2, 2, maxAniso);
  texturesToDispose.push(concreteColor, concreteBump);

  // 3. Weathered Brick + Mortar Bump
  const [brickC, brickCtx] = makeCanvas(512);
  const [brickBC, brickBCtx] = makeCanvas(512);
  const rBrick = seededRand(303);
  brickCtx.fillStyle = '#7e7971'; // mortar
  brickCtx.fillRect(0, 0, 512, 512);
  brickBCtx.fillStyle = '#383838'; // recessed mortar
  brickBCtx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 8;
  const bw = 512 / cols;
  const bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset + 3;
      const by = r * bh + 3;
      const w = bw - 6;
      const h = bh - 6;
      const tone = rBrick();
      const rr = Math.floor(118 + tone * 38);
      const gg = Math.floor(62 + tone * 24);
      const bb = Math.floor(48 + tone * 18);
      brickCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
      brickCtx.fillRect(bx, by, w, h);

      const bv = Math.floor(170 + tone * 60);
      brickBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      brickBCtx.fillRect(bx, by, w, h);
    }
  }
  // Grime speckles
  for (let i = 0; i < 2000; i++) {
    brickCtx.fillStyle = rBrick() > 0.5 ? 'rgba(30,25,22,0.18)' : 'rgba(210,195,180,0.1)';
    brickCtx.fillRect(rBrick() * 512, rBrick() * 512, 3, 3);
  }
  const brickColor = finalizeTexture(brickC, true, 2, 2, maxAniso);
  const brickBump = finalizeTexture(brickBC, false, 2, 2, maxAniso);
  texturesToDispose.push(brickColor, brickBump);

  // 4. Corrugated Industrial Metal + Bump
  const [metalC, metalCtx] = makeCanvas(512);
  const [metalBC, metalBCtx] = makeCanvas(512);
  const rMetal = seededRand(404);
  for (let x = 0; x < 512; x++) {
    const wave = Math.sin((x / 512) * Math.PI * 2 * 16) * 0.5 + 0.5;
    const base = Math.floor(85 + wave * 38);
    metalCtx.fillStyle = `rgb(${base - 6},${base + 2},${base - 8})`;
    metalCtx.fillRect(x, 0, 1, 512);
    const bVal = Math.floor(70 + wave * 155);
    metalBCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    metalBCtx.fillRect(x, 0, 1, 512);
  }
  // Rust & scratches
  for (let i = 0; i < 160; i++) {
    const x = rMetal() * 512;
    const y = rMetal() * 512;
    metalCtx.fillStyle = rMetal() > 0.45 ? 'rgba(110,60,34,0.28)' : 'rgba(180,190,188,0.18)';
    metalCtx.fillRect(x, y, 2 + rMetal() * 8, 8 + rMetal() * 35);
  }
  const metalColor = finalizeTexture(metalC, true, 2, 1, maxAniso);
  const metalBump = finalizeTexture(metalBC, false, 2, 1, maxAniso);
  texturesToDispose.push(metalColor, metalBump);

  // 5. Asphalt / Dirt Road Texture
  const [roadC, roadCtx] = makeCanvas(512);
  const rRoad = seededRand(505);
  roadCtx.fillStyle = '#4e4b45';
  roadCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7000; i++) {
    const v = Math.floor(55 + rRoad() * 48);
    roadCtx.fillStyle = `rgba(${v + 4},${v},${v - 4},0.42)`;
    roadCtx.fillRect(rRoad() * 512, rRoad() * 512, 2.5, 2.5);
  }
  // Subtle tire tracks
  roadCtx.fillStyle = 'rgba(34,32,30,0.28)';
  roadCtx.fillRect(110, 0, 52, 512);
  roadCtx.fillRect(350, 0, 52, 512);
  const roadColor = finalizeTexture(roadC, true, 1, 20, maxAniso);
  texturesToDispose.push(roadColor);

  // 6. Weathered Wood Planks
  const [woodC, woodCtx] = makeCanvas(256);
  const rWood = seededRand(606);
  woodCtx.fillStyle = '#7b5b3c';
  woodCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 4; p++) {
    const y0 = p * 64;
    woodCtx.fillStyle = `rgb(${112 + Math.floor(rWood() * 20)},${82 + Math.floor(rWood() * 14)},${54 + Math.floor(rWood() * 10)})`;
    woodCtx.fillRect(0, y0 + 2, 256, 60);
    woodCtx.fillStyle = 'rgba(32,20,10,0.55)';
    woodCtx.fillRect(0, y0, 256, 3);
    for (let g = 0; g < 35; g++) {
      woodCtx.fillStyle = 'rgba(46,30,16,0.22)';
      woodCtx.fillRect(0, y0 + 4 + rWood() * 54, 256, 1.2);
    }
  }
  const woodColor = finalizeTexture(woodC, true, 1, 1, maxAniso);
  texturesToDispose.push(woodColor);

  // 7. Pine Bark
  const [barkC, barkCtx] = makeCanvas(256);
  const rBark = seededRand(707);
  barkCtx.fillStyle = '#4a382b';
  barkCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = rBark() * 256;
    const y = rBark() * 256;
    const tone = rBark();
    barkCtx.fillStyle = tone > 0.5 ? 'rgba(92,70,54,0.45)' : 'rgba(34,24,18,0.55)';
    barkCtx.fillRect(x, y, 2 + rBark() * 5, 14 + rBark() * 34);
  }
  const barkColor = finalizeTexture(barkC, true, 1, 3, maxAniso);
  texturesToDispose.push(barkColor);

  // 8. Military Camo Fabric
  const [camoC, camoCtx] = makeCanvas(256);
  const rCamo = seededRand(808);
  camoCtx.fillStyle = '#4b533b';
  camoCtx.fillRect(0, 0, 256, 256);
  const camoColors = ['#353c2b', '#676449', '#2b2e26', '#7b7355'];
  for (let i = 0; i < 110; i++) {
    camoCtx.fillStyle = camoColors[Math.floor(rCamo() * camoColors.length)];
    camoCtx.beginPath();
    const cx = rCamo() * 256;
    const cy = rCamo() * 256;
    camoCtx.ellipse(
      cx,
      cy,
      10 + rCamo() * 26,
      8 + rCamo() * 18,
      rCamo() * Math.PI,
      0,
      Math.PI * 2
    );
    camoCtx.fill();
  }
  const camoColor = finalizeTexture(camoC, true, 2, 2, maxAniso);
  texturesToDispose.push(camoColor);

  // 9. Soft Contact Shadow
  const [shadC, shadCtx] = makeCanvas(128);
  const gradS = shadCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  gradS.addColorStop(0, 'rgba(8, 10, 8, 0.72)');
  gradS.addColorStop(0.55, 'rgba(8, 10, 8, 0.34)');
  gradS.addColorStop(1, 'rgba(8, 10, 8, 0)');
  shadCtx.fillStyle = gradS;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;
  texturesToDispose.push(contactShadow);

  // 10. Soft Smoke / Dust Particle Sprite
  const [smokeC, smokeCtx] = makeCanvas(128);
  const gradSm = smokeCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  gradSm.addColorStop(0, 'rgba(255,255,255,0.92)');
  gradSm.addColorStop(0.45, 'rgba(235,235,235,0.48)');
  gradSm.addColorStop(1, 'rgba(220,220,220,0)');
  smokeCtx.fillStyle = gradSm;
  smokeCtx.fillRect(0, 0, 128, 128);
  const smokeSprite = new THREE.CanvasTexture(smokeC);
  smokeSprite.colorSpace = THREE.SRGBColorSpace;
  smokeSprite.needsUpdate = true;
  texturesToDispose.push(smokeSprite);

  return {
    grassColor,
    grassBump,
    concreteColor,
    concreteBump,
    brickColor,
    brickBump,
    metalColor,
    metalBump,
    roadColor,
    woodColor,
    barkColor,
    camoColor,
    contactShadow,
    smokeSprite,
    dispose: () => {
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}
