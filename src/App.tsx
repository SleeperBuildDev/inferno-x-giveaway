import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BattlePhase,
  BattleRound,
  CountdownStage,
  DrawResult,
  GiveawayConfig,
  GiveawayEntry,
  Language,
  SubmitEntryResult,
} from './types/giveaway';
import {
  DEFAULT_CONFIG,
  adminSeedDemoEntries,
  checkDeviceEntryStatus,
  getSyncedNowMs,
  submitEntry,
  subscribeConfig,
  subscribeEntries,
  syncServerTimeOffsetMs,
} from './lib/firebase';
import { computeProvablyFairWinner, sortEntriesCanonically } from './lib/fairness';
import { clearLocalEntry } from './lib/fingerprint';
import { soundEngine } from './lib/soundEngine';
import { SolarSystemCanvas } from './components/SolarSystemCanvas';
import { HeaderBar } from './components/HeaderBar';
import { CountdownHUD } from './components/CountdownHUD';
import { EntryDock } from './components/EntryDock';
import { PlanetTooltip } from './components/PlanetTooltip';
import { WinnerOverlay } from './components/WinnerOverlay';
import { FairnessModal } from './components/FairnessModal';
import { AdminDrawer } from './components/AdminDrawer';

const LANG_STORAGE_KEY = 'inferno_x_lang_v1';
const SOLE_WINNER_DELAY_MS = 1800;

function readInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'my') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'en';
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function App() {
  // Language & Accessibility preferences
  const [lang, setLang] = useState<Language>(readInitialLanguage);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotion);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundEngine.isEnabled());

  // Live backend state
  const [config, setConfig] = useState<GiveawayConfig>(DEFAULT_CONFIG);
  const [liveEntries, setLiveEntries] = useState<GiveawayEntry[]>([]);
  const [localEntry, setLocalEntry] = useState<GiveawayEntry | null>(null);
  const [removedNotice, setRemovedNotice] = useState<{
    display: string;
    isPremiumRejected: boolean;
  } | null>(null);

  // Local Simulation state (NEVER writes to Firebase!)
  const [simState, setSimState] = useState<{
    active: boolean;
    targetAtMs: number;
    entries: GiveawayEntry[];
    disqualified: string[];
  }>({
    active: false,
    targetAtMs: 0,
    entries: [],
    disqualified: [],
  });

  // Countdown & 1v1 Ball Clash Ceremony state
  const [nowMs, setNowMs] = useState<number>(() => getSyncedNowMs());
  const [ceremonyPhase, setCeremonyPhase] = useState<'idle' | 'roulette' | 'crowned'>('idle');
  const [drawResult, setDrawResult] = useState<DrawResult | null>(null);
  const [battlePhase, setBattlePhase] = useState<BattlePhase | null>(null);
  const [currentBattleRound, setCurrentBattleRound] = useState<BattleRound | null>(null);
  const [impactTick, setImpactTick] = useState(0);
  const [winnerCardHidden, setWinnerCardHidden] = useState(false);

  // Interactive 3D & Modals state
  const [focusUsername, setFocusUsername] = useState<string | null>(null);
  const [newestUsername, setNewestUsername] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<GiveawayEntry | null>(null);
  const [fairnessOpen, setFairnessOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('admin') === '1';
  });

  const knownUsernamesRef = useRef<Set<string>>(new Set());
  const hydratedEntriesRef = useRef<boolean>(false);
  const lastSoundSecondRef = useRef<number | null>(null);
  const battleFallbackTimerRef = useRef<number | null>(null);
  const drawStartedKeyRef = useRef<string | null>(null);
  const ceremonyPhaseRef = useRef<'idle' | 'roulette' | 'crowned'>('idle');
  ceremonyPhaseRef.current = ceremonyPhase;

  // Sync <html lang="..." data-lang="..."> & persist to localStorage
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage restrictions
    }
  }, [lang]);

  // Watch prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Sync SoundEngine subscription & initialize smart looping BGM autoplay
  useEffect(() => {
    const unsub = soundEngine.subscribe(setSoundEnabled);
    const cleanupAutoplay = soundEngine.initAutoplay();
    return () => {
      cleanupAutoplay();
      unsub();
    };
  }, []);

  // Sync authoritative server time offset on mount and every 60s
  useEffect(() => {
    let active = true;
    const syncTime = async () => {
      await syncServerTimeOffsetMs();
      if (active) setNowMs(getSyncedNowMs());
    };
    syncTime();
    const id = window.setInterval(syncTime, 60_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  // High-resolution countdown clock tick (100ms for snappy transitions)
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(simState.active ? Date.now() : getSyncedNowMs());
    }, 100);
    return () => window.clearInterval(id);
  }, [simState.active]);

  // Live Config subscription
  useEffect(() => {
    return subscribeConfig((nextCfg) => {
      setConfig(nextCfg);
    });
  }, []);

  // Live Entries subscription + Comet Meteor launch on genuinely new entrants
  useEffect(() => {
    return subscribeEntries((incoming) => {
      const sorted = sortEntriesCanonically(incoming);
      setLiveEntries(sorted);

      if (!hydratedEntriesRef.current) {
        hydratedEntriesRef.current = true;
        knownUsernamesRef.current = new Set(sorted.map((e) => e.username));
        return;
      }

      const newlyAdded = sorted.filter((e) => !knownUsernamesRef.current.has(e.username));
      knownUsernamesRef.current = new Set(sorted.map((e) => e.username));

      if (newlyAdded.length > 0 && !simState.active) {
        const latest = newlyAdded[newlyAdded.length - 1];
        setNewestUsername(latest.username);
        soundEngine.playCometJoin();
      }
    });
  }, [simState.active]);

  // Check if returning device already locked an entry — and detect Premium rejection / removal
  useEffect(() => {
    let mounted = true;
    (async () => {
      const status = await checkDeviceEntryStatus();
      if (!mounted) return;
      if (status.entry) {
        setLocalEntry(status.entry);
      } else if (status.wasRejectedPremium && status.removedUsername) {
        setLocalEntry(null);
        setRemovedNotice({
          display: `@${status.removedUsername}`,
          isPremiumRejected: true,
        });
      } else if (status.wasRemoved && status.removedUsername) {
        setLocalEntry(null);
        setRemovedNotice({
          display: `@${status.removedUsername}`,
          isPremiumRejected: false,
        });
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Live unlock & banner if admin/checker rejects (Premium) or removes the local user's entry
  useEffect(() => {
    if (!localEntry || !hydratedEntriesRef.current) return;
    const uname = localEntry.username.toLowerCase();
    const isRejectedPremium = (config.rejectedPremiumUsernames ?? []).includes(uname);
    const isDisqualified = (config.disqualifiedUsernames ?? []).includes(uname);
    const stillExists = liveEntries.some((e) => e.username === localEntry.username);

    if (isRejectedPremium) {
      void clearLocalEntry({ rotateToken: false });
      setRemovedNotice({ display: localEntry.display, isPremiumRejected: true });
      setLocalEntry(null);
      return;
    }

    if (isDisqualified) {
      void clearLocalEntry({ rotateToken: false });
      setRemovedNotice({ display: localEntry.display, isPremiumRejected: false });
      setLocalEntry(null);
      return;
    }

    if (!stillExists) {
      checkDeviceEntryStatus().then((status) => {
        if (!status.entry) {
          setRemovedNotice({
            display: localEntry.display,
            isPremiumRejected: status.wasRejectedPremium,
          });
          setLocalEntry(null);
        }
      });
    }
  }, [
    liveEntries,
    localEntry,
    config.disqualifiedUsernames,
    config.rejectedPremiumUsernames,
  ]);

  // Active dataset (Simulation preview overrides live display without touching Firebase)
  const activeEntries = useMemo(() => {
    const source = simState.active ? simState.entries : liveEntries;
    const localU = localEntry?.username ?? null;
    return source.map((e) =>
      localU && e.username === localU ? { ...e, isLocalUser: true } : e,
    );
  }, [simState.active, simState.entries, liveEntries, localEntry?.username]);

  const activeTargetAtMs = simState.active ? simState.targetAtMs : config.targetDrawAtMs;
  const activeDisqualified = useMemo(
    () => (simState.active ? simState.disqualified : (config.disqualifiedUsernames ?? [])),
    [simState.active, simState.disqualified, config.disqualifiedUsernames],
  );
  const disqualifiedKey = activeDisqualified.join(',');

  const secondsRemaining = Math.max(0, (activeTargetAtMs - nowMs) / 1000);

  // Derive CountdownStage cleanly
  const stage: CountdownStage = useMemo(() => {
    if (secondsRemaining <= 0) {
      if (ceremonyPhase === 'crowned') return 'crowned';
      return 'roulette';
    }
    if (secondsRemaining <= 10) return 'final10';
    if (secondsRemaining <= 60) return 'hyperdrive';
    if (secondsRemaining <= 600) return 'ignition';
    return 'calm';
  }, [secondsRemaining, ceremonyPhase]);

  // Reset ceremony cleanly whenever target time is moved back into the future
  useEffect(() => {
    if (secondsRemaining > 0.5) {
      if (battleFallbackTimerRef.current !== null) {
        window.clearTimeout(battleFallbackTimerRef.current);
        battleFallbackTimerRef.current = null;
      }
      drawStartedKeyRef.current = null;
      if (ceremonyPhase !== 'idle') setCeremonyPhase('idle');
      if (drawResult !== null) setDrawResult(null);
      if (battlePhase !== null) setBattlePhase(null);
      if (currentBattleRound !== null) setCurrentBattleRound(null);
      if (winnerCardHidden) setWinnerCardHidden(false);
    }
  }, [
    secondsRemaining,
    ceremonyPhase,
    drawResult,
    battlePhase,
    currentBattleRound,
    winnerCardHidden,
  ]);

  // Complete Battle Gauntlet -> Crowned (driven by 3D onBattleComplete + safety fallback)
  const completeBattleToCrown = useCallback(() => {
    if (battleFallbackTimerRef.current !== null) {
      window.clearTimeout(battleFallbackTimerRef.current);
      battleFallbackTimerRef.current = null;
    }
    if (ceremonyPhaseRef.current === 'crowned') return;
    setBattlePhase('done');
    setCeremonyPhase('crowned');
    soundEngine.playWinnerFanfare();
  }, []);

  // Helper to compute deterministic Battle Gauntlet and start 1v1 Clashes
  const startBattleGauntlet = useCallback(
    async (pool: GiveawayEntry[], targetMs: number, disqualified: string[]) => {
      if (battleFallbackTimerRef.current !== null) {
        window.clearTimeout(battleFallbackTimerRef.current);
        battleFallbackTimerRef.current = null;
      }

      const result = await computeProvablyFairWinner(pool, targetMs, disqualified);
      setDrawResult(result);
      setWinnerCardHidden(false);
      setSelectedEntry(null);
      setCurrentBattleRound(null);

      if (!result) {
        setBattlePhase('done');
        setCeremonyPhase('crowned');
        return;
      }

      setBattlePhase('align');
      setCeremonyPhase('roulette');

      // Edge case: N === 1 (sole challenger, 0 clashes) -> short celebratory pause then crown
      if (result.battleRounds.length === 0) {
        soundEngine.playAlignSweep();
        battleFallbackTimerRef.current = window.setTimeout(() => {
          completeBattleToCrown();
        }, reducedMotion ? 600 : SOLE_WINNER_DELAY_MS);
        return;
      }

      // Safety fallback ceiling in case WebGL is unavailable or reduced-motion skips 3D clash callbacks
      const safetyCeilingMs = reducedMotion
        ? 4500
        : Math.max(32_000, result.battleRounds.length * 1600 + 10_000);
      battleFallbackTimerRef.current = window.setTimeout(() => {
        completeBattleToCrown();
      }, safetyCeilingMs);
    },
    [reducedMotion, completeBattleToCrown],
  );

  // Trigger deterministic 1v1 Battle Gauntlet at 00:00:00 (and re-battle cleanly on Admin Disqualify!)
  useEffect(() => {
    if (secondsRemaining > 0) return;

    const drawKey = `${simState.active ? 'sim' : 'live'}|${activeTargetAtMs}|${disqualifiedKey}|${activeEntries.length}`;
    if (drawStartedKeyRef.current === drawKey) return;

    drawStartedKeyRef.current = drawKey;
    void startBattleGauntlet(activeEntries, activeTargetAtMs, activeDisqualified);
  }, [
    secondsRemaining,
    simState.active,
    activeTargetAtMs,
    disqualifiedKey,
    activeEntries,
    activeDisqualified,
    startBattleGauntlet,
  ]);

  // Cleanup fallback timeout on unmount
  useEffect(() => {
    return () => {
      if (battleFallbackTimerRef.current !== null) {
        window.clearTimeout(battleFallbackTimerRef.current);
      }
    };
  }, []);

  // 3D Battle Callbacks -> HUD + Procedural Clash Audio FX
  const handleBattleRoundChange = useCallback(
    (round: BattleRound | null, phase: BattlePhase) => {
      setBattlePhase(phase);
      setCurrentBattleRound(round);
      if (phase === 'align') {
        soundEngine.playAlignSweep();
      } else if (phase === 'duel') {
        soundEngine.playBattleStep();
      }
    },
    [],
  );

  const handleBattleImpact = useCallback((isFinal: boolean) => {
    soundEngine.playBallCrash(isFinal);
    setImpactTick((prev) => prev + 1);
  }, []);

  const handleBattleComplete = useCallback(() => {
    completeBattleToCrown();
  }, [completeBattleToCrown]);

  // SoundFX stage & per-second pulse choreography
  useEffect(() => {
    soundEngine.setPadEnergy(stage);
  }, [stage]);

  useEffect(() => {
    const intSec = Math.ceil(secondsRemaining);
    if (intSec === lastSoundSecondRef.current) return;
    lastSoundSecondRef.current = intSec;

    if (stage === 'hyperdrive' && intSec > 10 && intSec <= 60) {
      soundEngine.playHyperdriveTick(intSec <= config.cutoffSeconds);
    } else if (stage === 'final10' && intSec >= 1 && intSec <= 10) {
      soundEngine.playFinalCountdownHit(intSec);
    }
  }, [secondsRemaining, stage, config.cutoffSeconds]);

  // Entry rank numbers (1-indexed canonical order)
  const localEntryNumber = useMemo(() => {
    if (!localEntry) return null;
    const idx = activeEntries.findIndex((e) => e.username === localEntry.username);
    return idx >= 0 ? idx + 1 : null;
  }, [activeEntries, localEntry]);

  const selectedEntryNumber = useMemo(() => {
    if (!selectedEntry) return 0;
    const idx = activeEntries.findIndex((e) => e.username === selectedEntry.username);
    return idx >= 0 ? idx + 1 : 0;
  }, [activeEntries, selectedEntry]);

  // Handlers
  const handleToggleLang = useCallback(() => {
    soundEngine.playUiTap();
    setLang((prev) => (prev === 'en' ? 'my' : 'en'));
  }, []);

  const handleToggleSound = useCallback(() => {
    void soundEngine.toggle();
  }, []);

  const handleSubmitEntry = useCallback(
    async (params: {
      rawInput: string;
      passcode?: string;
    }): Promise<SubmitEntryResult> => {
      const res = await submitEntry({
        rawInput: params.rawInput,
        passcode: params.passcode,
      });

      if (res.ok) {
        setRemovedNotice(null);
        setLocalEntry(res.entry);
        setNewestUsername(res.entry.username);
        setFocusUsername(res.entry.username);
        soundEngine.playCometJoin();
      } else if (res.code === 'DEVICE_ALREADY_ENTERED' && res.existingEntry) {
        setRemovedNotice(null);
        setLocalEntry(res.existingEntry);
      }

      return res;
    },
    [],
  );

  const handleLocateMyPlanet = useCallback(() => {
    if (!localEntry) return;
    soundEngine.playUiTap();
    setFocusUsername(null);
    // Defer 1 tick so repeated clicks re-trigger focus animation cleanly
    window.setTimeout(() => {
      setFocusUsername(localEntry.username);
    }, 16);
  }, [localEntry]);

  const handleFocusHandled = useCallback(() => {
    setFocusUsername(null);
  }, []);

  const handleStartSimulation = useCallback(
    (mode: 'live' | 'mock') => {
      if (battleFallbackTimerRef.current !== null) {
        window.clearTimeout(battleFallbackTimerRef.current);
        battleFallbackTimerRef.current = null;
      }
      drawStartedKeyRef.current = null;
      lastSoundSecondRef.current = null;
      setCeremonyPhase('idle');
      setDrawResult(null);
      setBattlePhase(null);
      setCurrentBattleRound(null);
      setWinnerCardHidden(false);
      setSelectedEntry(null);

      const pool = mode === 'mock' ? adminSeedDemoEntries(24) : liveEntries;
      const targetAtMs = Date.now() + 15_500;
      setNowMs(Date.now());
      setSimState({
        active: true,
        targetAtMs,
        entries: pool,
        disqualified: [],
      });
    },
    [liveEntries],
  );

  const handleResetSimulation = useCallback(() => {
    if (battleFallbackTimerRef.current !== null) {
      window.clearTimeout(battleFallbackTimerRef.current);
      battleFallbackTimerRef.current = null;
    }
    drawStartedKeyRef.current = null;
    lastSoundSecondRef.current = null;
    setCeremonyPhase('idle');
    setDrawResult(null);
    setBattlePhase(null);
    setCurrentBattleRound(null);
    setWinnerCardHidden(false);
    setSimState({
      active: false,
      targetAtMs: 0,
      entries: [],
      disqualified: [],
    });
    setNowMs(getSyncedNowMs());
  }, []);

  const handleSimDisqualifyWinner = useCallback((username: string) => {
    const clean = username.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return;
    setSimState((prev) => ({
      ...prev,
      disqualified: Array.from(new Set([...prev.disqualified, clean])).sort(),
    }));
  }, []);

  const handleSimRestoreUsername = useCallback((username: string) => {
    setSimState((prev) => ({
      ...prev,
      disqualified: prev.disqualified.filter((u) => u !== username),
    }));
  }, []);

  const handleReplayCeremony = useCallback(() => {
    soundEngine.playUiTap();
    void startBattleGauntlet(activeEntries, activeTargetAtMs, activeDisqualified);
  }, [activeEntries, activeTargetAtMs, activeDisqualified, startBattleGauntlet]);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#050507] text-white select-none">
      {/* LAYER 0: Full-Bleed True 3D INFERNO X Solar System WebGL Canvas */}
      <div className="fixed inset-0 z-0">
        <SolarSystemCanvas
          entries={activeEntries}
          stage={stage}
          secondsRemaining={secondsRemaining}
          localUsername={localEntry?.username ?? null}
          focusUsername={focusUsername}
          onFocusHandled={handleFocusHandled}
          newestUsername={newestUsername}
          winnerUsername={drawResult?.winner.username ?? null}
          rouletteActive={stage === 'roulette'}
          battleLineup={drawResult?.battleLineup}
          battleRounds={drawResult?.battleRounds}
          onBattleRoundChange={handleBattleRoundChange}
          onBattleImpact={handleBattleImpact}
          onBattleComplete={handleBattleComplete}
          onSelectEntry={(entry) => {
            soundEngine.playUiTap();
            setSelectedEntry(entry);
          }}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Subtle cinematic top & bottom edge vignettes for crisp HUD readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[5] h-40 bg-gradient-to-b from-[#050507]/80 via-[#050507]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[5] h-48 bg-gradient-to-t from-[#050507]/88 via-[#050507]/35 to-transparent"
      />

      {/* LAYER 1: Mobile-First Architectural HUD Shell (keeps center clear for 3D core!) */}
      <div className="pointer-events-none relative z-10 flex h-[100dvh] w-full flex-col justify-between">
        {/* Top Stack: HeaderBar + Compact CountdownHUD */}
        <div className="flex w-full flex-col">
          <HeaderBar
            lang={lang}
            onToggleLang={handleToggleLang}
            entrantCount={activeEntries.length}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            onOpenFairness={() => {
              soundEngine.playUiTap();
              setFairnessOpen(true);
            }}
            onSecretAdminTrigger={() => {
              soundEngine.playUiTap();
              setAdminOpen(true);
            }}
            isSimulationMode={simState.active}
            isDemoMode={config.isDemoMode}
            reducedMotion={reducedMotion}
          />

          <CountdownHUD
            lang={lang}
            stage={stage}
            secondsRemaining={secondsRemaining}
            cutoffSeconds={config.cutoffSeconds}
            targetDrawAtMs={activeTargetAtMs}
            isSimulationMode={simState.active}
            onExitSimulation={handleResetSimulation}
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Center Breathing Stage (Unobstructed 3D INFERNO X Solar System!) */}
        <div className="pointer-events-none flex-1" />

        {/* Bottom Thumb-Zone Stack: Tapped PlanetTooltip + EntryDock */}
        <div className="flex w-full flex-col">
          <div className="px-3 sm:px-6">
            <PlanetTooltip
              lang={lang}
              entry={selectedEntry}
              entryNumber={selectedEntryNumber}
              isLocalUser={
                Boolean(localEntry && selectedEntry) &&
                localEntry?.username === selectedEntry?.username
              }
              onClose={() => setSelectedEntry(null)}
            />
          </div>

          <EntryDock
            lang={lang}
            stage={stage}
            secondsRemaining={secondsRemaining}
            config={config}
            entries={activeEntries}
            localEntry={localEntry}
            localEntryNumber={localEntryNumber}
            removedNotice={removedNotice}
            onDismissRemovedNotice={() => setRemovedNotice(null)}
            isFocusingLocal={Boolean(focusUsername && focusUsername === localEntry?.username)}
            onSubmitEntry={handleSubmitEntry}
            onLocateMyPlanet={handleLocateMyPlanet}
            onShowWinnerCard={() => setWinnerCardHidden(false)}
            winnerCardHidden={winnerCardHidden}
          />
        </div>
      </div>

      {/* LAYER 2: 1v1 Ball Clash Arena HUD & Official Winner Coronation Overlay */}
      <WinnerOverlay
        lang={lang}
        stage={stage}
        drawResult={drawResult}
        battlePhase={battlePhase}
        currentRound={currentBattleRound}
        impactTick={impactTick}
        localUsername={localEntry?.username ?? null}
        isSimulationMode={simState.active}
        hiddenByUser={winnerCardHidden}
        onDismissTo3D={() => setWinnerCardHidden(true)}
        onReplayCeremony={handleReplayCeremony}
        onExitSimulation={handleResetSimulation}
        reducedMotion={reducedMotion}
      />

      {/* LAYER 3: Provably Fair & Anti-Cheat Modal */}
      <FairnessModal
        open={fairnessOpen}
        lang={lang}
        drawResult={drawResult}
        onClose={() => setFairnessOpen(false)}
      />

      {/* LAYER 3: PIN-Gated Organizer Control Drawer */}
      <AdminDrawer
        open={adminOpen}
        lang={lang}
        config={config}
        entries={liveEntries}
        drawResult={drawResult}
        isSimulationMode={simState.active}
        simDisqualified={simState.disqualified}
        onClose={() => setAdminOpen(false)}
        onStartSimulation={handleStartSimulation}
        onResetSimulation={handleResetSimulation}
        onSimDisqualifyWinner={handleSimDisqualifyWinner}
        onSimRestoreUsername={handleSimRestoreUsername}
      />
    </div>
  );
}

export default App;
