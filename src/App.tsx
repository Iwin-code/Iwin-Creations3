import { useCallback, useEffect, useRef, useState } from 'react';
import { MatchModal } from './components/MatchModal';
import { TacticalHUD } from './components/TacticalHUD';
import { TitleScreen } from './components/TitleScreen';
import { BattleRoyaleEngine } from './game/engine';
import { HudSnapshot } from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new BattleRoyaleEngine(mountEl, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleDeploy = useCallback(() => {
    engineRef.current?.startMatch();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeMatch();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleRequestLock = useCallback(() => {
    engineRef.current?.requestLock();
  }, []);

  const handleInitMinimapTerrain = useCallback((canvas: HTMLCanvasElement) => {
    engineRef.current?.setMinimapTerrainCanvas(canvas);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0d0e]">
      {/* Isolated WebGL Viewport Mount */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
      />

      {/* Title Screen */}
      {hud?.phase === 'title' && (
        <TitleScreen
          onDeploy={handleDeploy}
          muted={hud.muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud &&
        (hud.phase === 'dropping' ||
          hud.phase === 'playing' ||
          hud.phase === 'paused') && (
          <TacticalHUD
            hud={hud}
            onInitMinimapTerrain={handleInitMinimapTerrain}
            onRequestPointerLock={handleRequestLock}
            onToggleMute={handleToggleMute}
          />
        )}

      {/* Pause / Victory / Game Over Modal */}
      {hud && (
        <MatchModal
          phase={hud.phase}
          stats={hud.matchStats}
          onResume={handleResume}
          onRedeploy={handleDeploy}
          onReturnToTitle={handleReturnToTitle}
        />
      )}
    </div>
  );
}
