/**
 * Responsive console shell. The visible viewport, not the layout viewport,
 * controls height so Chrome's toolbars never cover the virtual controls.
 */
import React, { useEffect, useRef } from 'react';
import { isNativeApp, getFirstGamepad } from '../platform';

export type ControlAction = 'up' | 'down' | 'left' | 'right' | 'light' | 'heavy' | 'dash' | 'parry' | 'emp' | 'interact';
type ShellAction = ControlAction | 'inventory' | 'pause';

interface ConsoleShellProps {
  children: React.ReactNode;
  isHandheldMode: boolean;
  controlsVisible: boolean;
  onButtonPress: (action: ShellAction) => void;
  onButtonRelease: (action: ControlAction) => void;
}

type Control = { action: ControlAction; label: string; text: string; cell: string; color?: string };
const DIRECTIONS: Control[] = [
  {action:'up', label:'Рух вгору', text:'▲', cell:'north'},
  {action:'left', label:'Рух ліворуч', text:'◀︎', cell:'west'},
  {action:'right', label:'Рух праворуч', text:'▶︎', cell:'east'},
  {action:'down', label:'Рух вниз', text:'▼', cell:'south'},
  {action:'interact', label:'Взаємодія / злам [E]', text:'E', cell:'center', color:'interact'},
];
const ACTIONS: Control[] = [
  {action:'emp', label:'ЕМІ', text:'Y', cell:'north', color:'emp'},
  {action:'dash', label:'Ривок', text:'X', cell:'west', color:'dash'},
  {action:'light', label:'Легка атака', text:'A', cell:'east', color:'light'},
  {action:'heavy', label:'Важка атака', text:'B', cell:'south', color:'heavy'},
  {action:'parry', label:'Парирування [C]', text:'P', cell:'center', color:'parry'},
];

export const ConsoleShell: React.FC<ConsoleShellProps> = ({
  children, isHandheldMode, controlsVisible, onButtonPress, onButtonRelease,
}) => {
  const shellRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, ControlAction>());
  const latestRelease = useRef(onButtonRelease);
  latestRelease.current = onButtonRelease;
  const latestPress = useRef(onButtonPress);
  latestPress.current = onButtonPress;

  // VisualViewport also supports older WebViews that lack CSS dvh.
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const shell = shellRef.current;
      if (!shell) return;
      const height = Math.floor(viewport?.height ?? window.innerHeight);
      if (height > 0) {
        shell.style.setProperty('--game-height', height + 'px');
        document.documentElement.style.setProperty('--game-height', height + 'px');
      }
    };
    update();
    window.addEventListener('resize', update);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      document.documentElement.style.removeProperty('--game-height');
    };
  }, []);

  // Clear all held inputs if the game is paused, hidden, or controls unmount.
  const releaseAll = () => {
    const held = new Set(pointers.current.values());
    pointers.current.clear();
    held.forEach(action => latestRelease.current(action));
  };
  useEffect(() => {
    const hidden = () => { if (document.hidden) releaseAll(); };
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      releaseAll();
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [controlsVisible, isHandheldMode]);

  // InputAdapter already handles movement and gamepad combat. Only menu
  // actions are polled here so gamepad attacks are not queued twice.
  useEffect(() => {
    let animId = 0;
    let wasPause = false, wasInventory = false;
    const poll = () => {
      const pad = getFirstGamepad();
      const pause = Boolean(pad?.buttons[9]?.pressed);
      const inventory = Boolean(pad?.buttons[8]?.pressed);
      if (pause && !wasPause) latestPress.current('pause');
      if (inventory && !wasInventory) latestPress.current('inventory');
      wasPause = pause;
      wasInventory = inventory;
      animId = requestAnimationFrame(poll);
    };
    animId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(animId);
  }, []);

  const press = (action: ControlAction) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !controlsVisible) return;
    e.preventDefault();
    if (pointers.current.has(e.pointerId)) return;
    const alreadyHeld = [...pointers.current.values()].includes(action);
    pointers.current.set(e.pointerId, action);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!alreadyHeld) onButtonPress(action);
    if ('vibrate' in navigator) {
      try { navigator.vibrate(18); } catch { /* optional haptics */ }
    }
  };

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    const action = pointers.current.get(e.pointerId);
    if (!action) return;
    e.preventDefault();
    pointers.current.delete(e.pointerId);
    if (![...pointers.current.values()].includes(action)) onButtonRelease(action);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const pad = (controls: Control[], label: string) => (
    <div className="control-pad" role="group" aria-label={label}>
      {controls.map(c => (
        <button
          type="button"
          key={c.action}
          data-control={c.action}
          aria-label={c.label}
          title={c.label}
          className={`control-button control-${c.cell} ${c.color ? 'control-'+c.color : ''}`}
          onPointerDown={press(c.action)}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          disabled={!controlsVisible}
        >{c.text}</button>
      ))}
    </div>
  );

  return (
    <div ref={shellRef} className="game-shell" data-native={isNativeApp() ? "true" : undefined}>
      {isHandheldMode ? (
        <div className="handheld-shell">
          <div className="handheld-header">
            <span className="text-emerald-400">● PWR</span>
            <span>MECHANICUS-16X</span>
            <span className="text-slate-400">━━</span>
          </div>
          <div className="handheld-screen">{children}</div>
          <div className="handheld-controls" style={{visibility: controlsVisible ? 'visible' : 'hidden'}}>
            {pad(DIRECTIONS,'Рух та взаємодія')}
            <div className="handheld-center">
              <button type="button" onClick={()=>onButtonPress('inventory')}>ДЕКА</button>
              <button type="button" onClick={()=>onButtonPress('pause')}>ПАУЗА</button>
            </div>
            {pad(ACTIONS,'Бойові дії')}
          </div>
        </div>
      ) : (
        <div className="game-surface">
          {children}
          {controlsVisible && (
            <div className="touch-controls" aria-label="Сенсорне керування">
              {pad(DIRECTIONS,'Рух та взаємодія')}
              {pad(ACTIONS,'Бойові дії')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
