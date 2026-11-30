import React from 'react';
import { Award, RotateCcw, Play, LogOut } from 'lucide-react';
import { GamePhase, MatchStats } from '../game/types';

interface MatchModalProps {
  phase: GamePhase;
  stats: MatchStats | null;
  onResume: () => void;
  onRedeploy: () => void;
  onReturnToTitle: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export const MatchModal: React.FC<MatchModalProps> = ({
  phase,
  stats,
  onResume,
  onRedeploy,
  onReturnToTitle,
}) => {
  if (phase !== 'paused' && phase !== 'victory' && phase !== 'gameover') {
    return null;
  }

  const isVictory = phase === 'victory';
  const isPaused = phase === 'paused';
  const accuracy =
    stats && stats.shotsFired > 0
      ? Math.round((stats.shotsHit / stats.shotsFired) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0a0c0e]/78 px-4">
      <div className="w-full max-w-md bg-[#121619] border border-[#343a40] p-6 text-[#eef1ed] shadow-2xl">
        {/* Header */}
        <div className="border-b border-[#2a2f34] pb-4 mb-5">
          <div className="flex items-center justify-between mb-1">
            <span
              className={`text-xs font-mono-tech tracking-[0.2em] uppercase ${
                isVictory ? 'text-[#e8a838]' : isPaused ? 'text-[#9aa198]' : 'text-[#e05248]'
              }`}
            >
              {isVictory
                ? 'MATCH VICTORY'
                : isPaused
                  ? 'TACTICAL PAUSE'
                  : 'ELIMINATED IN ACTION'}
            </span>
            {stats && (
              <span className="font-tactical font-extrabold text-2xl text-[#e8a838] tabular-nums">
                #{stats.placement}
                <span className="text-sm text-[#7f8680] font-semibold">
                  /{stats.totalPlayers}
                </span>
              </span>
            )}
          </div>

          <h2 className="font-tactical font-extrabold text-3xl tracking-wider uppercase flex items-center gap-2.5">
            {isVictory && <Award className="w-7 h-7 text-[#e8a838]" />}
            <span>
              {isVictory
                ? 'WINNER WINNER CHICKEN DINNER!'
                : isPaused
                  ? 'OPERATION ON HOLD'
                  : 'BETTER LUCK NEXT TIME'}
            </span>
          </h2>

          {stats?.eliminatedBy && !isVictory && (
            <p className="text-xs font-mono-tech text-[#9aa198] mt-1">
              Eliminated by <span className="text-[#e8a838]">{stats.eliminatedBy}</span>
            </p>
          )}
        </div>

        {/* Combat Telemetry Grid */}
        {stats && (
          <div className="grid grid-cols-2 gap-3 mb-6">
            <div className="bg-[#181c20] border border-[#2a2f34] p-3">
              <div className="text-[11px] font-mono-tech text-[#8f968e] uppercase">
                Eliminations
              </div>
              <div className="text-2xl font-tactical font-bold text-[#e8a838] tabular-nums">
                {stats.kills}
              </div>
            </div>
            <div className="bg-[#181c20] border border-[#2a2f34] p-3">
              <div className="text-[11px] font-mono-tech text-[#8f968e] uppercase">
                Damage Dealt
              </div>
              <div className="text-2xl font-tactical font-bold text-[#f2f4ef] tabular-nums">
                {stats.damageDealt}
              </div>
            </div>
            <div className="bg-[#181c20] border border-[#2a2f34] p-3">
              <div className="text-[11px] font-mono-tech text-[#8f968e] uppercase">
                Headshots / Acc
              </div>
              <div className="text-xl font-tactical font-bold text-[#f2f4ef] tabular-nums">
                {stats.headshots} <span className="text-sm text-[#9aa198]">({accuracy}%)</span>
              </div>
            </div>
            <div className="bg-[#181c20] border border-[#2a2f34] p-3">
              <div className="text-[11px] font-mono-tech text-[#8f968e] uppercase">
                Survived
              </div>
              <div className="text-xl font-tactical font-bold text-[#f2f4ef] tabular-nums">
                {formatDuration(stats.timeSurvived)}
              </div>
            </div>
          </div>
        )}

        {/* Controls Reference during Pause */}
        {isPaused && (
          <div className="bg-[#181c20] border border-[#2a2f34] p-3 mb-5 text-xs font-mono-tech text-[#b4bab0] space-y-1">
            <div>WASD: Move · Shift: Sprint · C: Crouch · Space: Jump</div>
            <div>LMB: Fire · RMB: Aim / Scope · R: Reload · 1/2: Weapons</div>
            <div>F: Loot Crate/Item · H: First Aid · 5: Energy · V: TPP/FPP</div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#e8a838] hover:bg-[#f2b84b] text-[#111315] font-tactical font-extrabold text-lg tracking-widest uppercase flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>RESUME MATCH</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRedeploy}
              className="w-full py-3 bg-[#e8a838] hover:bg-[#f2b84b] text-[#111315] font-tactical font-extrabold text-lg tracking-widest uppercase flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>REDEPLOY TO ISLAND</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full py-2.5 bg-[#1b2024] hover:bg-[#242a2f] border border-[#343a40] text-[#cfd4c8] font-tactical font-bold text-sm tracking-widest uppercase flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>RETURN TO LOBBY</span>
          </button>
        </div>
      </div>
    </div>
  );
};
