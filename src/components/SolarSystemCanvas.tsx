import { useEffect, useRef, useState } from 'react';
import type {
  BattlePhase,
  BattleRound,
  GiveawayEntry,
  SolarSystemCanvasProps,
} from '../types/giveaway';
import { SolarSystemScene } from '../three/SolarSystemScene';

/**
 * Full-viewport True 3D WebGL INFERNO X Solar System & 1v1 Ball Clash Gauntlet Canvas.
 * Mobile-first (390x844 Telegram WebView) + 1440x900 Desktop interactive stage.
 */
export function SolarSystemCanvas(props: SolarSystemCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SolarSystemScene | null>(null);

  // Keep latest callbacks in refs so parent re-renders never recreate WebGL context
  const onSelectRef = useRef<((entry: GiveawayEntry) => void) | undefined>(
    props.onSelectEntry
  );
  const onFocusHandledRef = useRef<(() => void) | undefined>(
    props.onFocusHandled
  );
  const onBattleRoundChangeRef = useRef<
    ((round: BattleRound | null, phase: BattlePhase) => void) | undefined
  >(props.onBattleRoundChange);
  const onBattleImpactRef = useRef<((isFinal: boolean) => void) | undefined>(
    props.onBattleImpact
  );
  const onBattleCompleteRef = useRef<(() => void) | undefined>(
    props.onBattleComplete
  );

  onSelectRef.current = props.onSelectEntry;
  onFocusHandledRef.current = props.onFocusHandled;
  onBattleRoundChangeRef.current = props.onBattleRoundChange;
  onBattleImpactRef.current = props.onBattleImpact;
  onBattleCompleteRef.current = props.onBattleComplete;

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [systemReducedMotion, setSystemReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) =>
      setSystemReducedMotion(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effectiveReducedMotion = Boolean(
    props.reducedMotion || systemReducedMotion
  );

  const initialPropsRef = useRef<SolarSystemCanvasProps>({
    ...props,
    reducedMotion: effectiveReducedMotion,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let instance: SolarSystemScene | null = null;
    try {
      instance = new SolarSystemScene(
        container,
        {
          onSelectEntry: (entry) => onSelectRef.current?.(entry),
          onFocusHandled: () => onFocusHandledRef.current?.(),
          onContextLost: (lost) => setContextLost(lost),
          onBattleRoundChange: (round, phase) =>
            onBattleRoundChangeRef.current?.(round, phase),
          onBattleImpact: (isFinal) => onBattleImpactRef.current?.(isFinal),
          onBattleComplete: () => onBattleCompleteRef.current?.(),
        },
        initialPropsRef.current
      );
      sceneRef.current = instance;
      setWebglUnavailable(false);
    } catch {
      setWebglUnavailable(true);
    }

    return () => {
      instance?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.syncProps({
      entries: props.entries,
      stage: props.stage,
      secondsRemaining: props.secondsRemaining,
      localUsername: props.localUsername,
      focusUsername: props.focusUsername,
      onFocusHandled: props.onFocusHandled,
      newestUsername: props.newestUsername,
      winnerUsername: props.winnerUsername,
      rouletteActive: props.rouletteActive,
      onSelectEntry: props.onSelectEntry,
      reducedMotion: effectiveReducedMotion,
      battleLineup: props.battleLineup,
      battleRounds: props.battleRounds,
      onBattleRoundChange: props.onBattleRoundChange,
      onBattleImpact: props.onBattleImpact,
      onBattleComplete: props.onBattleComplete,
    });
  }, [
    props.entries,
    props.stage,
    props.secondsRemaining,
    props.localUsername,
    props.focusUsername,
    props.newestUsername,
    props.winnerUsername,
    props.rouletteActive,
    props.onFocusHandled,
    props.onSelectEntry,
    props.battleLineup,
    props.battleRounds,
    props.onBattleRoundChange,
    props.onBattleImpact,
    props.onBattleComplete,
    effectiveReducedMotion,
  ]);

  const logoSrc = `${import.meta.env.BASE_URL}assets/inferno-x-logo.png`;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-full w-full overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 46%, rgba(46, 32, 6, 0.42) 0%, #090B12 44%, #050507 100%)',
      }}
    >
      {(webglUnavailable || contextLost) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative flex flex-col items-center justify-center -translate-y-4">
            <div
              className="absolute h-64 w-64 rounded-full blur-3xl opacity-55"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,225,26,0.55) 0%, rgba(255,107,0,0.18) 55%, transparent 75%)',
              }}
            />
            <img
              src={logoSrc}
              alt="INFERNO X"
              className="relative h-48 w-48 object-contain drop-shadow-[0_0_28px_rgba(255,225,26,0.55)]"
            />
            {contextLost && (
              <span className="mt-3 rounded-full border border-[#FFE11A]/30 bg-[#0C0D12]/80 px-3 py-1 text-xs font-medium tracking-wide text-[#FFE11A]">
                Restoring 3D Cosmic Core…
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SolarSystemCanvas;
