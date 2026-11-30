export type GamePhase = 'title' | 'dropping' | 'playing' | 'paused' | 'victory' | 'gameover';

export type PerspectiveMode = 'tpp' | 'fpp';

export type WeaponId = 'm416' | 'ump45' | 'kar98k' | 's1897' | 'awm' | 'p1911';

export type ScopeType = 'none' | 'red_dot' | '4x';

export type AmmoType = '5.56mm' | '45acp' | '7.62mm' | '12ga' | '300mag';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  category: 'AR' | 'SMG' | 'SR' | 'SG' | 'HG';
  ammoType: AmmoType;
  damage: number;
  headshotMult: number;
  fireRateRpm: number;
  magSize: number;
  reloadTime: number;
  bulletSpeed: number;
  bulletDrop: number;
  spreadBase: number;
  spreadAds: number;
  recoilPitch: number;
  recoilYaw: number;
  pellets: number;
  auto: boolean;
  rangeFalloffStart: number;
  rangeFalloffEnd: number;
  defaultScope: ScopeType;
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  m416: {
    id: 'm416',
    name: 'M416',
    category: 'AR',
    ammoType: '5.56mm',
    damage: 36,
    headshotMult: 2.3,
    fireRateRpm: 700,
    magSize: 30,
    reloadTime: 2.1,
    bulletSpeed: 290,
    bulletDrop: 6.5,
    spreadBase: 0.026,
    spreadAds: 0.0028,
    recoilPitch: 0.015,
    recoilYaw: 0.007,
    pellets: 1,
    auto: true,
    rangeFalloffStart: 80,
    rangeFalloffEnd: 220,
    defaultScope: 'red_dot',
  },
  ump45: {
    id: 'ump45',
    name: 'UMP45',
    category: 'SMG',
    ammoType: '45acp',
    damage: 31,
    headshotMult: 2.0,
    fireRateRpm: 650,
    magSize: 25,
    reloadTime: 1.8,
    bulletSpeed: 215,
    bulletDrop: 9.0,
    spreadBase: 0.022,
    spreadAds: 0.0045,
    recoilPitch: 0.011,
    recoilYaw: 0.006,
    pellets: 1,
    auto: true,
    rangeFalloffStart: 45,
    rangeFalloffEnd: 130,
    defaultScope: 'red_dot',
  },
  kar98k: {
    id: 'kar98k',
    name: 'Kar98k',
    category: 'SR',
    ammoType: '7.62mm',
    damage: 78,
    headshotMult: 2.5,
    fireRateRpm: 42,
    magSize: 5,
    reloadTime: 2.6,
    bulletSpeed: 370,
    bulletDrop: 4.8,
    spreadBase: 0.045,
    spreadAds: 0.0005,
    recoilPitch: 0.042,
    recoilYaw: 0.01,
    pellets: 1,
    auto: false,
    rangeFalloffStart: 160,
    rangeFalloffEnd: 320,
    defaultScope: '4x',
  },
  s1897: {
    id: 's1897',
    name: 'S1897',
    category: 'SG',
    ammoType: '12ga',
    damage: 20,
    headshotMult: 1.6,
    fireRateRpm: 72,
    magSize: 5,
    reloadTime: 2.3,
    bulletSpeed: 175,
    bulletDrop: 12.0,
    spreadBase: 0.068,
    spreadAds: 0.042,
    recoilPitch: 0.048,
    recoilYaw: 0.016,
    pellets: 8,
    auto: false,
    rangeFalloffStart: 16,
    rangeFalloffEnd: 48,
    defaultScope: 'none',
  },
  awm: {
    id: 'awm',
    name: 'AWM',
    category: 'SR',
    ammoType: '300mag',
    damage: 112,
    headshotMult: 2.6,
    fireRateRpm: 36,
    magSize: 5,
    reloadTime: 2.8,
    bulletSpeed: 420,
    bulletDrop: 3.2,
    spreadBase: 0.05,
    spreadAds: 0.0002,
    recoilPitch: 0.055,
    recoilYaw: 0.012,
    pellets: 1,
    auto: false,
    rangeFalloffStart: 220,
    rangeFalloffEnd: 380,
    defaultScope: '4x',
  },
  p1911: {
    id: 'p1911',
    name: 'P1911',
    category: 'HG',
    ammoType: '45acp',
    damage: 28,
    headshotMult: 2.0,
    fireRateRpm: 340,
    magSize: 12,
    reloadTime: 1.5,
    bulletSpeed: 195,
    bulletDrop: 10.0,
    spreadBase: 0.025,
    spreadAds: 0.005,
    recoilPitch: 0.018,
    recoilYaw: 0.008,
    pellets: 1,
    auto: false,
    rangeFalloffStart: 30,
    rangeFalloffEnd: 90,
    defaultScope: 'none',
  },
};

export interface WeaponInstance {
  id: WeaponId;
  magAmmo: number;
  scope: ScopeType;
}

export type LootKind =
  | 'weapon'
  | 'ammo'
  | 'helmet'
  | 'vest'
  | 'medkit'
  | 'energy'
  | 'scope';

export interface LootDescriptor {
  uid: number;
  kind: LootKind;
  label: string;
  sublabel: string;
  weaponId?: WeaponId;
  ammoType?: AmmoType;
  amount?: number;
  tier?: 1 | 2 | 3;
  scopeType?: ScopeType;
  x: number;
  y: number;
  z: number;
}

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  isPlayerInvolved: boolean;
  timestamp: number;
}

export interface ZoneState {
  phase: number;
  currentX: number;
  currentZ: number;
  currentRadius: number;
  nextX: number;
  nextZ: number;
  nextRadius: number;
  shrinking: boolean;
  timerRemaining: number;
  damagePerSec: number;
}

export interface MatchStats {
  placement: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  timeSurvived: number;
  eliminatedBy?: string;
}

export interface MinimapActor {
  x: number;
  z: number;
  yaw: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  pointerLocked: boolean;
  perspective: PerspectiveMode;
  isAds: boolean;
  activeScope: ScopeType;
  isParachuting: boolean;
  altitude: number;
  health: number;
  boost: number;
  helmetLevel: 0 | 1 | 2 | 3;
  helmetDurability: number;
  vestLevel: 0 | 1 | 2 | 3;
  vestDurability: number;
  medkits: number;
  energies: number;
  isHealing: boolean;
  healProgress: number;
  isReloading: boolean;
  reloadProgress: number;
  activeSlot: 0 | 1;
  slots: [WeaponInstance | null, WeaponInstance | null];
  ammoReserve: Record<AmmoType, number>;
  aliveCount: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  compassYaw: number;
  crosshairSpread: number;
  hitMarkerTimer: number;
  hitMarkerHeadshot: boolean;
  damageFlashTimer: number;
  damageDirAngle: number | null;
  outsideZone: boolean;
  nearbyLoot: LootDescriptor | null;
  killFeed: KillFeedItem[];
  zone: ZoneState;
  playerPos: MinimapActor;
  supplyDropPos: { x: number; z: number; active: boolean } | null;
  muted: boolean;
  announcement: string | null;
  matchStats: MatchStats | null;
}
