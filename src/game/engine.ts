import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { tacticalAudio } from './audio';
import {
  createLootMesh,
  createSoldierRig,
  createSupplyDropCrate,
  createWeaponMesh,
  SoldierRig,
} from './models';
import { createProceduralTextures, MaterialTextureSet } from './textures';
import {
  AmmoType,
  GamePhase,
  HudSnapshot,
  KillFeedItem,
  LootDescriptor,
  MatchStats,
  PerspectiveMode,
  ScopeType,
  WEAPON_SPECS,
  WeaponId,
  WeaponInstance,
  ZoneState,
} from './types';
import {
  buildBattlegroundWorld,
  ColliderBox,
  WORLD_PLAYABLE_RADIUS,
  WorldData,
} from './world';

// Module-level scratch objects (Zero GC in render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _qA = new THREE.Quaternion();

const BOT_CALLSIGNS = [
  'Viper-01', 'Kestrel', 'GhostSix', 'Nomad_RU', 'Specter', 'Boreal', 'HawkEye',
  'Raptor7', 'Tundra', 'Wraith', 'Cobalt', 'Jackal', 'Sable', 'Outlaw', 'Reaper',
  'Bastion', 'Kodiak', 'Valkyrie', 'Talon', 'Stryker', 'Mantis', 'Orion', 'Drifter', 'Apex99',
];

interface Combatant {
  id: string;
  name: string;
  isPlayer: boolean;
  alive: boolean;
  rig: SoldierRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  health: number;
  boost: number;
  helmetLevel: 0 | 1 | 2 | 3;
  helmetDurability: number;
  vestLevel: 0 | 1 | 2 | 3;
  vestDurability: number;
  slots: [WeaponInstance | null, WeaponInstance | null];
  activeSlot: 0 | 1;
  ammoReserve: Record<AmmoType, number>;
  fireCooldown: number;
  muzzleTimer: number;
  reloading: boolean;
  reloadTimer: number;
  walkCycle: number;
  stepAccum: number;
  // AI fields
  aiTargetX: number;
  aiTargetZ: number;
  aiStateTimer: number;
  aiStrafeDir: number;
  aiBurstCount: number;
  aiEnemyId: string | null;
}

interface Bullet {
  active: boolean;
  ownerId: string;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  headshotMult: number;
  drop: number;
  distanceTraveled: number;
  falloffStart: number;
  falloffEnd: number;
  mesh: THREE.Mesh;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  mesh: THREE.Mesh;
}

interface WorldLootItem {
  desc: LootDescriptor;
  mesh: THREE.Group;
  collected: boolean;
}

export class BattleRoyaleEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private minimapTerrainCanvas: HTMLCanvasElement | null = null;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private textures: MaterialTextureSet;
  private world: WorldData;
  private isSoftwareGl: boolean;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hudEmitAccum = 0;

  // Game state
  private phase: GamePhase = 'title';
  private perspective: PerspectiveMode = 'tpp';
  private pointerLocked = false;
  private matchTime = 0;
  private hitstopTimer = 0;

  // Input state (separated held vs edge-triggered)
  private heldKeys = new Set<string>();
  private mouseFireHeld = false;
  private mouseAdsHeld = false;

  // Camera & recoil state
  private camPitch = -0.08;
  private camYaw = 0;
  private recoilPitchOffset = 0;
  private recoilYawOffset = 0;
  private cameraShake = 0;
  private currentFov = 68;
  private fppWeaponGroup: THREE.Group | null = null;
  private fppWeaponHolder = new THREE.Group();
  private currentFppWeaponId: WeaponId | null = null;

  // Player parachute & healing
  private isParachuting = false;
  private isHealing = false;
  private healKind: 'medkit' | 'energy' = 'medkit';
  private healTimer = 0;
  private medkits = 1;
  private energies = 1;
  private damageFlashTimer = 0;
  private damageDirAngle: number | null = null;
  private hitMarkerTimer = 0;
  private hitMarkerHeadshot = false;
  private announcement: string | null = null;
  private announcementTimer = 0;

  // Stats
  private kills = 0;
  private damageDealt = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private matchStats: MatchStats | null = null;

  // Actors, loot, bullets, particles
  private player!: Combatant;
  private bots: Combatant[] = [];
  private allCombatants: Combatant[] = [];
  private lootItems: WorldLootItem[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private killFeed: KillFeedItem[] = [];
  private killFeedSeq = 1;

  // Supply Drop
  private supplyCrateMesh: THREE.Group;
  private supplyDropState: {
    active: boolean;
    landed: boolean;
    looted: boolean;
    x: number;
    y: number;
    z: number;
    smokeAccum: number;
  } = { active: false, landed: false, looted: false, x: 0, y: 90, z: 0, smokeAccum: 0 };
  private supplyDropSpawnedPhases = new Set<number>();

  // Shrinking Blue Zone
  private zone: ZoneState = {
    phase: 1,
    currentX: 0,
    currentZ: 0,
    currentRadius: 190,
    nextX: 0,
    nextZ: 0,
    nextRadius: 115,
    shrinking: false,
    timerRemaining: 28,
    damagePerSec: 2.5,
  };
  private zoneStartX = 0;
  private zoneStartZ = 0;
  private zoneStartRadius = 190;
  private zoneShrinkDuration = 28;
  private zoneWaitDuration = 24;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Software WebGL guard
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc9c2b2);
    this.scene.fog = new THREE.FogExp2(0xc9c2b2, 0.0038);

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.12, 620);
    this.scene.add(this.camera);
    this.camera.add(this.fppWeaponHolder);
    this.fppWeaponHolder.position.set(0.22, -0.22, -0.45);
    this.fppWeaponHolder.visible = false;

    // Mandatory studio environment map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool 3-point outdoor daylight rig
    const hemi = new THREE.HemisphereLight(0xa4c8eb, 0x4b5438, 0.78);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.35);
    this.sunLight.position.set(80, 95, -75);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x9bc0e8, 0.45);
    rimLight.position.set(-70, 40, 80);
    this.scene.add(rimLight);

    // Procedural Textures & World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildBattlegroundWorld(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.worldGroup);

    // Supply Drop Crate
    this.supplyCrateMesh = createSupplyDropCrate(this.textures);
    this.supplyCrateMesh.visible = false;
    this.scene.add(this.supplyCrateMesh);

    // Pre-allocate Bullet & Particle Pools (Zero GC in game loop)
    this.initPools();

    // Setup initial match scene so Title Screen shows live populated valley
    this.setupMatchActorsAndLoot();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  public setMinimapTerrainCanvas(canvas: HTMLCanvasElement): void {
    this.minimapTerrainCanvas = canvas;
    this.world.renderMinimapTerrain(canvas);
  }

  private initPools(): void {
    const bulletGeo = new THREE.BoxGeometry(0.04, 0.04, 1.35);
    const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffd778 });
    for (let i = 0; i < 90; i++) {
      const mesh = new THREE.Mesh(bulletGeo, bulletMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.bullets.push({
        active: false,
        ownerId: '',
        weaponId: 'm416',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        damage: 0,
        headshotMult: 2,
        drop: 6,
        distanceTraveled: 0,
        falloffStart: 80,
        falloffEnd: 200,
        mesh,
      });
    }

    const partGeo = new THREE.PlaneGeometry(0.45, 0.45);
    for (let i = 0; i < 140; i++) {
      const partMat = new THREE.MeshBasicMaterial({
        map: this.textures.smokeSprite,
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(partGeo, partMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        gravity: 0,
        mesh,
      });
    }
  }

  private clearActorsAndLoot(): void {
    this.allCombatants.forEach((c) => {
      this.scene.remove(c.rig.root);
    });
    this.allCombatants = [];
    this.bots = [];

    this.lootItems.forEach((l) => {
      this.scene.remove(l.mesh);
    });
    this.lootItems = [];
  }

  private setupMatchActorsAndLoot(): void {
    this.clearActorsAndLoot();

    // Spawn World Loot
    this.world.initialLoot.forEach((desc) => {
      const mesh = createLootMesh(desc, this.textures);
      mesh.position.set(desc.x, desc.y, desc.z);
      this.scene.add(mesh);
      this.lootItems.push({ desc: { ...desc }, mesh, collected: false });
    });

    // Spawn Player
    const playerRig = createSoldierRig(true, this.textures);
    this.scene.add(playerRig.root);
    this.player = {
      id: 'player',
      name: 'YOU',
      isPlayer: true,
      alive: true,
      rig: playerRig,
      x: 0,
      y: this.world.groundHeightAt(0, 0),
      z: 22,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      crouching: false,
      health: 100,
      boost: 0,
      helmetLevel: 0,
      helmetDurability: 0,
      vestLevel: 0,
      vestDurability: 0,
      slots: [
        { id: 'p1911', magAmmo: WEAPON_SPECS.p1911.magSize, scope: 'none' },
        null,
      ],
      activeSlot: 0,
      ammoReserve: {
        '5.56mm': 0,
        '45acp': 36,
        '7.62mm': 0,
        '12ga': 0,
        '300mag': 0,
      },
      fireCooldown: 0,
      muzzleTimer: 0,
      reloading: false,
      reloadTimer: 0,
      walkCycle: 0,
      stepAccum: 0,
      aiTargetX: 0,
      aiTargetZ: 0,
      aiStateTimer: 0,
      aiStrafeDir: 1,
      aiBurstCount: 0,
      aiEnemyId: null,
    };
    this.player.rig.setWeapon('p1911');
    this.player.rig.setArmor(0, 0);
    this.syncCombatantTransform(this.player);
    this.allCombatants.push(this.player);

    // Spawn 24 Tactical AI Bots around compounds & wild terrain
    const botWeapons: WeaponId[] = ['m416', 'ump45', 'kar98k', 's1897', 'p1911'];
    for (let i = 0; i < 24; i++) {
      const rig = createSoldierRig(false, this.textures);
      this.scene.add(rig.root);

      const angle = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 42 + Math.random() * 115;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      const by = this.world.surfaceHeightAt(bx, bz);
      const wId = botWeapons[i % botWeapons.length];
      const hLv = (i % 4 === 0 ? 2 : i % 2 === 0 ? 1 : 0) as 0 | 1 | 2;
      const vLv = (i % 5 === 0 ? 2 : i % 2 === 1 ? 1 : 0) as 0 | 1 | 2;

      const bot: Combatant = {
        id: `bot_${i}`,
        name: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
        isPlayer: false,
        alive: true,
        rig,
        x: bx,
        y: by,
        z: bz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.random() * Math.PI * 2,
        pitch: 0,
        crouching: false,
        health: 100,
        boost: 0,
        helmetLevel: hLv,
        helmetDurability: hLv * 55,
        vestLevel: vLv,
        vestDurability: vLv * 75,
        slots: [
          {
            id: wId,
            magAmmo: WEAPON_SPECS[wId].magSize,
            scope: WEAPON_SPECS[wId].defaultScope,
          },
          null,
        ],
        activeSlot: 0,
        ammoReserve: {
          '5.56mm': 120,
          '45acp': 120,
          '7.62mm': 40,
          '12ga': 30,
          '300mag': 10,
        },
        fireCooldown: Math.random() * 1.2,
        muzzleTimer: 0,
        reloading: false,
        reloadTimer: 0,
        walkCycle: Math.random() * Math.PI * 2,
        stepAccum: 0,
        aiTargetX: bx + (Math.random() - 0.5) * 35,
        aiTargetZ: bz + (Math.random() - 0.5) * 35,
        aiStateTimer: 2 + Math.random() * 4,
        aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
        aiBurstCount: 0,
        aiEnemyId: null,
      };
      bot.rig.setWeapon(wId);
      bot.rig.setArmor(hLv, vLv);
      this.syncCombatantTransform(bot);
      this.bots.push(bot);
      this.allCombatants.push(bot);
    }

    // Reset zone
    this.zone = {
      phase: 1,
      currentX: 0,
      currentZ: 0,
      currentRadius: 190,
      nextX: (Math.random() - 0.5) * 40,
      nextZ: (Math.random() - 0.5) * 40,
      nextRadius: 112,
      shrinking: false,
      timerRemaining: 22,
      damagePerSec: 2.5,
    };
    this.zoneStartX = 0;
    this.zoneStartZ = 0;
    this.zoneStartRadius = 190;
    this.supplyDropSpawnedPhases.clear();
    this.supplyDropState.active = false;
    this.supplyCrateMesh.visible = false;

    this.killFeed = [];
    this.kills = 0;
    this.damageDealt = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.matchStats = null;
    this.medkits = 1;
    this.energies = 1;
    this.isHealing = false;
    this.matchTime = 0;
    this.damageFlashTimer = 0;
    this.hitMarkerTimer = 0;
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
    this.cameraShake = 0;

    this.updateBlueZoneVisual();
  }

  public startMatch(): void {
    tacticalAudio.unlock();
    this.setupMatchActorsAndLoot();

    // Start high-altitude Parachute Drop over the island!
    this.isParachuting = true;
    const dropAngle = Math.random() * Math.PI * 2;
    this.player.x = Math.cos(dropAngle) * 28;
    this.player.z = Math.sin(dropAngle) * 28;
    this.player.y = 66;
    this.player.vy = -12;
    this.player.rig.parachute.visible = true;
    this.camYaw = Math.atan2(this.player.x, this.player.z);
    this.camPitch = -0.35;
    this.player.yaw = this.camYaw;

    this.phase = 'dropping';
    this.showAnnouncement('AIRDROP DEPLOYED — STEER WITH WASD · SPACE TO DIVE');
    this.syncFppWeaponMesh();
    this.requestLock();
    this.emitHud();
  }

  public resumeMatch(): void {
    if (this.phase === 'paused') {
      this.phase = this.isParachuting ? 'dropping' : 'playing';
      this.requestLock();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.releaseLock();
    this.phase = 'title';
    this.isParachuting = false;
    this.setupMatchActorsAndLoot();
    this.emitHud();
  }

  public toggleMute(): void {
    tacticalAudio.toggleMute();
    this.emitHud();
  }

  public togglePerspective(): void {
    this.perspective = this.perspective === 'tpp' ? 'fpp' : 'tpp';
    this.syncFppWeaponMesh();
    this.emitHud();
  }

  public requestLock(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignored if browser denies outside gesture
    }
  }

  private releaseLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  private showAnnouncement(msg: string): void {
    this.announcement = msg;
    this.announcementTimer = 4.5;
  }

  private syncFppWeaponMesh(): void {
    if (this.fppWeaponGroup) {
      this.fppWeaponHolder.remove(this.fppWeaponGroup);
      this.fppWeaponGroup = null;
      this.currentFppWeaponId = null;
    }
    const activeW = this.player.slots[this.player.activeSlot];
    if (activeW) {
      this.fppWeaponGroup = createWeaponMesh(activeW.id, this.textures);
      this.fppWeaponHolder.add(this.fppWeaponGroup);
      this.currentFppWeaponId = activeW.id;
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.heldKeys.clear();
    this.mouseFireHeld = false;
    this.mouseAdsHeld = false;
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked && (this.phase === 'playing' || this.phase === 'dropping')) {
      this.heldKeys.clear();
      this.mouseFireHeld = false;
      this.mouseAdsHeld = false;
    }
    this.emitHud();
  };

  private handleContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing' || this.phase === 'dropping') {
      e.preventDefault();
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked) return;
    if (this.phase !== 'playing' && this.phase !== 'dropping') return;

    const activeW = this.player.slots[this.player.activeSlot];
    const isScoped4x = this.mouseAdsHeld && activeW?.scope === '4x';
    const sens = isScoped4x ? 0.00085 : this.mouseAdsHeld ? 0.0014 : 0.0022;

    this.camYaw -= e.movementX * sens;
    this.camPitch -= e.movementY * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch, -1.25, 1.15);
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'dropping') return;
    tacticalAudio.unlock();

    if (!this.pointerLocked) {
      // Allow clicking canvas to lock pointer
      if ((e.target as HTMLElement)?.tagName === 'CANVAS') {
        this.requestLock();
      }
      return;
    }

    if (e.button === 0) {
      this.mouseFireHeld = true;
      if (this.phase === 'playing') {
        this.tryFireWeapon(this.player, true);
      }
    } else if (e.button === 2) {
      this.mouseAdsHeld = true;
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseFireHeld = false;
    if (e.button === 2) this.mouseAdsHeld = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;

    if (code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'dropping') {
        this.phase = 'paused';
        this.releaseLock();
        this.emitHud();
      } else if (this.phase === 'paused') {
        this.resumeMatch();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing' && this.phase !== 'dropping') return;

    const firstPress = !this.heldKeys.has(code);
    this.heldKeys.add(code);

    if (!firstPress) return;

    if (code === 'KeyV') {
      this.togglePerspective();
    } else if (code === 'KeyC' && !this.isParachuting) {
      this.player.crouching = !this.player.crouching;
    } else if (code === 'Space') {
      if (this.isParachuting) {
        // Cut chute if close enough, otherwise speed dive handled in update
        const gY = this.world.surfaceHeightAt(this.player.x, this.player.z, this.player.y);
        if (this.player.y - gY < 14) {
          this.landFromParachute();
        }
      } else {
        const floorY = this.world.surfaceHeightAt(this.player.x, this.player.z, this.player.y);
        if (this.player.y <= floorY + 0.12) {
          this.player.vy = 7.4;
          this.player.crouching = false;
        }
      }
    } else if (code === 'Digit1') {
      this.switchWeaponSlot(0);
    } else if (code === 'Digit2') {
      this.switchWeaponSlot(1);
    } else if (code === 'KeyR' && this.phase === 'playing') {
      this.startReload(this.player);
    } else if (code === 'KeyF' && this.phase === 'playing') {
      this.tryPickupNearbyLoot();
    } else if ((code === 'KeyH' || code === 'Digit4') && this.phase === 'playing') {
      this.startHeal('medkit');
    } else if (code === 'Digit5' && this.phase === 'playing') {
      this.startHeal('energy');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private switchWeaponSlot(slot: 0 | 1): void {
    if (this.player.activeSlot === slot) return;
    if (!this.player.slots[slot]) return;
    this.player.activeSlot = slot;
    this.player.reloading = false;
    this.player.rig.setWeapon(this.player.slots[slot]!.id);
    this.syncFppWeaponMesh();
    tacticalAudio.playPickup();
    this.emitHud();
  }

  private startReload(c: Combatant): void {
    const w = c.slots[c.activeSlot];
    if (!w || c.reloading) return;
    const spec = WEAPON_SPECS[w.id];
    if (w.magAmmo >= spec.magSize) return;
    if (c.ammoReserve[spec.ammoType] <= 0) return;

    c.reloading = true;
    c.reloadTimer = spec.reloadTime;
    if (c.isPlayer) {
      tacticalAudio.playReload();
      this.isHealing = false;
    }
  }

  private startHeal(kind: 'medkit' | 'energy'): void {
    if (this.isHealing || !this.player.alive) return;
    if (kind === 'medkit') {
      if (this.medkits <= 0 || this.player.health >= 99) return;
      this.isHealing = true;
      this.healKind = 'medkit';
      this.healTimer = 3.0;
    } else {
      if (this.energies <= 0 || this.player.boost >= 99) return;
      this.isHealing = true;
      this.healKind = 'energy';
      this.healTimer = 2.0;
    }
    this.emitHud();
  }

  private findNearbyLoot(): WorldLootItem | null {
    let best: WorldLootItem | null = null;
    let bestDist = 3.0;
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.collected) continue;
      const d = Math.hypot(item.desc.x - this.player.x, item.desc.z - this.player.z);
      if (d < bestDist && Math.abs(item.desc.y - this.player.y) < 2.2) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  private tryPickupNearbyLoot(): void {
    // Also check Supply Drop Crate
    if (this.supplyDropState.active && this.supplyDropState.landed && !this.supplyDropState.looted) {
      const sdDist = Math.hypot(
        this.supplyDropState.x - this.player.x,
        this.supplyDropState.z - this.player.z
      );
      if (sdDist < 3.6) {
        this.supplyDropState.looted = true;
        this.player.helmetLevel = 3;
        this.player.helmetDurability = 230;
        this.player.vestLevel = 3;
        this.player.vestDurability = 250;
        this.player.rig.setArmor(3, 3);
        const awmSlot: WeaponInstance = { id: 'awm', magAmmo: 5, scope: '4x' };
        if (!this.player.slots[1]) {
          this.player.slots[1] = awmSlot;
          this.player.activeSlot = 1;
        } else {
          this.player.slots[this.player.activeSlot] = awmSlot;
        }
        this.player.ammoReserve['300mag'] += 20;
        this.medkits += 1;
        this.energies += 2;
        this.player.rig.setWeapon('awm');
        this.syncFppWeaponMesh();
        tacticalAudio.playPickup();
        this.showAnnouncement('AIRDROP ACQUIRED — AWM .300 MAGNUM & LV.3 ARMOR');
        this.emitHud();
        return;
      }
    }

    const item = this.findNearbyLoot();
    if (!item) return;

    const d = item.desc;
    let picked = false;

    if (d.kind === 'weapon' && d.weaponId) {
      const spec = WEAPON_SPECS[d.weaponId];
      const newW: WeaponInstance = {
        id: d.weaponId,
        magAmmo: spec.magSize,
        scope: spec.defaultScope,
      };
      if (!this.player.slots[1]) {
        this.player.slots[1] = newW;
        this.player.activeSlot = 1;
      } else {
        this.player.slots[this.player.activeSlot] = newW;
      }
      this.player.ammoReserve[spec.ammoType] += spec.magSize;
      this.player.rig.setWeapon(d.weaponId);
      this.syncFppWeaponMesh();
      picked = true;
    } else if (d.kind === 'ammo' && d.ammoType && d.amount) {
      this.player.ammoReserve[d.ammoType] += d.amount;
      picked = true;
    } else if (d.kind === 'helmet' && d.tier) {
      if (d.tier >= this.player.helmetLevel) {
        this.player.helmetLevel = d.tier;
        this.player.helmetDurability = d.tier === 1 ? 80 : d.tier === 2 ? 150 : 230;
        this.player.rig.setArmor(this.player.helmetLevel, this.player.vestLevel);
        picked = true;
      }
    } else if (d.kind === 'vest' && d.tier) {
      if (d.tier >= this.player.vestLevel) {
        this.player.vestLevel = d.tier;
        this.player.vestDurability = d.tier === 1 ? 150 : d.tier === 2 ? 220 : 250;
        this.player.rig.setArmor(this.player.helmetLevel, this.player.vestLevel);
        picked = true;
      }
    } else if (d.kind === 'medkit') {
      this.medkits += 1;
      picked = true;
    } else if (d.kind === 'energy') {
      this.energies += 1;
      picked = true;
    } else if (d.kind === 'scope' && d.scopeType) {
      const w = this.player.slots[this.player.activeSlot];
      if (w) {
        w.scope = d.scopeType;
        picked = true;
      }
    }

    if (picked) {
      item.collected = true;
      item.mesh.visible = false;
      tacticalAudio.playPickup();
      this.emitHud();
    }
  }

  private landFromParachute(): void {
    this.isParachuting = false;
    this.phase = 'playing';
    this.player.rig.parachute.visible = false;
    this.player.vy = 0;
    tacticalAudio.playFootstep(true);
    this.showAnnouncement('BOOTS ON THE GROUND — ELIMINATE ALL HOSTILES');
    this.emitHud();
  }

  private tryFireWeapon(c: Combatant, isInitialClick: boolean): void {
    if (!c.alive || c.reloading || c.fireCooldown > 0) return;
    const w = c.slots[c.activeSlot];
    if (!w) return;
    const spec = WEAPON_SPECS[w.id];
    if (!spec.auto && !isInitialClick) return;
    if (w.magAmmo <= 0) {
      this.startReload(c);
      return;
    }

    if (c.isPlayer && this.isHealing) {
      this.isHealing = false;
    }

    w.magAmmo--;
    c.fireCooldown = 60 / spec.fireRateRpm;
    c.muzzleTimer = 0.055;
    c.rig.muzzleFlash.visible = true;
    c.rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;

    if (c.isPlayer) {
      this.shotsFired++;
      tacticalAudio.playGunshot(w.id, 0);
      // Camera recoil & screen punch
      this.recoilPitchOffset += spec.recoilPitch;
      this.recoilYawOffset += (Math.random() - 0.5) * spec.recoilYaw * 2;
      this.cameraShake = Math.min(0.45, this.cameraShake + (spec.category === 'SR' || spec.category === 'SG' ? 0.3 : 0.11));
    } else {
      const distToPlayer = Math.hypot(c.x - this.player.x, c.z - this.player.z);
      tacticalAudio.playGunshot(w.id, distToPlayer);
    }

    // Determine bullet origin & aim direction
    if (c.isPlayer) {
      // Raycast from camera center to find exact world convergence point so TPP shots go straight to crosshair!
      _vA.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      _vB.copy(this.camera.position);

      const aimTarget = _vC.copy(_vB).addScaledVector(_vA, 120);
      const hitDist = this.raycastWorldAndActors(_vB, _vA, 180, c.id);
      if (hitDist !== null && hitDist > 2.2) {
        aimTarget.copy(_vB).addScaledVector(_vA, hitDist);
      }

      // Muzzle world origin
      const muzzleX = c.x - Math.sin(c.yaw) * 0.55 + Math.cos(c.yaw) * 0.2;
      const muzzleY = c.y + (c.crouching ? 1.05 : 1.42);
      const muzzleZ = c.z - Math.cos(c.yaw) * 0.55 - Math.sin(c.yaw) * 0.2;
      _vD.set(muzzleX, muzzleY, muzzleZ);
      _vE.copy(aimTarget).sub(_vD).normalize();

      const isAds = this.mouseAdsHeld;
      const moveSpeed = Math.hypot(c.vx, c.vz);
      const spread = (isAds ? spec.spreadAds : spec.spreadBase) + (moveSpeed > 2 ? 0.015 : 0);

      for (let p = 0; p < spec.pellets; p++) {
        this.spawnBullet(c.id, w.id, _vD, _vE, spread, spec);
      }
    } else {
      // Bot fires toward yaw/pitch with realistic bot spread
      const muzzleX = c.x - Math.sin(c.yaw) * 0.65;
      const muzzleY = c.y + (c.crouching ? 1.0 : 1.38);
      const muzzleZ = c.z - Math.cos(c.yaw) * 0.65;
      _vD.set(muzzleX, muzzleY, muzzleZ);

      const cosP = Math.cos(c.pitch);
      _vE.set(-Math.sin(c.yaw) * cosP, Math.sin(c.pitch), -Math.cos(c.yaw) * cosP).normalize();

      for (let p = 0; p < spec.pellets; p++) {
        this.spawnBullet(c.id, w.id, _vD, _vE, 0.048, spec);
      }
    }

    if (w.magAmmo === 0 && c.ammoReserve[spec.ammoType] > 0) {
      this.startReload(c);
    }
  }

  private spawnBullet(
    ownerId: string,
    weaponId: WeaponId,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    spread: number,
    spec: (typeof WEAPON_SPECS)[WeaponId]
  ): void {
    const slot = this.bullets.find((b) => !b.active);
    if (!slot) return;

    const sx = dir.x + (Math.random() - 0.5) * spread * 2;
    const sy = dir.y + (Math.random() - 0.5) * spread * 2;
    const sz = dir.z + (Math.random() - 0.5) * spread * 2;
    _vA.set(sx, sy, sz).normalize();

    slot.active = true;
    slot.ownerId = ownerId;
    slot.weaponId = weaponId;
    slot.x = origin.x;
    slot.y = origin.y;
    slot.z = origin.z;
    slot.vx = _vA.x * spec.bulletSpeed;
    slot.vy = _vA.y * spec.bulletSpeed;
    slot.vz = _vA.z * spec.bulletSpeed;
    slot.damage = spec.damage;
    slot.headshotMult = spec.headshotMult;
    slot.drop = spec.bulletDrop;
    slot.distanceTraveled = 0;
    slot.falloffStart = spec.rangeFalloffStart;
    slot.falloffEnd = spec.rangeFalloffEnd;

    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.lookAt(slot.x + _vA.x, slot.y + _vA.y, slot.z + _vA.z);
    slot.mesh.visible = true;
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
    scale = 0.45,
    life = 0.45,
    gravity = 5
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * speed;
      p.vy = Math.random() * speed * 0.9;
      p.vz = (Math.random() - 0.5) * speed;
      p.life = life * (0.7 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.scale = scale * (0.75 + Math.random() * 0.5);
      p.gravity = gravity;

      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.85;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(p.scale);
      p.mesh.visible = true;
      spawned++;
    }
  }

  private raycastWorldAndActors(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    ignoreId: string
  ): number | null {
    let closest = maxDist;
    let hit = false;

    // Colliders AABB ray test
    for (let i = 0; i < this.world.colliders.length; i++) {
      const c = this.world.colliders[i];
      const t = this.rayIntersectAABB(origin, dir, c);
      if (t !== null && t < closest) {
        closest = t;
        hit = true;
      }
    }

    // Combatant spheres approx
    for (let i = 0; i < this.allCombatants.length; i++) {
      const a = this.allCombatants[i];
      if (!a.alive || a.id === ignoreId) continue;
      const cx = a.x;
      const cy = a.y + 1.05;
      const cz = a.z;
      const ox = origin.x - cx;
      const oy = origin.y - cy;
      const oz = origin.z - cz;
      const b = ox * dir.x + oy * dir.y + oz * dir.z;
      const disc = b * b - (ox * ox + oy * oy + oz * oz - 0.55 * 0.55);
      if (disc >= 0) {
        const t = -b - Math.sqrt(disc);
        if (t > 0 && t < closest) {
          closest = t;
          hit = true;
        }
      }
    }

    return hit ? closest : null;
  }

  private rayIntersectAABB(
    o: THREE.Vector3,
    d: THREE.Vector3,
    b: ColliderBox
  ): number | null {
    let tmin = 0;
    let tmax = 9999;

    const invX = Math.abs(d.x) > 1e-6 ? 1 / d.x : 1e6;
    let t1 = (b.minX - o.x) * invX;
    let t2 = (b.maxX - o.x) * invX;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;

    const invY = Math.abs(d.y) > 1e-6 ? 1 / d.y : 1e6;
    t1 = (b.minY - o.y) * invY;
    t2 = (b.maxY - o.y) * invY;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;

    const invZ = Math.abs(d.z) > 1e-6 ? 1 / d.z : 1e6;
    t1 = (b.minZ - o.z) * invZ;
    t2 = (b.maxZ - o.z) * invZ;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;

    return tmin > 0 ? tmin : null;
  }

  private hasLineOfSight(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    _vA.set(bx - ax, by - ay, bz - az);
    const dist = _vA.length();
    if (dist < 0.5) return true;
    _vA.divideScalar(dist);
    _vB.set(ax, ay, az);

    // Check colliders
    for (let i = 0; i < this.world.colliders.length; i++) {
      const t = this.rayIntersectAABB(_vB, _vA, this.world.colliders[i]);
      if (t !== null && t < dist - 0.5) return false;
    }

    // Check terrain ridge occlusion in 6 samples
    for (let s = 1; s <= 6; s++) {
      const t = s / 7;
      const sx = THREE.MathUtils.lerp(ax, bx, t);
      const sy = THREE.MathUtils.lerp(ay, by, t);
      const sz = THREE.MathUtils.lerp(az, bz, t);
      if (this.world.groundHeightAt(sx, sz) > sy + 0.15) return false;
    }
    return true;
  }

  private resolveHorizontalCollisions(c: Combatant, radius = 0.42): void {
    const bodyMinY = c.y + 0.28;
    const bodyMaxY = c.y + (c.crouching ? 1.2 : 1.75);

    for (let i = 0; i < this.world.colliders.length; i++) {
      const b = this.world.colliders[i];
      if (b.isFloor) continue;
      if (bodyMaxY <= b.minY || bodyMinY >= b.maxY) continue;

      const closestX = THREE.MathUtils.clamp(c.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(c.z, b.minZ, b.maxZ);
      const dx = c.x - closestX;
      const dz = c.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = radius - dist;
          c.x += (dx / dist) * push;
          c.z += (dz / dist) * push;
        } else {
          // Inside box: push out nearest edge
          const penLeft = Math.abs(c.x - b.minX);
          const penRight = Math.abs(b.maxX - c.x);
          const penTop = Math.abs(c.z - b.minZ);
          const penBot = Math.abs(b.maxZ - c.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) c.x = b.minX - radius;
          else if (minPen === penRight) c.x = b.maxX + radius;
          else if (minPen === penTop) c.z = b.minZ - radius;
          else c.z = b.maxZ + radius;
        }
      }
    }

    // Clamp to island shoreline
    const dCenter = Math.hypot(c.x, c.z);
    if (dCenter > WORLD_PLAYABLE_RADIUS) {
      const sc = WORLD_PLAYABLE_RADIUS / dCenter;
      c.x *= sc;
      c.z *= sc;
    }
  }

  private syncCombatantTransform(c: Combatant): void {
    c.rig.root.position.set(c.x, c.y, c.z);
    c.rig.root.rotation.y = c.yaw;
    const crouchY = c.crouching ? -0.32 : 0;
    c.rig.torso.position.y = 0.88 + crouchY;
    c.rig.leftLeg.position.y = 0.88 + crouchY * 0.5;
    c.rig.rightLeg.position.y = 0.88 + crouchY * 0.5;

    const speed = Math.hypot(c.vx, c.vz);
    if (speed > 0.4) {
      const swing = Math.sin(c.walkCycle) * Math.min(0.65, speed * 0.09);
      c.rig.leftLeg.rotation.x = swing;
      c.rig.rightLeg.rotation.x = -swing;
    } else {
      c.rig.leftLeg.rotation.x *= 0.82;
      c.rig.rightLeg.rotation.x *= 0.82;
    }
  }

  private applyDamage(
    victim: Combatant,
    rawDmg: number,
    headshot: boolean,
    attackerId: string,
    weaponName: string,
    attackerX?: number,
    attackerZ?: number
  ): void {
    if (!victim.alive) return;

    let dmg = rawDmg;
    if (headshot) {
      if (victim.helmetLevel > 0 && victim.helmetDurability > 0) {
        const mult = victim.helmetLevel === 1 ? 0.7 : victim.helmetLevel === 2 ? 0.6 : 0.45;
        victim.helmetDurability = Math.max(0, victim.helmetDurability - dmg * 0.65);
        dmg *= mult;
        if (victim.helmetDurability <= 0) {
          victim.helmetLevel = 0;
          victim.rig.setArmor(0, victim.vestLevel);
        }
      }
    } else {
      if (victim.vestLevel > 0 && victim.vestDurability > 0) {
        const mult = victim.vestLevel === 1 ? 0.7 : victim.vestLevel === 2 ? 0.6 : 0.45;
        victim.vestDurability = Math.max(0, victim.vestDurability - dmg * 0.55);
        dmg *= mult;
        if (victim.vestDurability <= 0) {
          victim.vestLevel = 0;
          victim.rig.setArmor(victim.helmetLevel, 0);
        }
      }
    }

    victim.health = Math.max(0, victim.health - dmg);

    if (attackerId === 'player' && !victim.isPlayer) {
      this.damageDealt += Math.round(dmg);
      this.shotsHit++;
      this.hitMarkerTimer = 0.16;
      this.hitMarkerHeadshot = headshot;
      if (headshot) this.headshots++;
      tacticalAudio.playHitMarker(headshot);
      if (headshot || victim.health <= 0) {
        this.hitstopTimer = 0.036; // Crisp 36ms impact hitstop
      }
    }

    if (victim.isPlayer) {
      this.damageFlashTimer = 0.28;
      this.cameraShake = Math.min(0.55, this.cameraShake + 0.25);
      tacticalAudio.playDamageTaken();
      if (attackerX !== undefined && attackerZ !== undefined) {
        this.damageDirAngle = Math.atan2(attackerX - this.player.x, attackerZ - this.player.z);
      } else {
        this.damageDirAngle = null;
      }
    }

    if (victim.health <= 0) {
      this.eliminateCombatant(victim, attackerId, weaponName, headshot);
    }
  }

  private eliminateCombatant(
    victim: Combatant,
    attackerId: string,
    weaponName: string,
    headshot: boolean
  ): void {
    victim.alive = false;
    victim.rig.root.rotation.x = Math.PI * 0.48;
    victim.rig.root.position.y += 0.18;

    const attacker = this.allCombatants.find((a) => a.id === attackerId);
    const killerName = attacker ? attacker.name : 'BLUE ZONE';

    if (attackerId === 'player' && !victim.isPlayer) {
      this.kills++;
    }

    this.killFeed.unshift({
      id: this.killFeedSeq++,
      killer: killerName,
      victim: victim.name,
      weapon: weaponName,
      headshot,
      isPlayerInvolved: attackerId === 'player' || victim.isPlayer,
      timestamp: this.matchTime,
    });
    if (this.killFeed.length > 5) this.killFeed.pop();

    // Drop victim's weapon/medkit as loot
    if (!victim.isPlayer) {
      const vw = victim.slots[0];
      if (vw) {
        const desc: LootDescriptor = {
          uid: Date.now() + Math.floor(Math.random() * 10000),
          kind: 'weapon',
          weaponId: vw.id,
          label: WEAPON_SPECS[vw.id].name,
          sublabel: 'Eliminated Loot',
          x: victim.x,
          y: victim.y + 0.05,
          z: victim.z,
        };
        const mesh = createLootMesh(desc, this.textures);
        mesh.position.set(desc.x, desc.y, desc.z);
        this.scene.add(mesh);
        this.lootItems.push({ desc, mesh, collected: false });
      }
    }

    const aliveCount = this.allCombatants.filter((a) => a.alive).length;

    if (victim.isPlayer) {
      this.phase = 'gameover';
      this.releaseLock();
      this.matchStats = {
        placement: aliveCount + 1,
        totalPlayers: this.allCombatants.length,
        kills: this.kills,
        damageDealt: this.damageDealt,
        headshots: this.headshots,
        shotsFired: this.shotsFired,
        shotsHit: this.shotsHit,
        timeSurvived: this.matchTime,
        eliminatedBy: killerName,
      };
      this.emitHud();
      return;
    }

    if (aliveCount === 1 && this.player.alive) {
      this.phase = 'victory';
      this.releaseLock();
      this.matchStats = {
        placement: 1,
        totalPlayers: this.allCombatants.length,
        kills: this.kills,
        damageDealt: this.damageDealt,
        headshots: this.headshots,
        shotsFired: this.shotsFired,
        shotsHit: this.shotsHit,
        timeSurvived: this.matchTime,
      };
      this.emitHud();
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (!p.alive) return;

    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.muzzleTimer > 0) {
      p.muzzleTimer -= dt;
      if (p.muzzleTimer <= 0) p.rig.muzzleFlash.visible = false;
    }

    // Continuous fire for automatic weapons
    if (this.phase === 'playing' && this.mouseFireHeld && this.pointerLocked) {
      this.tryFireWeapon(p, false);
    }

    // Reload timer
    if (p.reloading) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        p.reloading = false;
        const w = p.slots[p.activeSlot];
        if (w) {
          const spec = WEAPON_SPECS[w.id];
          const needed = spec.magSize - w.magAmmo;
          const take = Math.min(needed, p.ammoReserve[spec.ammoType]);
          w.magAmmo += take;
          p.ammoReserve[spec.ammoType] -= take;
        }
      }
    }

    // Heal channel
    if (this.isHealing) {
      this.healTimer -= dt;
      if (this.healTimer <= 0) {
        this.isHealing = false;
        if (this.healKind === 'medkit' && this.medkits > 0) {
          this.medkits--;
          p.health = Math.min(100, p.health + 75);
        } else if (this.healKind === 'energy' && this.energies > 0) {
          this.energies--;
          p.boost = Math.min(100, p.boost + 45);
        }
        tacticalAudio.playHealComplete();
      }
    }

    // Energy Boost passive regeneration
    if (p.boost > 0) {
      p.boost = Math.max(0, p.boost - dt * 1.4);
      if (p.health < 100) {
        p.health = Math.min(100, p.health + dt * 2.8);
      }
    }

    // Input direction
    const fwd = (this.heldKeys.has('KeyW') ? 1 : 0) - (this.heldKeys.has('KeyS') ? 1 : 0);
    const strafe = (this.heldKeys.has('KeyD') ? 1 : 0) - (this.heldKeys.has('KeyA') ? 1 : 0);

    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    let moveX = -sinY * fwd + cosY * strafe;
    let moveZ = -cosY * fwd - sinY * strafe;
    const len = Math.hypot(moveX, moveZ);
    if (len > 0.01) {
      moveX /= len;
      moveZ /= len;
    }

    if (this.isParachuting) {
      const diving = this.heldKeys.has('Space');
      const glideSpeed = diving ? 15 : 12;
      const fallSpeed = diving ? -19 : -8.5;
      p.vx = THREE.MathUtils.lerp(p.vx, moveX * glideSpeed, 1 - Math.exp(-4 * dt));
      p.vz = THREE.MathUtils.lerp(p.vz, moveZ * glideSpeed, 1 - Math.exp(-4 * dt));
      p.vy = THREE.MathUtils.lerp(p.vy, fallSpeed, 1 - Math.exp(-5 * dt));

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += p.vy * dt;
      p.yaw = this.camYaw;

      const dCenter = Math.hypot(p.x, p.z);
      if (dCenter > WORLD_PLAYABLE_RADIUS - 6) {
        const sc = (WORLD_PLAYABLE_RADIUS - 6) / dCenter;
        p.x *= sc;
        p.z *= sc;
      }

      const groundY = this.world.surfaceHeightAt(p.x, p.z, p.y);
      if (p.y <= groundY + 0.15) {
        p.y = groundY;
        this.landFromParachute();
      }
      this.syncCombatantTransform(p);
      return;
    }

    // Ground locomotion
    const sprinting =
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight')) &&
      fwd > 0 &&
      !this.mouseAdsHeld &&
      !this.isHealing;
    if (sprinting && p.crouching) p.crouching = false;

    const boostMult = p.boost > 60 ? 1.08 : 1.0;
    const maxSpeed =
      (this.isHealing ? 2.1 : this.mouseAdsHeld ? 3.2 : p.crouching ? 3.8 : sprinting ? 8.6 : 5.7) *
      boostMult;

    p.vx = THREE.MathUtils.lerp(p.vx, moveX * maxSpeed, 1 - Math.exp(-14 * dt));
    p.vz = THREE.MathUtils.lerp(p.vz, moveZ * maxSpeed, 1 - Math.exp(-14 * dt));

    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this.resolveHorizontalCollisions(p, 0.42);

    // Gravity & surface snapping
    const floorY = this.world.surfaceHeightAt(p.x, p.z, p.y);
    p.vy -= 21 * dt;
    p.y += p.vy * dt;
    if (p.y <= floorY) {
      p.y = floorY;
      p.vy = 0;
    }

    // Character facing: always face camera aim yaw smoothly
    p.yaw = this.camYaw;

    // Footstep synth
    const horizSpeed = Math.hypot(p.vx, p.vz);
    if (horizSpeed > 0.6 && p.y <= floorY + 0.1) {
      p.walkCycle += dt * horizSpeed * 1.45;
      p.stepAccum += dt * horizSpeed;
      if (p.stepAccum > 2.35) {
        p.stepAccum = 0;
        tacticalAudio.playFootstep(sprinting);
      }
    }

    this.syncCombatantTransform(p);
  }

  private updateBots(dt: number): void {
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;

      b.fireCooldown = Math.max(0, b.fireCooldown - dt);
      if (b.muzzleTimer > 0) {
        b.muzzleTimer -= dt;
        if (b.muzzleTimer <= 0) b.rig.muzzleFlash.visible = false;
      }

      if (b.reloading) {
        b.reloadTimer -= dt;
        if (b.reloadTimer <= 0) {
          b.reloading = false;
          const w = b.slots[0];
          if (w) {
            const spec = WEAPON_SPECS[w.id];
            w.magAmmo = spec.magSize;
          }
        }
      }

      // Check Zone damage for bots
      const distZone = Math.hypot(b.x - this.zone.currentX, b.z - this.zone.currentZ);
      if (distZone > this.zone.currentRadius) {
        b.health -= this.zone.damagePerSec * dt;
        if (b.health <= 0) {
          this.eliminateCombatant(b, 'zone', 'Blue Zone', false);
          continue;
        }
      }

      // Scan for nearest visible target (player or another bot)
      let enemy: Combatant | null = null;
      let enemyDist = 92;
      for (let j = 0; j < this.allCombatants.length; j++) {
        const other = this.allCombatants[j];
        if (!other.alive || other.id === b.id) continue;
        if (other.isPlayer && this.isParachuting) continue;
        const d = Math.hypot(other.x - b.x, other.z - b.z);
        if (d < enemyDist) {
          if (this.hasLineOfSight(b.x, b.y + 1.4, b.z, other.x, other.y + 1.25, other.z)) {
            enemyDist = d;
            enemy = other;
          }
        }
      }

      let desiredVx = 0;
      let desiredVz = 0;

      if (enemy) {
        // Engage target: face target, strafe, crouch occasionally, burst fire
        const dx = enemy.x - b.x;
        const dz = enemy.z - b.z;
        const targetYaw = Math.atan2(-dx, -dz);
        const diff = Math.atan2(Math.sin(targetYaw - b.yaw), Math.cos(targetYaw - b.yaw));
        b.yaw += diff * (1 - Math.exp(-8 * dt));
        b.pitch = Math.atan2(enemy.y + 1.15 - (b.y + 1.35), Math.hypot(dx, dz));

        b.aiStateTimer -= dt;
        if (b.aiStateTimer <= 0) {
          b.aiStateTimer = 1.2 + Math.random() * 1.8;
          b.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
          b.crouching = Math.random() < 0.35;
        }

        // Strafe & maintain preferred range
        const strafeX = Math.cos(b.yaw) * b.aiStrafeDir;
        const strafeZ = -Math.sin(b.yaw) * b.aiStrafeDir;
        const pushFwd = enemyDist > 36 ? 0.55 : enemyDist < 14 ? -0.45 : 0;
        const fwdX = -Math.sin(b.yaw) * pushFwd;
        const fwdZ = -Math.cos(b.yaw) * pushFwd;

        desiredVx = (strafeX + fwdX) * 3.8;
        desiredVz = (strafeZ + fwdZ) * 3.8;

        if (b.fireCooldown <= 0 && Math.abs(diff) < 0.25) {
          this.tryFireWeapon(b, true);
          // Bot pacing between shots so combat feels fair & tactical
          b.fireCooldown = Math.max(b.fireCooldown, 0.28 + Math.random() * 0.38);
        }
      } else {
        // Patrol / Rotate toward Safe Zone
        b.crouching = false;
        b.pitch = 0;
        b.aiStateTimer -= dt;
        const distTarget = Math.hypot(b.aiTargetX - b.x, b.aiTargetZ - b.z);
        if (b.aiStateTimer <= 0 || distTarget < 3 || distZone > this.zone.currentRadius * 0.85) {
          b.aiStateTimer = 3.5 + Math.random() * 4.5;
          if (distZone > this.zone.currentRadius * 0.82) {
            // Head toward safe zone center with scatter
            b.aiTargetX = this.zone.nextX + (Math.random() - 0.5) * this.zone.nextRadius * 0.7;
            b.aiTargetZ = this.zone.nextZ + (Math.random() - 0.5) * this.zone.nextRadius * 0.7;
          } else {
            const ang = Math.random() * Math.PI * 2;
            const r = 15 + Math.random() * 28;
            b.aiTargetX = THREE.MathUtils.clamp(b.x + Math.cos(ang) * r, -155, 155);
            b.aiTargetZ = THREE.MathUtils.clamp(b.z + Math.sin(ang) * r, -155, 155);
          }
        }

        const dx = b.aiTargetX - b.x;
        const dz = b.aiTargetZ - b.z;
        const distT = Math.hypot(dx, dz);
        if (distT > 1) {
          const spd = distZone > this.zone.currentRadius * 0.85 ? 6.2 : 4.1;
          desiredVx = (dx / distT) * spd;
          desiredVz = (dz / distT) * spd;
          const targetYaw = Math.atan2(-dx, -dz);
          const diff = Math.atan2(Math.sin(targetYaw - b.yaw), Math.cos(targetYaw - b.yaw));
          b.yaw += diff * (1 - Math.exp(-5 * dt));
        }
      }

      b.vx = THREE.MathUtils.lerp(b.vx, desiredVx, 1 - Math.exp(-8 * dt));
      b.vz = THREE.MathUtils.lerp(b.vz, desiredVz, 1 - Math.exp(-8 * dt));
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      this.resolveHorizontalCollisions(b, 0.44);

      const floorY = this.world.surfaceHeightAt(b.x, b.z, b.y);
      b.y = THREE.MathUtils.lerp(b.y, floorY, 1 - Math.exp(-15 * dt));
      b.walkCycle += dt * Math.hypot(b.vx, b.vz) * 1.4;
      this.syncCombatantTransform(b);
    }
  }

  private updateBullets(dt: number): void {
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!b.active) continue;

      const prevX = b.x;
      const prevY = b.y;
      const prevZ = b.z;

      b.vy -= b.drop * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      const stepDist = Math.hypot(b.x - prevX, b.y - prevY, b.z - prevZ);
      b.distanceTraveled += stepDist;

      if (b.distanceTraveled > 360 || b.y < -5) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.lookAt(b.x + b.vx, b.y + b.vy, b.z + b.vz);

      // Check terrain hit
      const terrainY = this.world.groundHeightAt(b.x, b.z);
      if (b.y <= terrainY) {
        this.spawnParticles(b.x, terrainY + 0.08, b.z, 0x8f8266, 5, 4.5, 0.42, 0.35, 9);
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      // Check collider hit along segment
      _vA.set(b.x - prevX, b.y - prevY, b.z - prevZ);
      const segLen = _vA.length();
      if (segLen > 1e-5) {
        _vA.divideScalar(segLen);
        _vB.set(prevX, prevY, prevZ);
        let hitWorld = false;
        for (let cIdx = 0; cIdx < this.world.colliders.length; cIdx++) {
          const t = this.rayIntersectAABB(_vB, _vA, this.world.colliders[cIdx]);
          if (t !== null && t <= segLen) {
            const hx = prevX + _vA.x * t;
            const hy = prevY + _vA.y * t;
            const hz = prevZ + _vA.z * t;
            this.spawnParticles(hx, hy, hz, 0xd8c89c, 5, 5.0, 0.34, 0.28, 10);
            hitWorld = true;
            break;
          }
        }
        if (hitWorld) {
          b.active = false;
          b.mesh.visible = false;
          continue;
        }
      }

      // Check combatant hitboxes (Head sphere & Torso/Leg cylinder segment)
      for (let aIdx = 0; aIdx < this.allCombatants.length; aIdx++) {
        const a = this.allCombatants[aIdx];
        if (!a.alive || a.id === b.ownerId) continue;

        const crouchOff = a.crouching ? -0.35 : 0;
        const headY = a.y + 1.64 + crouchOff;
        const torsoLowY = a.y + 0.25;
        const torsoHighY = a.y + 1.45 + crouchOff;

        // Closest point on bullet segment to head
        const headDistSq = this.pointToSegmentDistSq(
          a.x,
          headY,
          a.z,
          prevX,
          prevY,
          prevZ,
          b.x,
          b.y,
          b.z
        );
        const isHead = headDistSq <= 0.22 * 0.22;

        let isBody = false;
        if (!isHead) {
          const midY = THREE.MathUtils.clamp(b.y, torsoLowY, torsoHighY);
          const bodyDistSq = this.pointToSegmentDistSq(
            a.x,
            midY,
            a.z,
            prevX,
            prevY,
            prevZ,
            b.x,
            b.y,
            b.z
          );
          isBody = bodyDistSq <= 0.38 * 0.38;
        }

        if (isHead || isBody) {
          const falloff =
            b.distanceTraveled <= b.falloffStart
              ? 1
              : Math.max(
                  0.45,
                  1 -
                    ((b.distanceTraveled - b.falloffStart) /
                      Math.max(1, b.falloffEnd - b.falloffStart)) *
                      0.55
                );
          const finalDmg = b.damage * falloff * (isHead ? b.headshotMult : 1);
          const attacker = this.allCombatants.find((o) => o.id === b.ownerId);

          this.spawnParticles(
            b.x,
            b.y,
            b.z,
            isHead ? 0xff4238 : 0xb32020,
            isHead ? 9 : 6,
            4.5,
            0.35,
            0.32,
            7
          );

          this.applyDamage(
            a,
            finalDmg,
            isHead,
            b.ownerId,
            WEAPON_SPECS[b.weaponId].name,
            attacker?.x,
            attacker?.z
          );

          b.active = false;
          b.mesh.visible = false;
          break;
        }
      }
    }
  }

  private pointToSegmentDistSq(
    px: number,
    py: number,
    pz: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): number {
    const vx = bx - ax;
    const vy = by - ay;
    const vz = bz - az;
    const wx = px - ax;
    const wy = py - ay;
    const wz = pz - az;
    const lenSq = vx * vx + vy * vy + vz * vz;
    const t = lenSq > 1e-6 ? THREE.MathUtils.clamp((wx * vx + wy * vy + wz * vz) / lenSq, 0, 1) : 0;
    const cx = ax + vx * t - px;
    const cy = ay + vy * t - py;
    const cz = az + vz * t - pz;
    return cx * cx + cy * cy + cz * cz;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.quaternion.copy(this.camera.quaternion);
      const t = p.life / p.maxLife;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = t * 0.8;
      p.mesh.scale.setScalar(p.scale * (1 + (1 - t) * 0.8));
    }
  }

  private updateZoneAndSupplyDrop(dt: number): void {
    this.zone.timerRemaining -= dt;

    if (!this.zone.shrinking) {
      if (this.zone.timerRemaining <= 0) {
        this.zone.shrinking = true;
        this.zone.timerRemaining = this.zoneShrinkDuration;
        this.zoneStartX = this.zone.currentX;
        this.zoneStartZ = this.zone.currentZ;
        this.zoneStartRadius = this.zone.currentRadius;
        this.showAnnouncement(`BLUE ZONE CLOSING — PHASE ${this.zone.phase}`);
      }
    } else {
      const progress = 1 - Math.max(0, this.zone.timerRemaining) / this.zoneShrinkDuration;
      this.zone.currentX = THREE.MathUtils.lerp(this.zoneStartX, this.zone.nextX, progress);
      this.zone.currentZ = THREE.MathUtils.lerp(this.zoneStartZ, this.zone.nextZ, progress);
      this.zone.currentRadius = THREE.MathUtils.lerp(
        this.zoneStartRadius,
        this.zone.nextRadius,
        progress
      );

      if (this.zone.timerRemaining <= 0) {
        this.zone.shrinking = false;
        this.zone.phase++;
        this.zone.timerRemaining = this.zoneWaitDuration;
        this.zone.damagePerSec = Math.min(14, this.zone.damagePerSec * 1.65);

        const nextRad = Math.max(18, this.zone.currentRadius * 0.56);
        const maxShift = (this.zone.currentRadius - nextRad) * 0.55;
        const ang = Math.random() * Math.PI * 2;
        this.zone.nextX = this.zone.currentX + Math.cos(ang) * maxShift;
        this.zone.nextZ = this.zone.currentZ + Math.sin(ang) * maxShift;
        this.zone.nextRadius = nextRad;
      }
    }

    this.updateBlueZoneVisual();

    // Player Blue Zone damage
    if (this.phase === 'playing' && this.player.alive) {
      const distP = Math.hypot(
        this.player.x - this.zone.currentX,
        this.player.z - this.zone.currentZ
      );
      if (distP > this.zone.currentRadius) {
        this.applyDamage(
          this.player,
          this.zone.damagePerSec * dt,
          false,
          'zone',
          'Blue Zone'
        );
      }
    }

    // Periodic Supply Drop Crate
    if (
      this.zone.phase >= 1 &&
      this.matchTime > 26 &&
      !this.supplyDropSpawnedPhases.has(this.zone.phase) &&
      this.zone.phase <= 3
    ) {
      this.supplyDropSpawnedPhases.add(this.zone.phase);
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * this.zone.nextRadius * 0.5;
      this.supplyDropState = {
        active: true,
        landed: false,
        looted: false,
        x: this.zone.nextX + Math.cos(ang) * r,
        y: 78,
        z: this.zone.nextZ + Math.sin(ang) * r,
        smokeAccum: 0,
      };
      this.supplyCrateMesh.visible = true;
      this.showAnnouncement('AIRDROP INBOUND — CHECK MINIMAP FOR CRATE');
    }

    if (this.supplyDropState.active) {
      const sd = this.supplyDropState;
      const groundY = this.world.groundHeightAt(sd.x, sd.z);
      if (!sd.landed) {
        sd.y -= 7.5 * dt;
        if (sd.y <= groundY) {
          sd.y = groundY;
          sd.landed = true;
        }
      } else if (!sd.looted) {
        sd.smokeAccum += dt;
        if (sd.smokeAccum > 0.14) {
          sd.smokeAccum = 0;
          this.spawnParticles(sd.x, sd.y + 1.4, sd.z, 0xd9382c, 1, 1.4, 1.35, 1.8, -2.5);
        }
      }
      this.supplyCrateMesh.position.set(sd.x, sd.y, sd.z);
    }
  }

  private updateBlueZoneVisual(): void {
    this.world.blueZoneMesh.position.x = this.zone.currentX;
    this.world.blueZoneMesh.position.z = this.zone.currentZ;
    this.world.blueZoneMesh.scale.set(this.zone.currentRadius, 1, this.zone.currentRadius);
  }

  private updateCamera(dt: number, elapsed: number): void {
    if (this.phase === 'title') {
      // Sweeping golden-hour valley orbit on Title Screen
      const orbitAng = elapsed * 0.085;
      const r = 46;
      this.camera.position.set(
        Math.cos(orbitAng) * r,
        19 + Math.sin(elapsed * 0.25) * 2.5,
        Math.sin(orbitAng) * r
      );
      this.camera.lookAt(0, 6.5, 0);
      this.fppWeaponHolder.visible = false;
      this.player.rig.root.visible = true;
      return;
    }

    // Recover recoil smoothly
    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 11, dt);
    this.recoilYawOffset = THREE.MathUtils.damp(this.recoilYawOffset, 0, 11, dt);
    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 12, dt);

    const activeW = this.player.slots[this.player.activeSlot];
    const isAds = this.mouseAdsHeld && !this.isParachuting && this.phase === 'playing';
    const scope = activeW?.scope ?? 'none';

    const targetFov = this.isParachuting
      ? 78
      : isAds
        ? scope === '4x'
          ? 20
          : scope === 'red_dot'
            ? 48
            : 54
        : 68;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 14, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const yaw = this.camYaw + this.recoilYawOffset;
    const pitch = THREE.MathUtils.clamp(this.camPitch + this.recoilPitchOffset, -1.28, 1.2);
    const crouchOff = this.player.crouching ? -0.45 : 0;
    const eyeY = this.player.y + 1.56 + crouchOff;

    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.14;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.14;

    if (this.perspective === 'fpp' || (isAds && !this.isParachuting)) {
      // Crisp First-Person / Scoped ADS Camera
      this.player.rig.root.visible = false;
      const show4xOverlay = isAds && scope === '4x';
      this.fppWeaponHolder.visible = !show4xOverlay && !this.isParachuting && !!activeW;

      this.camera.position.set(this.player.x + shakeX, eyeY + shakeY, this.player.z);
      _qA.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      this.camera.quaternion.copy(_qA);

      // Subtle weapon ADS & walk bob
      const speed = Math.hypot(this.player.vx, this.player.vz);
      const bob = Math.sin(this.player.walkCycle) * Math.min(0.014, speed * 0.002);
      const targetX = isAds ? 0.0 : 0.22;
      const targetY = isAds ? -0.145 : -0.21 + bob;
      const targetZ = isAds ? -0.34 : -0.44;
      this.fppWeaponHolder.position.x = THREE.MathUtils.damp(this.fppWeaponHolder.position.x, targetX, 16, dt);
      this.fppWeaponHolder.position.y = THREE.MathUtils.damp(this.fppWeaponHolder.position.y, targetY, 16, dt);
      this.fppWeaponHolder.position.z = THREE.MathUtils.damp(this.fppWeaponHolder.position.z, targetZ, 16, dt);
    } else {
      // Authentic PUBG Third-Person Over-Shoulder Camera with Terrain/Wall Collision Pull-in
      this.player.rig.root.visible = true;
      this.fppWeaponHolder.visible = false;

      const camDist = this.isParachuting ? 7.2 : 3.3;
      const rightShoulder = this.isParachuting ? 0 : 0.62;

      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);

      // Pivot slightly above right shoulder
      const pivotX = this.player.x + cosY * rightShoulder;
      const pivotY = eyeY + 0.14;
      const pivotZ = this.player.z - sinY * rightShoulder;

      const backX = sinY * cosP;
      const backY = -sinP;
      const backZ = cosY * cosP;

      let camX = pivotX + backX * camDist;
      let camY = pivotY + backY * camDist;
      let camZ = pivotZ + backZ * camDist;

      // Prevent camera from clipping below terrain
      const camGround = this.world.groundHeightAt(camX, camZ) + 0.45;
      if (camY < camGround) camY = camGround;

      this.camera.position.set(camX + shakeX, camY + shakeY, camZ);
      this.camera.lookAt(pivotX - sinY * 18, pivotY + sinP * 18, pivotZ - cosY * 18);
    }

    // Keep Directional Sun Shadow Frustum centered on player for crisp shadows everywhere
    const snap = 2;
    const sx = Math.round(this.player.x / snap) * snap;
    const sz = Math.round(this.player.z / snap) * snap;
    this.sunLight.target.position.set(sx, 4, sz);
    this.sunLight.position.set(sx + 80, 95, sz - 75);
  }

  private emitHud(): void {
    const activeW = this.player.slots[this.player.activeSlot];
    const nearby = this.phase === 'playing' ? this.findNearbyLoot() : null;
    const distZone = Math.hypot(
      this.player.x - this.zone.currentX,
      this.player.z - this.zone.currentZ
    );
    const speed = Math.hypot(this.player.vx, this.player.vz);
    const spec = activeW ? WEAPON_SPECS[activeW.id] : null;
    const spreadPx = spec
      ? ((this.mouseAdsHeld ? spec.spreadAds : spec.spreadBase) + speed * 0.0025 + this.recoilPitchOffset * 0.6) *
        520
      : 10;

    // Check supply drop prompt override
    let nearbyDesc: LootDescriptor | null = nearby ? nearby.desc : null;
    if (
      !nearbyDesc &&
      this.phase === 'playing' &&
      this.supplyDropState.active &&
      this.supplyDropState.landed &&
      !this.supplyDropState.looted
    ) {
      const sdDist = Math.hypot(
        this.supplyDropState.x - this.player.x,
        this.supplyDropState.z - this.player.z
      );
      if (sdDist < 3.6) {
        nearbyDesc = {
          uid: -1,
          kind: 'weapon',
          label: 'AIRDROP SUPPLY CRATE',
          sublabel: 'AWM + Lv.3 Helmet & Vest',
          x: this.supplyDropState.x,
          y: this.supplyDropState.y,
          z: this.supplyDropState.z,
        };
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      pointerLocked: this.pointerLocked,
      perspective: this.perspective,
      isAds: this.mouseAdsHeld && !this.isParachuting && this.phase === 'playing',
      activeScope: activeW?.scope ?? 'none',
      isParachuting: this.isParachuting,
      altitude: Math.max(0, Math.round(this.player.y - this.world.groundHeightAt(this.player.x, this.player.z))),
      health: Math.ceil(this.player.health),
      boost: Math.round(this.player.boost),
      helmetLevel: this.player.helmetLevel,
      helmetDurability: Math.round(this.player.helmetDurability),
      vestLevel: this.player.vestLevel,
      vestDurability: Math.round(this.player.vestDurability),
      medkits: this.medkits,
      energies: this.energies,
      isHealing: this.isHealing,
      healProgress: this.isHealing
        ? 1 - this.healTimer / (this.healKind === 'medkit' ? 3.0 : 2.0)
        : 0,
      isReloading: this.player.reloading,
      reloadProgress:
        this.player.reloading && spec
          ? 1 - this.player.reloadTimer / spec.reloadTime
          : 0,
      activeSlot: this.player.activeSlot,
      slots: [
        this.player.slots[0] ? { ...this.player.slots[0]! } : null,
        this.player.slots[1] ? { ...this.player.slots[1]! } : null,
      ],
      ammoReserve: { ...this.player.ammoReserve },
      aliveCount: this.allCombatants.filter((a) => a.alive).length,
      totalPlayers: this.allCombatants.length,
      kills: this.kills,
      damageDealt: this.damageDealt,
      compassYaw: this.camYaw,
      crosshairSpread: Math.max(4, Math.min(48, spreadPx)),
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      damageFlashTimer: this.damageFlashTimer,
      damageDirAngle: this.damageDirAngle,
      outsideZone: distZone > this.zone.currentRadius,
      nearbyLoot: nearbyDesc,
      killFeed: [...this.killFeed],
      zone: { ...this.zone },
      playerPos: { x: this.player.x, z: this.player.z, yaw: this.camYaw },
      supplyDropPos: this.supplyDropState.active && !this.supplyDropState.looted
        ? { x: this.supplyDropState.x, z: this.supplyDropState.z, active: true }
        : null,
      muted: tacticalAudio.isMuted(),
      announcement: this.announcement,
      matchStats: this.matchStats,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextTick();
      return;
    }

    const elapsed = now * 0.001;
    this.world.grassUniforms.uTime.value = elapsed;
    this.world.blueZoneUniforms.uTime.value = elapsed;

    // Gentle float rotation on ground loot
    for (let i = 0; i < this.lootItems.length; i++) {
      const l = this.lootItems[i];
      if (!l.collected) {
        l.mesh.rotation.y = elapsed * 0.8 + i;
      }
    }

    if (this.phase === 'playing' || this.phase === 'dropping') {
      this.matchTime += dt;
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
      if (this.announcementTimer > 0) {
        this.announcementTimer -= dt;
        if (this.announcementTimer <= 0) this.announcement = null;
      }

      this.updatePlayer(dt);
      this.updateBots(dt);
      this.updateBullets(dt);
      this.updateParticles(dt);
      this.updateZoneAndSupplyDrop(dt);
    }

    this.updateCamera(dt, elapsed);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.releaseLock();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
