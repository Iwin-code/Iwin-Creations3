import React, { useEffect } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  onDeploy: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onDeploy,
  muted,
  onToggleMute,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onDeploy();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDeploy]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Subtle top-left & bottom gradient scrims leaving center 3D scene open */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(10,12,14,0.82) 0%, rgba(10,12,14,0.38) 42%, rgba(10,12,14,0.06) 100%)',
        }}
      />

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-8 pt-6">
        <div className="flex items-center gap-3 text-xs tracking-[0.22em] text-[#c7cbbf] font-mono-tech uppercase">
          <span className="px-2 py-0.5 bg-[#e8a838] text-[#111315] font-bold">LIVE</span>
          <span>ERANGEL SECTOR · 25 COMBATANTS</span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto flex items-center gap-2 px-3 py-2 text-xs font-mono-tech tracking-wider uppercase bg-[#121619]/90 border border-[#32383e] text-[#dce0d5] hover:border-[#e8a838] hover:text-[#e8a838] transition-colors cursor-pointer"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? 'MUTED' : 'AUDIO ON'}</span>
        </button>
      </div>

      {/* Left-aligned Title Lockup over calm negative space */}
      <div className="relative z-10 px-8 md:px-14 max-w-xl my-auto">
        <svg
          viewBox="0 0 460 132"
          className="w-full max-w-[440px] h-auto mb-4"
          aria-label="BLACKZONE: BATTLEGROUNDS"
        >
          {/* Tactical Crosshair Emblem */}
          <g transform="translate(0, 14)">
            <polygon
              points="26,0 52,15 52,45 26,60 0,45 0,15"
              fill="none"
              stroke="#e8a838"
              strokeWidth="2.5"
            />
            <line x1="26" y1="7" x2="26" y2="21" stroke="#eef1ed" strokeWidth="2" />
            <line x1="26" y1="39" x2="26" y2="53" stroke="#eef1ed" strokeWidth="2" />
            <line x1="7" y1="30" x2="19" y2="30" stroke="#eef1ed" strokeWidth="2" />
            <line x1="33" y1="30" x2="45" y2="30" stroke="#eef1ed" strokeWidth="2" />
            <circle cx="26" cy="30" r="3" fill="#e8a838" />
          </g>

          <text
            x="68"
            y="58"
            fill="#f2f4ef"
            fontSize="54"
            fontWeight="800"
            letterSpacing="3"
            fontFamily="Barlow Condensed, Inter, sans-serif"
          >
            BLACKZONE
          </text>
          <rect x="68" y="68" width="290" height="3" fill="#e8a838" />
          <text
            x="68"
            y="96"
            fill="#c6cbc0"
            fontSize="21"
            fontWeight="700"
            letterSpacing="9"
            fontFamily="Barlow Condensed, Inter, sans-serif"
          >
            BATTLEGROUNDS
          </text>
        </svg>

        <p className="text-sm md:text-base text-[#cfd4c9] leading-relaxed mb-7 max-w-md">
          Parachute into the valley, scavenge rifles, optics, and ballistic armor across weathered compounds, and outlast 24 hostile operatives inside the shrinking blue zone.
        </p>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onDeploy}
            className="pointer-events-auto px-8 py-3.5 bg-[#e8a838] hover:bg-[#f4b749] active:bg-[#d4962b] text-[#111315] font-tactical font-extrabold text-xl tracking-[0.14em] uppercase transition-colors cursor-pointer border border-[#ffd07a]"
          >
            DEPLOY TO MATCH
          </button>
        </div>
      </div>

      {/* Bottom single flat control-hint line */}
      <div className="relative z-10 px-8 pb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs font-mono-tech tracking-wider text-[#b9bfb2] uppercase">
          WASD Move · LMB Fire · RMB Aim · R Reload · F Loot · V TPP/FPP · H Medkit · Esc Pause
        </div>
      </div>
    </div>
  );
};
