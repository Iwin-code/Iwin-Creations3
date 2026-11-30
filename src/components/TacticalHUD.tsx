import React, { useEffect, useRef } from 'react';
import { Crosshair, Heart, Shield, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot, WEAPON_SPECS } from '../game/types';
import { WORLD_PLAYABLE_RADIUS } from '../game/world';

interface TacticalHUDProps {
  hud: HudSnapshot;
  onInitMinimapTerrain: (canvas: HTMLCanvasElement) => void;
  onRequestPointerLock: () => void;
  onToggleMute: () => void;
}

const COMPASS_MARKS: Array<{ deg: number; label: string }> = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

export const TacticalHUD: React.FC<TacticalHUDProps> = ({
  hud,
  onInitMinimapTerrain,
  onRequestPointerLock,
  onToggleMute,
}) => {
  const terrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainInitializedRef = useRef(false);

  useEffect(() => {
    if (terrainCanvasRef.current && !terrainInitializedRef.current) {
      terrainInitializedRef.current = true;
      onInitMinimapTerrain(terrainCanvasRef.current);
    }
  }, [onInitMinimapTerrain]);

  // Draw dynamic minimap entities (zones, supply drop, player directional arrow)
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const span = WORLD_PLAYABLE_RADIUS * 2.15;
    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx / span) + 0.5) * w,
      ((wz / span) + 0.5) * h,
    ];
    const scale = w / span;

    // Next Safe Zone (White circle)
    const [nx, ny] = toPx(hud.zone.nextX, hud.zone.nextZ);
    ctx.strokeStyle = 'rgba(245, 247, 242, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(nx, ny, Math.max(2, hud.zone.nextRadius * scale), 0, Math.PI * 2);
    ctx.stroke();

    // Current Blue Zone (Electric Blue circle)
    const [zx, zy] = toPx(hud.zone.currentX, hud.zone.currentZ);
    ctx.strokeStyle = 'rgba(64, 156, 255, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(zx, zy, Math.max(2, hud.zone.currentRadius * scale), 0, Math.PI * 2);
    ctx.stroke();

    // Supply Drop Marker
    if (hud.supplyDropPos?.active) {
      const [sx, sy] = toPx(hud.supplyDropPos.x, hud.supplyDropPos.z);
      ctx.fillStyle = '#e03e36';
      ctx.fillRect(sx - 4, sy - 4, 8, 8);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - 4, sy - 4, 8, 8);
    }

    // Player Position & View Cone
    const [px, py] = toPx(hud.playerPos.x, hud.playerPos.z);
    ctx.save();
    ctx.translate(px, py);
    // In Three.js, forward is (-sin(yaw), -cos(yaw)) in (x, z)
    const angle = -hud.playerPos.yaw;
    ctx.rotate(angle);

    // Subtle FOV cone
    ctx.fillStyle = 'rgba(232, 168, 56, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -22);
    ctx.lineTo(10, -22);
    ctx.closePath();
    ctx.fill();

    // Player chevron
    ctx.fillStyle = '#e8a838';
    ctx.strokeStyle = '#111315';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 4.5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [hud.playerPos, hud.zone, hud.supplyDropPos]);

  const activeWeapon = hud.slots[hud.activeSlot];
  const activeSpec = activeWeapon ? WEAPON_SPECS[activeWeapon.id] : null;
  const is4xScoped = hud.isAds && hud.activeScope === '4x';

  // Compass heading (0 = North = -Z)
  const rawDeg = ((-hud.compassYaw * 180) / Math.PI) % 360;
  const headingDeg = Math.round((rawDeg + 360) % 360);

  const zoneMinutes = Math.floor(Math.max(0, hud.zone.timerRemaining) / 60);
  const zoneSeconds = Math.floor(Math.max(0, hud.zone.timerRemaining) % 60);
  const zoneTimerStr = `${zoneMinutes}:${zoneSeconds.toString().padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Blue Zone Screen Vignette Warning */}
      {hud.outsideZone && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 95px rgba(34, 128, 255, 0.55)',
          }}
        />
      )}

      {/* Damage Flash Vignette */}
      {hud.damageFlashTimer > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(210, 38, 38, ${Math.min(0.75, hud.damageFlashTimer * 2.5)})`,
          }}
        />
      )}

      {/* 4x ACOG MIL-DOT Scope Overlay */}
      {is4xScoped && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at center, transparent 27%, rgba(5, 7, 8, 0.98) 31%)',
            }}
          />
          <svg
            viewBox="0 0 200 200"
            className="absolute w-[min(62vh,62vw)] h-[min(62vh,62vw)]"
          >
            <circle cx="100" cy="100" r="96" fill="none" stroke="#111" strokeWidth="3" />
            <line x1="10" y1="100" x2="190" y2="100" stroke="#141414" strokeWidth="0.9" />
            <line x1="100" y1="10" x2="100" y2="190" stroke="#141414" strokeWidth="0.9" />
            {/* BDC Chevron & Mil-Dots */}
            <polygon points="100,96 95,103 105,103" fill="none" stroke="#ff3c28" strokeWidth="1.4" />
            {[112, 122, 132, 142].map((yPos) => (
              <g key={yPos}>
                <line x1="96" y1={yPos} x2="104" y2={yPos} stroke="#141414" strokeWidth="1" />
                <circle cx="100" cy={yPos} r="1.1" fill="#141414" />
              </g>
            ))}
            {[60, 72, 84, 116, 128, 140].map((xPos) => (
              <circle key={xPos} cx={xPos} cy="100" r="1" fill="#141414" />
            ))}
          </svg>
        </div>
      )}

      {/* Center Dynamic Crosshair (hidden during 4x scope or parachute) */}
      {!is4xScoped && !hud.isParachuting && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {hud.isAds && hud.activeScope === 'red_dot' ? (
            <div className="w-2 h-2 rounded-full bg-[#ff3b2f] shadow-[0_0_6px_#ff3b2f]" />
          ) : (
            <div className="relative flex items-center justify-center">
              <div className="w-1 h-1 bg-[#f5f7f2]/90" />
              <div
                className="absolute w-2.5 h-[1.5px] bg-[#f5f7f2]"
                style={{ transform: `translateX(${-hud.crosshairSpread - 6}px)` }}
              />
              <div
                className="absolute w-2.5 h-[1.5px] bg-[#f5f7f2]"
                style={{ transform: `translateX(${hud.crosshairSpread + 6}px)` }}
              />
              <div
                className="absolute w-[1.5px] h-2.5 bg-[#f5f7f2]"
                style={{ transform: `translateY(${-hud.crosshairSpread - 6}px)` }}
              />
              <div
                className="absolute w-[1.5px] h-2.5 bg-[#f5f7f2]"
                style={{ transform: `translateY(${hud.crosshairSpread + 6}px)` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Crisp Hitmarker X */}
      {hud.hitMarkerTimer > 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <svg viewBox="0 0 40 40" className="w-8 h-8">
            <g
              stroke={hud.hitMarkerHeadshot ? '#ff3b2f' : '#ffffff'}
              strokeWidth="2.4"
              strokeLinecap="square"
            >
              <line x1="7" y1="7" x2="14" y2="14" />
              <line x1="33" y1="7" x2="26" y2="14" />
              <line x1="7" y1="33" x2="14" y2="26" />
              <line x1="33" y1="33" x2="26" y2="26" />
            </g>
          </svg>
        </div>
      )}

      {/* TOP BAR: Compass + Alive/Kills + Mute */}
      <div className="relative flex items-start justify-between px-4 pt-3">
        {/* Top-Left: Perspective & Audio Quick Controls */}
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 bg-[#0e1114]/85 border border-[#2c3136] text-[11px] font-mono-tech tracking-wider text-[#cfd4c8]">
            {hud.perspective.toUpperCase()} · [V]
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className="pointer-events-auto p-1.5 bg-[#0e1114]/85 border border-[#2c3136] text-[#cfd4c8] hover:text-[#e8a838] cursor-pointer"
            title="Toggle Audio (M)"
          >
            {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Top-Center: Tactical Compass Tape */}
        <div className="flex flex-col items-center">
          <div className="w-72 sm:w-96 h-7 bg-[#0e1114]/82 border-b border-[#343a40] relative overflow-hidden flex items-center justify-center">
            <div className="absolute top-0 w-0.5 h-2 bg-[#e8a838]" />
            {COMPASS_MARKS.map((m) => {
              let diff = m.deg - headingDeg;
              if (diff > 180) diff -= 360;
              if (diff < -180) diff += 360;
              if (Math.abs(diff) > 75) return null;
              const px = diff * 2.2;
              return (
                <div
                  key={m.label}
                  className="absolute text-[11px] font-mono-tech font-bold tracking-wider"
                  style={{
                    transform: `translateX(${px}px)`,
                    color: m.label === 'N' ? '#e8a838' : '#dde1d6',
                  }}
                >
                  {m.label}
                </div>
              );
            })}
          </div>
          <div className="px-2 py-0.5 bg-[#0e1114]/88 text-[11px] font-mono-tech tabular-nums text-[#e8a838]">
            {headingDeg.toString().padStart(3, '0')}°
          </div>
        </div>

        {/* Top-Right: PUBG Alive / Kills Counter + Kill Feed */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-stretch font-tactical font-bold tracking-wider">
            <div className="flex items-center bg-[#0e1114]/90 border border-[#2c3136]">
              <span className="px-2.5 py-1 text-xl leading-none text-[#f4f6f0] tabular-nums">
                {hud.aliveCount}
              </span>
              <span className="px-2 py-1 text-xs uppercase bg-[#272c30] text-[#b4bab0]">
                ALIVE
              </span>
            </div>
            <div className="flex items-center ml-1.5 bg-[#0e1114]/90 border border-[#2c3136]">
              <span className="px-2.5 py-1 text-xl leading-none text-[#e8a838] tabular-nums">
                {hud.kills}
              </span>
              <span className="px-2 py-1 text-xs uppercase bg-[#272c30] text-[#b4bab0]">
                KILLS
              </span>
            </div>
          </div>

          {/* Compact Kill Feed */}
          <div className="flex flex-col items-end gap-1">
            {hud.killFeed.map((kf) => (
              <div
                key={kf.id}
                className="px-2.5 py-0.5 text-[11px] font-mono-tech bg-[#0e1114]/82 border-r-2"
                style={{
                  borderColor: kf.isPlayerInvolved ? '#e8a838' : '#535a60',
                }}
              >
                <span className={kf.killer === 'YOU' ? 'text-[#e8a838] font-bold' : 'text-[#dde1d6]'}>
                  {kf.killer}
                </span>
                <span className="mx-1.5 text-[#8c938c]">
                  [{kf.weapon}
                  {kf.headshot ? ' HS' : ''}]
                </span>
                <span className={kf.victim === 'YOU' ? 'text-[#e0483e] font-bold' : 'text-[#cfd4c8]'}>
                  {kf.victim}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tactical Announcement Banner */}
      {hud.announcement && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 px-5 py-1.5 bg-[#0e1114]/90 border border-[#e8a838]/70 text-xs font-tactical font-bold tracking-[0.18em] text-[#f5d07a] uppercase">
          {hud.announcement}
        </div>
      )}

      {/* Pointer Lock Helper Banner */}
      {!hud.pointerLocked && (hud.phase === 'playing' || hud.phase === 'dropping') && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={onRequestPointerLock}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#e8a838] hover:bg-[#f2b84b] text-[#111315] font-tactical font-extrabold text-sm tracking-[0.14em] uppercase cursor-pointer shadow-lg"
          >
            <Crosshair className="w-4 h-4" />
            <span>CLICK TO LOCK AIM · ESC PAUSE</span>
          </button>
        </div>
      )}

      {/* Parachute Altitude Indicator */}
      {hud.isParachuting && (
        <div className="absolute bottom-32 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
          <div className="px-4 py-1.5 bg-[#0e1114]/90 border border-[#e8a838] font-mono-tech text-xs tracking-wider text-[#f2f4ef] tabular-nums">
            ALTITUDE: <span className="text-[#e8a838] font-bold">{hud.altitude}m</span> · HOLD [SPACE] DIVE
          </div>
        </div>
      )}

      {/* Healing / Reloading Progress Bar */}
      {(hud.isHealing || hud.isReloading) && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 w-52 bg-[#0e1114]/90 border border-[#343a40] p-2">
          <div className="flex justify-between text-[11px] font-mono-tech text-[#e2e5dc] mb-1">
            <span>{hud.isHealing ? 'APPLYING MEDICAL' : 'RELOADING'}</span>
            <span className="tabular-nums">
              {Math.round((hud.isHealing ? hud.healProgress : hud.reloadProgress) * 100)}%
            </span>
          </div>
          <div className="h-1.5 w-full bg-[#24282c]">
            <div
              className="h-full bg-[#e8a838]"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(0, (hud.isHealing ? hud.healProgress : hud.reloadProgress) * 100)
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Proximity Loot Prompt */}
      {hud.nearbyLoot && !hud.isParachuting && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-[#0e1114]/92 border border-[#e8a838] flex items-center gap-2.5">
          <span className="px-1.5 py-0.5 bg-[#e8a838] text-[#111315] font-mono-tech font-bold text-xs">
            F
          </span>
          <div className="text-xs font-tactical tracking-wide">
            <span className="text-[#f4f6f0] font-bold uppercase">{hud.nearbyLoot.label}</span>
            {hud.nearbyLoot.sublabel && (
              <span className="ml-2 text-[#a7ada2]">{hud.nearbyLoot.sublabel}</span>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM-RIGHT: Minimap + Blue Zone Timer */}
      <div className="absolute bottom-3 right-3 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-2 px-2.5 py-1 bg-[#0e1114]/88 border border-[#2c3136] text-[11px] font-mono-tech tabular-nums">
          <span className={hud.zone.shrinking ? 'text-[#4aa3ff] font-bold' : 'text-[#cfd4c8]'}>
            {hud.zone.shrinking ? `SHRINKING P${hud.zone.phase}` : `PHASE ${hud.zone.phase}`}
          </span>
          <span className="text-[#f2f4ef] font-bold">{zoneTimerStr}</span>
        </div>
        <div className="relative w-[152px] h-[152px] border border-[#3a4046] bg-[#161b1e] overflow-hidden">
          <canvas
            ref={terrainCanvasRef}
            width={152}
            height={152}
            className="absolute inset-0 w-full h-full"
          />
          <canvas
            ref={overlayCanvasRef}
            width={152}
            height={152}
            className="absolute inset-0 w-full h-full"
          />
        </div>
      </div>

      {/* BOTTOM-CENTER: Compact PUBG Health, Armor, Meds & Weapon Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-end gap-3">
        {/* Meds & Armor Cluster */}
        <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 bg-[#0e1114]/88 border border-[#2c3136] text-[11px] font-mono-tech">
          <div className="flex items-center gap-1" title="Helmet Level">
            <Shield className="w-3.5 h-3.5 text-[#9eb5cc]" />
            <span className={hud.helmetLevel > 0 ? 'text-[#f2f4ef]' : 'text-[#5b6268]'}>
              H{hud.helmetLevel}
            </span>
          </div>
          <div className="flex items-center gap-1" title="Vest Level">
            <Shield className="w-3.5 h-3.5 text-[#c7b07b]" />
            <span className={hud.vestLevel > 0 ? 'text-[#f2f4ef]' : 'text-[#5b6268]'}>
              V{hud.vestLevel}
            </span>
          </div>
          <div className="h-3.5 w-[1px] bg-[#2e3439]" />
          <div className="flex items-center gap-1 text-[#cfd4c8]">
            <Heart className="w-3.5 h-3.5 text-[#d9483b]" />
            <span className="tabular-nums">[H] {hud.medkits}</span>
          </div>
          <div className="text-[#6cb6ff] tabular-nums">[5] {hud.energies}</div>
        </div>

        {/* Health + Boost + Active Ammo */}
        <div className="w-64 sm:w-72 bg-[#0e1114]/90 border border-[#2c3136] px-3 py-2">
          {/* Boost thin gauge */}
          <div className="h-1 w-full bg-[#1e2328] mb-1">
            <div
              className="h-full bg-[#e8a838]"
              style={{ width: `${Math.min(100, Math.max(0, hud.boost))}%` }}
            />
          </div>
          {/* Main HP bar */}
          <div className="relative h-3.5 w-full bg-[#24282c] mb-1.5">
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${Math.min(100, Math.max(0, hud.health))}%`,
                backgroundColor: hud.health <= 30 ? '#d9382c' : '#e8ebe3',
              }}
            />
            <span className="absolute right-1.5 top-0 text-[10px] leading-[14px] font-mono-tech font-bold text-[#111315] mix-blend-difference tabular-nums">
              {hud.health}
            </span>
          </div>

          {/* Weapon Slots & Ammo */}
          <div className="flex items-center justify-between text-xs font-tactical">
            <div className="flex items-center gap-1.5">
              {[0, 1].map((idx) => {
                const slot = hud.slots[idx as 0 | 1];
                const isActive = hud.activeSlot === idx;
                return (
                  <div
                    key={idx}
                    className={`px-2 py-0.5 border text-[11px] tracking-wider uppercase ${
                      isActive
                        ? 'bg-[#e8a838] text-[#111315] border-[#f2c46d] font-bold'
                        : 'bg-[#171b1f] text-[#9aa198] border-[#2c3136]'
                    }`}
                  >
                    {idx + 1} · {slot ? WEAPON_SPECS[slot.id].name : 'EMPTY'}
                  </div>
                );
              })}
            </div>

            {activeWeapon && activeSpec && (
              <div className="font-mono-tech text-sm font-bold tabular-nums text-[#f2f4ef]">
                {activeWeapon.magAmmo}
                <span className="text-xs text-[#8d948b] ml-1">
                  / {hud.ammoReserve[activeSpec.ammoType]}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
