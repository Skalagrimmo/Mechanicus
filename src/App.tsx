/**
 * 16-Bit Systemic Game Engine - Application Shell
 * Thin presentation orchestrator connecting portable GameCore simulation,
 * InputAdapter, AudioAdapter, Canvas Renderer, and UI components.
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameState, AudioTrackKey, SectorInfo, WeaponType, ComboAnnouncement } from './game/types';
import { GameCore } from './game/core/GameCore';
import { PixelRenderer, VIRTUAL_WIDTH, VIRTUAL_HEIGHT } from './game/engine/renderer';
import { FrameMeter, type FrameStats } from './game/engine/frameMeter';
import { InputAdapter } from './adapters/inputAdapter';
import { audioManager, SOUNDTRACK_TRACKS } from './game/audio/audioManager';
import { HUD } from './components/HUD';
import { ConsoleShell, type ControlAction } from './components/ConsoleShell';
import { isNativeApp } from './platform';
import { TitleScreen } from './components/TitleScreen';
import { InventoryModal } from './components/InventoryModal';
import { JukeboxModal } from './components/JukeboxModal';
import { PauseModal, VictoryModal, GameOverModal } from './components/StatusModals';
import { AndroidExportModal } from './components/AndroidExportModal';

let audioUnavailable = false;
function optionalAudio<T>(operation: () => T): T | undefined {
  if (audioUnavailable) return undefined;
  try { return operation(); }
  catch (error) {
    audioUnavailable = true;
    console.warn('Audio disabled for this session:', error);
    return undefined;
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PixelRenderer | null>(null);
  const [core] = useState(() => new GameCore());
  const coreRef = useRef(core);
  if (typeof window !== 'undefined') {
    (window as any).__gameCore = coreRef.current;
  }
  const [inputAdapter] = useState(() => new InputAdapter());
  const inputAdapterRef = useRef(inputAdapter);

  // High-level App UI States
  const [gameState, setGameState] = useState<GameState>('title');
  const [showCRT, setShowCRT] = useState<boolean>(true);
  const [useAtlas, setUseAtlas] = useState(true);
  const [showPerf, setShowPerf] = useState(() => isNativeApp() || new URLSearchParams(location.search).get('perf') === '1');
  const [perfStats, setPerfStats] = useState<FrameStats | null>(null);
  const showPerfRef = useRef(showPerf);
  showPerfRef.current = showPerf;
  const [isHandheldMode, setIsHandheldMode] = useState<boolean>(false);
  const [isInventoryOpen, setIsInventoryOpen] = useState<boolean>(false);
  const [isJukeboxOpen, setIsJukeboxOpen] = useState<boolean>(false);
  const [isAndroidExportOpen, setIsAndroidExportOpen] = useState<boolean>(false);
  const [audioVolume, setAudioVolume] = useState<number>(0.7);
  const [audioBands, setAudioBands] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);
  const [objectiveUk, setObjectiveUk] = useState<string>('Знайдіть консоль безпеки та зламайте шлюз до наступного сектора.');

  // Throttled HUD update state (updated at 10Hz to avoid 60Hz React reconciliation overhead)
  const [hudTick, setHudTick] = useState<number>(0);
  const [comboData, setComboData] = useState<{
    streak: number;
    timer: number;
    maxTimer: number;
    lastHitTime: number;
  }>({
    streak: 0,
    timer: 0,
    maxTimer: 2.2,
    lastHitTime: 0
  });
  const [comboAnnouncement, setComboAnnouncement] = useState<ComboAnnouncement | null>(null);
  const announcementNonceRef = useRef<number>(0);

  const handleDismissAnnouncement = useCallback(() => {
    setComboAnnouncement(null);
  }, []);

  // Initialize Renderer, Input Adapter, and Core Event Listeners
  useEffect(() => {
    (window as any).__gameCore = coreRef.current;
    (window as any).__audioManager = audioManager;
    rendererRef.current = new PixelRenderer();
    const detachInput = inputAdapterRef.current.attach();

    const unsubscribeCore = coreRef.current.subscribe((event) => {
      switch (event.type) {
        case 'sfx':
          optionalAudio(() => audioManager.playSfx(event.sound, event.tier));
          break;
        case 'track':
          optionalAudio(() => audioManager.playTrack(event.trackKey));
          break;
        case 'shake':
          coreRef.current.screenShake = Math.max(coreRef.current.screenShake, event.amount);
          break;
        case 'hitstop':
          coreRef.current.hitstopTimer = Math.max(coreRef.current.hitstopTimer, event.duration);
          break;
        case 'particle':
          // Particles are populated authoritatively inside GameCore.emit
          break;
        case 'floatText':
          coreRef.current.floatingTexts.push({
            id: Math.random(),
            x: event.x,
            y: event.y,
            text: event.text,
            color: event.color || '#f8fafc',
            duration: 0.9,
            alpha: 1.0
          });
          break;
        case 'sectorChange':
          optionalAudio(() => audioManager.setComboWarningFilter(false));
          setComboAnnouncement(null);
          setComboData({ streak: 0, timer: 0, maxTimer: 2.2, lastHitTime: 0 });
          break;
        case 'stateChange':
          setGameState(event.newState);
          if (event.newState !== 'playing') {
            optionalAudio(() => audioManager.setComboWarningFilter(false));
            setComboAnnouncement(null);
          }
          break;
        case 'objectiveChange':
          setObjectiveUk(event.textUk);
          break;
        case 'comboStreak':
          setComboData({
            streak: event.streak,
            timer: event.timer,
            maxTimer: event.maxTimer,
            lastHitTime: Date.now()
          });
          break;
        case 'comboWarning':
          optionalAudio(() => audioManager.setComboWarningFilter(event.active));
          break;
        case 'comboMilestone':
          announcementNonceRef.current += 1;
          setComboAnnouncement({
            tier: event.tier,
            streak: event.streak,
            headlineEn: event.headlineEn,
            subtitleUk: event.subtitleUk,
            multiplier: event.multiplier,
            colorClass: event.colorClass,
            borderColorClass: event.borderColorClass,
            glowColor: event.glowColor,
            nonce: announcementNonceRef.current
          });
          break;
      }
    });

    // Check for ?autostart=1 query param
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('autostart') === '1') {
      startGame();
    }

    return () => {
      detachInput();
      unsubscribeCore();
    };
  }, []);

  // Update document body dataset for automated testability
  useEffect(() => {
    document.body.dataset.state = gameState;
    document.getElementById('boot-status')?.setAttribute('hidden', '');
  }, [gameState]);

  // Android system Back and keyboard Escape share the same dismiss/pause path.
  useEffect(() => {
    const back = () => {
      if (isAndroidExportOpen) setIsAndroidExportOpen(false);
      else if (isJukeboxOpen) setIsJukeboxOpen(false);
      else if (isInventoryOpen) setIsInventoryOpen(false);
      else if (gameState === 'playing') coreRef.current.pause();
      else if (gameState === 'paused') coreRef.current.resume();
      else if (gameState === 'gameover' || gameState === 'victory') {
        coreRef.current.gameState = 'title';
        setGameState('title');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || gameState === 'title') return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        back();
      } else if (gameState === 'playing' && e.code === 'Tab') {
        e.preventDefault();
        setIsInventoryOpen(v => !v);
      } else if (gameState === 'playing' && e.code === 'KeyM') {
        e.preventDefault();
        setIsJukeboxOpen(v => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mechanicus-back', back);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mechanicus-back', back);
    };
  }, [gameState, isInventoryOpen, isJukeboxOpen, isAndroidExportOpen]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && coreRef.current.gameState === 'playing') coreRef.current.pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // One HUD update per tick. Do not sample the hidden equalizer on mobile.
  useEffect(() => {
    if (gameState !== 'playing') return;
    const interval = setInterval(() => {
      setHudTick(t => t + 1);
      const player = coreRef.current.player;
      setComboData(prev => {
        const streak = player.comboStreak || 0;
        const timer = player.comboStreakTimer || 0;
        const maxTimer = player.maxComboStreakTimer || 2.2;
        return prev.streak === streak && prev.timer === timer && prev.maxTimer === maxTimer
          ? prev : { ...prev, streak, timer, maxTimer };
      });
      if (!isNativeApp() && !window.matchMedia('(any-pointer: coarse), (max-width:800px), (max-height:540px)').matches) {
        const bands = optionalAudio(() => audioManager.getAudioFrequencyLevels());
        if (bands) setAudioBands(bands);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [gameState]);

  // Start / Resume Game
  const startGame = () => {
    optionalAudio(() => audioManager.init());
    // The sector emits its own track event; never start two audio streams.
    coreRef.current.start();
    setGameState('playing');
  };

  // Main 60 FPS Game Loop
  useEffect(() => {
    if (gameState === 'title') return; // No hidden game loop behind the title.
    let animId: number;
    let lastTime = 0;
    const meter = new FrameMeter();
    let measuring = false;
    // The canvas is remounted on a handheld-mode change; this effect also reruns.
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });

    const loop = (now: number) => {
      const frameMs = lastTime ? now - lastTime : 0;
      lastTime = now;
      const dt = Math.min(frameMs / 1000, 0.05); // Preserve existing simulation semantics.
      const record = gameState === 'playing' && showPerfRef.current;
      if (record !== measuring) { meter.reset(); measuring = record; }
      const updateStart = record ? performance.now() : 0;

      if (gameState === 'playing') {
        // Poll input intent from keyboard, virtual controls, and Gamepad API
        const intent = inputAdapterRef.current.pollIntent();
        // Update authoritative core simulation with consistent dt
        coreRef.current.update(dt, intent);
      }

      const drawStart = record ? performance.now() : 0;
      // Render at native resolution; the browser compositor handles viewport scaling.
      if (canvas && rendererRef.current && ctx) {
          const core = coreRef.current;
          rendererRef.current.render(ctx, canvas.width, canvas.height, {
            map: core.map,
            player: core.player,
            enemies: core.enemies,
            props: core.props,
            projectiles: core.projectiles,
            hazards: core.getHazards(),
            particles: core.particles,
            floatingTexts: core.floatingTexts,
            cameraX: core.camera.x,
            cameraY: core.camera.y,
            screenShake: core.screenShake,
            weatherTimer: core.gameTime,
            hitstopTimer: core.hitstopTimer,
            showCRT,
            useAtlas,
            gameTime: core.gameTime
          });
      }
      if (record) {
        const stats = meter.add(frameMs, drawStart - updateStart, performance.now() - drawStart);
        if (stats) setPerfStats(stats);
      }

      // Pause, victory and game-over use a single static frame instead of
      // continuing to redraw a frozen simulation at 60 Hz.
      if (gameState === 'playing') animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [gameState, showCRT, useAtlas, isHandheldMode]);

  // Virtual buttons from ConsoleShell
  const handleConsoleButtonPress = useCallback((action: ControlAction | 'inventory' | 'pause') => {
    if (action === 'inventory') {
      setIsInventoryOpen((prev) => !prev);
      return;
    }
    if (action === 'pause') {
      if (gameState === 'playing') coreRef.current.pause();
      else if (gameState === 'paused') coreRef.current.resume();
      return;
    }
    inputAdapterRef.current.triggerVirtualPress(action);
  }, [gameState]);

  const handleConsoleButtonRelease = useCallback((action: ControlAction) => {
    inputAdapterRef.current.triggerVirtualRelease(action);
  }, []);

  return (
    <ConsoleShell
      isHandheldMode={isHandheldMode}
      onButtonPress={handleConsoleButtonPress}
      onButtonRelease={handleConsoleButtonRelease}
      controlsVisible={gameState === 'playing' && !isInventoryOpen && !isJukeboxOpen && !isAndroidExportOpen}
    >
      {/* Viewport Canvas Wrapper */}
      <div className="game-viewport">
        <canvas
          ref={canvasRef}
          width={VIRTUAL_WIDTH}
          height={VIRTUAL_HEIGHT}
          className="game-canvas pixelated"
        />

        {/* Optional Authentic CRT Scanline & Phosphor Overlay */}
        {showCRT && gameState !== 'title' && (
          <div className="crt-overlay crt-vignette absolute inset-0 pointer-events-none z-10" />
        )}

        {/* Title Screen Overlay */}
        {gameState === 'title' && (
          <div className="game-title-overlay">
            <TitleScreen
              onStartGame={startGame}
              onSelectTrack={(key) => optionalAudio(() => audioManager.playTrack(key))}
              currentTrackKey="clock_in_sort_the_rain"
            />
          </div>
        )}

        {/* In-Game Retro HUD */}
        {gameState === 'playing' && (
          <HUD
            player={coreRef.current.player}
            sector={coreRef.current.map.info}
            currentTrack={audioManager.getCurrentTrack()}
            audioBands={audioBands}
            objectiveUk={objectiveUk}
            isPaused={false}
            showCRT={showCRT}
            useAtlas={useAtlas}
            showPerf={showPerf}
            onTogglePerf={() => { setPerfStats(null); setShowPerf(v => !v); }}
            onToggleAtlas={() => setUseAtlas(previous => !previous)}
            isHandheldMode={isHandheldMode}
            comboData={comboData}
            comboAnnouncement={comboAnnouncement}
            onDismissAnnouncement={handleDismissAnnouncement}
            onTogglePause={() => coreRef.current.pause()}
            onOpenInventory={() => setIsInventoryOpen(true)}
            onOpenJukebox={() => setIsJukeboxOpen(true)}
            onToggleCRT={() => setShowCRT(!showCRT)}
            onToggleFullscreen={!isNativeApp() && document.fullscreenEnabled ? () => {
              if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
              else document.documentElement.requestFullscreen().catch(() => {});
            } : undefined}
            onOpenAndroidExport={() => setIsAndroidExportOpen(true)}
            onToggleHandheld={() => setIsHandheldMode(!isHandheldMode)}
          />
        )}

        {gameState === 'playing' && showPerf && (
          <div className="perf-meter" data-perf="true" aria-live="off">
            {perfStats ? (
              <>
                <span>FPS {perfStats.fps.toFixed(0)} · P95 {perfStats.p95Ms.toFixed(1)} ms · MAX {perfStats.maxMs.toFixed(0)}</span>
                <span>CPU U {perfStats.updateMs.toFixed(1)} / D {perfStats.drawMs.toFixed(1)} ms · &gt;33 {perfStats.over33}/{perfStats.frames}</span>
              </>
            ) : <span>FPS · накопичення даних…</span>}
          </div>
        )}

        {/* Pause Modal */}
        {gameState === 'paused' && (
          <PauseModal
            onResume={() => coreRef.current.resume()}
            onRestart={() => coreRef.current.restartCurrentSector()}
            onGoTitle={() => {
              setGameState('title');
              coreRef.current.gameState = 'title';
            }}
          />
        )}

        {/* Victory Modal */}
        {gameState === 'victory' && (
          <VictoryModal
            clearTimeSec={coreRef.current.runStats.timeSec}
            enemiesKilled={coreRef.current.runStats.enemiesKilled}
            scrapCollected={coreRef.current.runStats.scrapCollected}
            onPlayAgain={() => coreRef.current.resetGame()}
            onGoTitle={() => {
              setGameState('title');
              coreRef.current.gameState = 'title';
            }}
          />
        )}

        {/* Game Over Modal */}
        {gameState === 'gameover' && (
          <GameOverModal
            sectorNameUk={coreRef.current.map.info.nameUk}
            enemiesKilled={coreRef.current.runStats.enemiesKilled}
            scrapCollected={coreRef.current.runStats.scrapCollected}
            onRetry={() => coreRef.current.restartCurrentSector()}
            onGoTitle={() => {
              setGameState('title');
              coreRef.current.gameState = 'title';
            }}
          />
        )}

        {/* Cyberdeck / Inventory Modal */}
        {isInventoryOpen && (
          <InventoryModal
            player={coreRef.current.player}
            onClose={() => setIsInventoryOpen(false)}
            onSelectWeapon={(w: WeaponType) => {
              coreRef.current.selectWeapon(w);
              setIsInventoryOpen(false);
            }}
            onToggleImplant={(impId: string) => {
              coreRef.current.toggleImplant(impId);
            }}
            onUseConsumable={(itemId: string) => {
              coreRef.current.useConsumable(itemId);
              setIsInventoryOpen(false);
            }}
          />
        )}

        {/* Jukebox Modal */}
        {isJukeboxOpen && (
          <JukeboxModal
            currentTrackKey={audioManager.getCurrentTrack()?.key || null}
            onSelectTrack={(key) => optionalAudio(() => audioManager.playTrack(key))}
            onClose={() => setIsJukeboxOpen(false)}
            volume={audioVolume}
            onVolumeChange={(v) => {
              setAudioVolume(v);
              optionalAudio(() => audioManager.setMusicVolume(v));
            }}
          />
        )}

        {/* Android Native Export Guide Modal */}
        {isAndroidExportOpen && (
          <AndroidExportModal onClose={() => setIsAndroidExportOpen(false)} />
        )}
      </div>
    </ConsoleShell>
  );
}
