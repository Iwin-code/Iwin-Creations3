import * as THREE from 'three';
import { MaterialTextureSet } from './textures';
import { LootDescriptor, WeaponId } from './types';

export interface SoldierRig {
  root: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponMount: THREE.Group;
  vestMesh: THREE.Mesh;
  helmet1: THREE.Group;
  helmet2: THREE.Group;
  helmet3: THREE.Group;
  backpack: THREE.Group;
  parachute: THREE.Group;
  muzzleFlash: THREE.Mesh;
  hitMeshes: THREE.Mesh[];
  setArmor: (helmetLv: 0 | 1 | 2 | 3, vestLv: 0 | 1 | 2 | 3) => void;
  setWeapon: (weaponId: WeaponId | null) => void;
}

const weaponMaterialsCache: {
  gunmetal?: THREE.MeshStandardMaterial;
  bluedSteel?: THREE.MeshStandardMaterial;
  polymer?: THREE.MeshStandardMaterial;
  oliveChassis?: THREE.MeshStandardMaterial;
  wood?: THREE.MeshStandardMaterial;
  opticLens?: THREE.MeshPhysicalMaterial;
  reticleGlow?: THREE.MeshBasicMaterial;
} = {};

function getWeaponMaterials(textures: MaterialTextureSet) {
  if (!weaponMaterialsCache.gunmetal) {
    weaponMaterialsCache.gunmetal = new THREE.MeshStandardMaterial({
      color: 0x2b2f33,
      metalness: 0.85,
      roughness: 0.28,
    });
    weaponMaterialsCache.bluedSteel = new THREE.MeshStandardMaterial({
      color: 0x1b1f24,
      metalness: 0.92,
      roughness: 0.2,
    });
    weaponMaterialsCache.polymer = new THREE.MeshStandardMaterial({
      color: 0x242628,
      metalness: 0.12,
      roughness: 0.68,
    });
    weaponMaterialsCache.oliveChassis = new THREE.MeshStandardMaterial({
      color: 0x4b533b,
      metalness: 0.18,
      roughness: 0.56,
    });
    weaponMaterialsCache.wood = new THREE.MeshStandardMaterial({
      map: textures.woodColor,
      color: 0x8f613c,
      metalness: 0.04,
      roughness: 0.66,
    });
    weaponMaterialsCache.opticLens = new THREE.MeshPhysicalMaterial({
      color: 0x1e4c6b,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    weaponMaterialsCache.reticleGlow = new THREE.MeshBasicMaterial({
      color: 0xff3b2f,
    });
  }
  return weaponMaterialsCache as Required<typeof weaponMaterialsCache>;
}

export function createWeaponMesh(
  weaponId: WeaponId,
  textures: MaterialTextureSet
): THREE.Group {
  const m = getWeaponMaterials(textures);
  const g = new THREE.Group();

  if (weaponId === 'm416') {
    // Upper/lower receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.075, 0.28), m.gunmetal);
    receiver.position.set(0, 0.02, 0);
    g.add(receiver);

    // Rail handguard
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.058, 0.26), m.polymer);
    handguard.position.set(0, 0.026, -0.25);
    g.add(handguard);

    // Top Picatinny rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.48), m.bluedSteel);
    rail.position.set(0, 0.064, -0.11);
    g.add(rail);

    // Barrel + flash hider
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.012, 0.24, 10),
      m.bluedSteel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.46);
    g.add(barrel);

    const muzzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.015, 0.05, 10),
      m.gunmetal
    );
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.028, -0.58);
    g.add(muzzle);

    // Tactical stock
    const bufferTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10),
      m.gunmetal
    );
    bufferTube.rotation.x = Math.PI / 2;
    bufferTube.position.set(0, 0.03, 0.2);
    g.add(bufferTube);

    const stockBody = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.11, 0.14), m.polymer);
    stockBody.position.set(0, 0.01, 0.26);
    g.add(stockBody);

    // Pistol grip + curved STANAG mag
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.042), m.polymer);
    grip.position.set(0, -0.055, 0.075);
    grip.rotation.x = -0.28;
    g.add(grip);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.062), m.gunmetal);
    mag.position.set(0, -0.085, -0.055);
    mag.rotation.x = 0.18;
    g.add(mag);

    // Red Dot optic housing
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.068), m.bluedSteel);
    optic.position.set(0, 0.088, -0.02);
    g.add(optic);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12), m.opticLens);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.09, -0.055);
    g.add(lens);
  } else if (weaponId === 'ump45') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.082, 0.34), m.polymer);
    body.position.set(0, 0.02, -0.06);
    g.add(body);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.18, 10),
      m.bluedSteel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.3);
    g.add(barrel);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.044), m.polymer);
    mag.position.set(0, -0.095, -0.08);
    mag.rotation.x = 0.08;
    g.add(mag);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.105, 0.04), m.polymer);
    grip.position.set(0, -0.055, 0.06);
    grip.rotation.x = -0.22;
    g.add(grip);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.085, 0.19), m.polymer);
    stock.position.set(0, 0.015, 0.2);
    g.add(stock);

    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.05), m.bluedSteel);
    sight.position.set(0, 0.075, -0.02);
    g.add(sight);
  } else if (weaponId === 'kar98k') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.075, 0.62), m.wood);
    stock.position.set(0, 0.0, 0.04);
    g.add(stock);

    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.115, 0.22), m.wood);
    butt.position.set(0, -0.02, 0.28);
    g.add(butt);

    const receiver = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.021, 0.24, 10),
      m.bluedSteel
    );
    receiver.rotation.x = Math.PI / 2;
    receiver.position.set(0, 0.036, -0.04);
    g.add(receiver);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.014, 0.56, 10),
      m.bluedSteel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.036, -0.44);
    g.add(barrel);

    // Bolt knob
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8),
      m.gunmetal
    );
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(0.032, 0.032, 0.02);
    g.add(bolt);

    // 4x Scope
    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.24, 12),
      m.bluedSteel
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.078, -0.05);
    g.add(scopeTube);

    const scopeBell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.017, 0.06, 12),
      m.bluedSteel
    );
    scopeBell.rotation.x = Math.PI / 2;
    scopeBell.position.set(0, 0.078, -0.18);
    g.add(scopeBell);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.006, 12), m.opticLens);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.078, -0.21);
    g.add(lens);
  } else if (weaponId === 'awm') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.085, 0.64), m.oliveChassis);
    chassis.position.set(0, 0.005, 0.02);
    g.add(chassis);

    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.22), m.oliveChassis);
    butt.position.set(0, -0.015, 0.3);
    g.add(butt);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.017, 0.65, 12),
      m.bluedSteel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.5);
    g.add(barrel);

    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.032, 0.07), m.gunmetal);
    brake.position.set(0, 0.04, -0.84);
    g.add(brake);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.1, 0.09), m.gunmetal);
    mag.position.set(0, -0.06, -0.05);
    g.add(mag);

    const scope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.32, 12),
      m.bluedSteel
    );
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.085, -0.08);
    g.add(scope);

    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.022, 0.07, 12),
      m.bluedSteel
    );
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, 0.085, -0.25);
    g.add(bell);
  } else if (weaponId === 's1897') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.34), m.wood);
    stock.position.set(0, -0.01, 0.18);
    stock.rotation.x = -0.1;
    g.add(stock);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.072, 0.24), m.gunmetal);
    receiver.position.set(0, 0.02, -0.04);
    g.add(receiver);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.015, 0.56, 10),
      m.bluedSteel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, -0.42);
    g.add(barrel);

    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10),
      m.gunmetal
    );
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.014, -0.36);
    g.add(tube);

    const pump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.17, 10),
      m.wood
    );
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, 0.014, -0.34);
    g.add(pump);
  } else {
    // P1911 pistol
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.04, 0.21), m.gunmetal);
    slide.position.set(0, 0.035, -0.04);
    g.add(slide);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.045), m.wood);
    grip.position.set(0, -0.028, 0.03);
    grip.rotation.x = -0.24;
    g.add(grip);
  }

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

export function createSoldierRig(
  isPlayer: boolean,
  textures: MaterialTextureSet
): SoldierRig {
  const root = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];

  const fabricMat = new THREE.MeshStandardMaterial({
    map: textures.camoColor,
    color: isPlayer ? 0xb8bfa8 : 0xa59b87,
    roughness: 0.88,
    metalness: 0.04,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0x3a4032 : 0x454138,
    roughness: 0.9,
    metalness: 0.03,
  });

  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1e1d1b,
    roughness: 0.72,
    metalness: 0.1,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc99c7e,
    roughness: 0.68,
    metalness: 0.02,
  });

  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x2f352b,
    roughness: 0.62,
    metalness: 0.18,
  });

  // Contact shadow disc grounded at y=0.02
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Legs (pivot at hip y = 0.88)
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.88, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.105, 0.28, 6, 10),
      pantsMat
    );
    thigh.position.set(0, -0.22, 0);
    thigh.userData = { bodyPart: 'body' };
    hitMeshes.push(thigh);
    legPivot.add(thigh);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088, 0.26, 6, 10),
      pantsMat
    );
    shin.position.set(0, -0.58, 0);
    shin.userData = { bodyPart: 'body' };
    hitMeshes.push(shin);
    legPivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.24), bootMat);
    boot.position.set(0, -0.815, -0.03);
    legPivot.add(boot);

    return legPivot;
  };

  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  root.add(leftLeg, rightLeg);

  // Torso (pivot at waist y = 0.88)
  const torso = new THREE.Group();
  torso.position.set(0, 0.88, 0);
  root.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), fabricMat);
  chest.position.set(0, 0.3, 0);
  chest.userData = { bodyPart: 'body' };
  hitMeshes.push(chest);
  torso.add(chest);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.07, 0.25), bootMat);
  belt.position.set(0, 0.04, 0);
  torso.add(belt);

  // Armored Plate Carrier Vest
  const vestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.28), vestMat);
  vestMesh.position.set(0, 0.32, 0);
  vestMesh.userData = { bodyPart: 'body' };
  hitMeshes.push(vestMesh);
  torso.add(vestMesh);

  // Tactical Backpack
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.32, 0.2);
  const packMain = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.4, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x3b4032, roughness: 0.85, metalness: 0.05 })
  );
  const packPouch = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.18, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x2f3328, roughness: 0.85, metalness: 0.05 })
  );
  packPouch.position.set(0, -0.07, 0.1);
  backpack.add(packMain, packPouch);
  torso.add(backpack);

  // Head Group (pivot at neck y = 0.6 on torso => 1.48 world)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
  neck.position.set(0, 0.02, 0);
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), skinMat);
  head.scale.set(0.92, 1.08, 0.98);
  head.position.set(0, 0.16, 0);
  head.userData = { bodyPart: 'head' };
  hitMeshes.push(head);
  headGroup.add(head);

  // Tactical Shades
  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.04, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.18, metalness: 0.7 })
  );
  shades.position.set(0, 0.175, -0.105);
  headGroup.add(shades);

  // Lv.1 Helmet
  const helmet1 = new THREE.Group();
  const h1Shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: 0x4c563a, roughness: 0.62, metalness: 0.15 })
  );
  h1Shell.position.set(0, 0.17, 0);
  helmet1.add(h1Shell);
  helmet1.visible = false;
  headGroup.add(helmet1);

  // Lv.2 Helmet (MICH Tactical)
  const helmet2 = new THREE.Group();
  const h2Shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({
      map: textures.camoColor,
      color: 0x566048,
      roughness: 0.54,
      metalness: 0.22,
    })
  );
  h2Shell.position.set(0, 0.17, 0.01);
  const h2Goggles = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.05, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.35, metalness: 0.5 })
  );
  h2Goggles.position.set(0, 0.22, -0.125);
  helmet2.add(h2Shell, h2Goggles);
  helmet2.visible = false;
  headGroup.add(helmet2);

  // Lv.3 Helmet (Spetsnaz Steel + Ballistic Visor)
  const helmet3 = new THREE.Group();
  const h3Mat = new THREE.MeshStandardMaterial({
    color: 0x2a2e33,
    roughness: 0.34,
    metalness: 0.78,
  });
  const h3Shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
    h3Mat
  );
  h3Shell.position.set(0, 0.17, 0.005);
  const h3Visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155, 0.155, 0.14, 14, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
    new THREE.MeshStandardMaterial({ color: 0x33383d, roughness: 0.3, metalness: 0.82 })
  );
  h3Visor.rotation.y = Math.PI;
  h3Visor.position.set(0, 0.13, -0.01);
  const h3Slit = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.028, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.1, metalness: 0.9 })
  );
  h3Slit.position.set(0, 0.165, -0.15);
  helmet3.add(h3Shell, h3Visor, h3Slit);
  helmet3.visible = false;
  headGroup.add(helmet3);

  // Arms
  const makeArm = (xOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOffset, 0.52, 0);

    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.22, 6, 8),
      fabricMat
    );
    upper.position.set(0, -0.15, 0);
    arm.add(upper);

    const fore = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.056, 0.2, 6, 8),
      fabricMat
    );
    fore.position.set(0, -0.36, -0.08);
    fore.rotation.x = 0.65;
    arm.add(fore);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), bootMat);
    glove.position.set(0, -0.45, -0.2);
    arm.add(glove);

    return arm;
  };

  const leftArm = makeArm(-0.27);
  const rightArm = makeArm(0.27);
  torso.add(leftArm, rightArm);

  // Weapon Mount (attached to torso so aiming rotates upper torso + arms + weapon cleanly)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.2, 0.34, -0.28);
  torso.add(weaponMount);

  // Muzzle flash sprite mesh
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), flashMat);
  muzzleFlash.scale.set(0.9, 0.9, 2.2);
  muzzleFlash.position.set(0, 0.03, -0.68);
  muzzleFlash.visible = false;
  weaponMount.add(muzzleFlash);

  // Parachute canopy above player
  const parachute = new THREE.Group();
  parachute.position.set(0, 3.2, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0xd98026 : 0x52634e,
    roughness: 0.78,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.46),
    canopyMat
  );
  canopy.scale.set(1.25, 0.68, 0.9);
  parachute.add(canopy);
  const cordMat = new THREE.LineBasicMaterial({ color: 0xd0d0d0 });
  const cordPositions = [
    [-1.7, 0.25, -0.9],
    [1.7, 0.25, -0.9],
    [-1.7, 0.25, 0.9],
    [1.7, 0.25, 0.9],
  ];
  cordPositions.forEach(([cx, cy, cz]) => {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(cx, cy, cz),
      new THREE.Vector3(cx * 0.1, -2.5, cz * 0.1),
    ]);
    parachute.add(new THREE.Line(lineGeo, cordMat));
  });
  parachute.visible = false;
  root.add(parachute);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== shadowPlane && obj !== muzzleFlash) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  let currentWeaponGroup: THREE.Group | null = null;

  const setArmor = (helmetLv: 0 | 1 | 2 | 3, vestLv: 0 | 1 | 2 | 3) => {
    helmet1.visible = helmetLv === 1;
    helmet2.visible = helmetLv === 2;
    helmet3.visible = helmetLv === 3;
    vestMesh.visible = vestLv > 0;
    if (vestLv === 1) vestMat.color.setHex(0x4c5442);
    else if (vestLv === 2) vestMat.color.setHex(0x2e353d);
    else if (vestLv === 3) vestMat.color.setHex(0x1b1e22);
  };

  const setWeapon = (weaponId: WeaponId | null) => {
    if (currentWeaponGroup) {
      weaponMount.remove(currentWeaponGroup);
      currentWeaponGroup = null;
    }
    if (weaponId) {
      currentWeaponGroup = createWeaponMesh(weaponId, textures);
      weaponMount.add(currentWeaponGroup);
      // Adjust pose for rifle vs pistol
      rightArm.rotation.x = 0.85;
      leftArm.rotation.x = 0.88;
      leftArm.rotation.z = -0.38;
    } else {
      rightArm.rotation.x = 0;
      leftArm.rotation.x = 0;
      leftArm.rotation.z = 0;
    }
  };

  return {
    root,
    torso,
    headGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponMount,
    vestMesh,
    helmet1,
    helmet2,
    helmet3,
    backpack,
    parachute,
    muzzleFlash,
    hitMeshes,
    setArmor,
    setWeapon,
  };
}

export function createSupplyDropCrate(textures: MaterialTextureSet): THREE.Group {
  const g = new THREE.Group();

  const crateBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.15, 1.5),
    new THREE.MeshStandardMaterial({
      map: textures.woodColor,
      color: 0x4b583d,
      roughness: 0.72,
      metalness: 0.15,
    })
  );
  crateBase.position.y = 0.575;
  g.add(crateBase);

  const tarpTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.58, 0.32, 1.58),
    new THREE.MeshStandardMaterial({
      color: 0xb92b27,
      roughness: 0.65,
      metalness: 0.08,
    })
  );
  tarpTop.position.y = 1.12;
  g.add(tarpTop);

  // Metal corner bands
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x26292c,
    roughness: 0.35,
    metalness: 0.82,
  });
  const strap1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.24, 0.1), bandMat);
  strap1.position.set(0, 0.64, 0.45);
  const strap2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.24, 0.1), bandMat);
  strap2.position.set(0, 0.64, -0.45);
  g.add(strap1, strap2);

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function createLootMesh(
  desc: LootDescriptor,
  textures: MaterialTextureSet
): THREE.Group {
  const g = new THREE.Group();

  // Subtle tactical ring on ground so loot is visible in grass/rooms
  const ringColor =
    desc.kind === 'weapon'
      ? 0xe8a838
      : desc.kind === 'helmet' || desc.kind === 'vest'
        ? 0x4da6ff
        : desc.kind === 'medkit' || desc.kind === 'energy'
          ? 0x52d681
          : 0xc2c8bc;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.3, 20),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  if (desc.kind === 'weapon' && desc.weaponId) {
    const w = createWeaponMesh(desc.weaponId, textures);
    w.rotation.z = Math.PI / 2;
    w.position.y = 0.14;
    w.scale.setScalar(0.95);
    g.add(w);
  } else if (desc.kind === 'ammo') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.14, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x3f4934, roughness: 0.72, metalness: 0.15 })
    );
    box.position.y = 0.08;
    const stripeColor =
      desc.ammoType === '5.56mm'
        ? 0x62b84f
        : desc.ammoType === '7.62mm'
          ? 0xd6933c
          : desc.ammoType === '12ga'
            ? 0xc43c35
            : 0x5894d4;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.27, 0.04, 0.19),
      new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.5 })
    );
    stripe.position.y = 0.1;
    g.add(box, stripe);
  } else if (desc.kind === 'helmet') {
    const hColor = desc.tier === 3 ? 0x26292e : desc.tier === 2 ? 0x525d43 : 0x6a7058;
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({
        color: hColor,
        roughness: desc.tier === 3 ? 0.34 : 0.6,
        metalness: desc.tier === 3 ? 0.78 : 0.2,
      })
    );
    shell.position.y = 0.11;
    g.add(shell);
  } else if (desc.kind === 'vest') {
    const vColor = desc.tier === 3 ? 0x1e2226 : desc.tier === 2 ? 0x2e353d : 0x4d5642;
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.1, 0.38),
      new THREE.MeshStandardMaterial({ color: vColor, roughness: 0.62, metalness: 0.2 })
    );
    vest.position.y = 0.08;
    g.add(vest);
  } else if (desc.kind === 'medkit') {
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.12, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xe6e8e3, roughness: 0.55, metalness: 0.08 })
    );
    caseMesh.position.y = 0.08;
    const crossMat = new THREE.MeshStandardMaterial({ color: 0xc92c2c, roughness: 0.45 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.04), crossMat);
    c1.position.y = 0.145;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.12), crossMat);
    c2.position.y = 0.145;
    g.add(caseMesh, c1, c2);
  } else if (desc.kind === 'energy') {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0x246eb9, roughness: 0.25, metalness: 0.78 })
    );
    can.position.y = 0.12;
    g.add(can);
  } else if (desc.kind === 'scope') {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.28, metalness: 0.85 })
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.y = 0.1;
    g.add(tube);
  }

  return g;
}
