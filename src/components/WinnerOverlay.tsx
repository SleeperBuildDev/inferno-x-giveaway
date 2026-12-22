import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Check,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  Flame,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
  Zap,
} from 'lucide-react';
import type {
  BattlePhase,
  BattleRound,
  CountdownStage,
  DrawResult,
  Language,
} from '../types/giveaway';
import { TRANSLATIONS } from '../i18n/translations';

export interface WinnerOverlayProps {
  lang: Language;
  stage: CountdownStage;
  drawResult: DrawResult | null;
  battlePhase: BattlePhase | null;
  currentRound: BattleRound | null;
  impactTick: number;
  localUsername: string | null;
  isSimulationMode: boolean;
  hiddenByUser: boolean;
  onDismissTo3D: () => void;
  onReplayCeremony: () => void;
  onExitSimulation?: () => void;
  reducedMotion: boolean;
}

function formatMmtDrawStamp(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Yangon',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return '00:00:00';
  }
}

export function WinnerOverlay({
  lang,
  stage,
  drawResult,
  battlePhase,
  currentRound,
  impactTick,
  localUsername,
  isSimulationMode,
  hiddenByUser,
  onDismissTo3D,
  onReplayCeremony,
  onExitSimulation,
  reducedMotion,
}: WinnerOverlayProps) {
  const t = TRANSLATIONS[lang];
  const [copiedProof, setCopiedProof] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const vsBarRef = useRef<HTMLDivElement | null>(null);
  const elimFlashRef = useRef<HTMLDivElement | null>(null);

  // Subtle kinetic pulse on the top VS bar at the exact frame of each 3D ball crash
  useEffect(() => {
    if (stage !== 'roulette' || impactTick === 0 || reducedMotion) return;
    const vsEl = vsBarRef.current;
    if (vsEl) {
      gsap.fromTo(
        vsEl,
        { scale: 1.045, borderColor: 'rgba(255, 225, 26, 0.95)' },
        {
          scale: 1,
          borderColor: 'rgba(255, 225, 26, 0.35)',
          duration: 0.32,
          ease: 'power2.out',
          overwrite: 'auto',
        },
      );
    }
    const flashEl = elimFlashRef.current;
    if (flashEl) {
      gsap.fromTo(
        flashEl,
        { opacity: 0, y: 8, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.22,
          ease: 'back.out(1.6)',
          overwrite: 'auto',
        },
      );
    }
  }, [impactTick, stage, reducedMotion]);

  // Entrance GSAP animation for Coronation Card
  useEffect(() => {
    if (stage !== 'crowned' || hiddenByUser) return;
    const el = cardRef.current;
    if (!el) return;

    if (reducedMotion) {
      gsap.set(el, { opacity: 1, y: 0, scale: 1 });
      return;
    }

    const anim = gsap.fromTo(
      el,
      { opacity: 0, y: 28, scale: 0.93 },
      { opacity: 1, y: 0, scale: 1, duration: 0.65, ease: 'expo.out' },
    );

    return () => {
      anim.kill();
    };
  }, [stage, hiddenByUser, drawResult?.drawHash, reducedMotion]);

  if (stage !== 'roulette' && stage !== 'crowned') {
    return null;
  }

  // ============================================================================
  // PHASE A: 1v1 BALL CLASH GAUNTLET ARENA HUD
  // Pinned cleanly at top & bottom so the ENTIRE center viewport stays 100% open
  // for watching the 3D Profile Balls slam, spark, and shatter!
  // ============================================================================
  if (stage === 'roulette') {
    const totalEntrants = drawResult?.totalEntries ?? 0;
    const isAligning = !currentRound || battlePhase === 'align';
    const isClashMoment = Boolean(currentRound && battlePhase === 'clash');
    const isFinalClash = Boolean(currentRound?.isFinal);

    const survivorsLeft = isAligning
      ? totalEntrants
      : isClashMoment
        ? currentRound!.remainingAfter
        : currentRound!.remainingAfter + 1;

    const progressPct =
      totalEntrants <= 1
        ? 100
        : Math.min(
            100,
            Math.max(
              4,
              Math.round(((totalEntrants - survivorsLeft) / Math.max(1, totalEntrants - 1)) * 100),
            ),
          );

    const leftEliminated = isClashMoment && currentRound?.survivingSide === 'right';
    const rightEliminated = isClashMoment && currentRound?.survivingSide === 'left';
    const leftSurvived = isClashMoment && currentRound?.survivingSide === 'left';
    const rightSurvived = isClashMoment && currentRound?.survivingSide === 'right';

    // Determine active win-streak badge (>= 2) for left/right fighter cleanly on duel & clash
    const prevRound =
      currentRound && currentRound.roundIndex > 0
        ? (drawResult?.battleRounds?.[currentRound.roundIndex - 1] ?? null)
        : null;

    let leftStreak = 0;
    let rightStreak = 0;
    if (currentRound) {
      if (isClashMoment) {
        if (currentRound.survivingSide === 'left') {
          leftStreak = currentRound.survivorStreak;
        } else {
          rightStreak = currentRound.survivorStreak;
        }
      } else if (prevRound) {
        const defendingSide = currentRound.incomingSide === 'right' ? 'left' : 'right';
        if (defendingSide === 'left') {
          leftStreak = prevRound.survivorStreak;
        } else {
          rightStreak = prevRound.survivorStreak;
        }
      }
    }

    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between">
        {/* TOP COMPACT BATTLE VS STRIP (below HeaderBar) */}
        <div
          className="flex flex-col items-center px-3 sm:px-6"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 60px)' }}
        >
          {/* Round / Mode Eyebrow Pill */}
          {isFinalClash ? (
            <div className="animate-hyperdrive-glow inline-flex items-center gap-1.5 rounded-full border border-[#FFE11A] bg-[#1F1202]/92 px-3.5 py-1 shadow-[0_0_28px_rgba(255,225,26,0.45)] backdrop-blur-md">
              <Flame className="h-3.5 w-3.5 shrink-0 text-[#FFE11A]" aria-hidden="true" />
              <span className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#FFE11A]">
                {t.winner.battleFinalBadge}
              </span>
              <Flame className="h-3.5 w-3.5 shrink-0 text-[#FFE11A]" aria-hidden="true" />
            </div>
          ) : isAligning ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FFE11A]/45 bg-[#0C0D12]/88 px-3.5 py-1 backdrop-blur-md">
              <Swords className="h-3.5 w-3.5 shrink-0 text-[#FFE11A]" aria-hidden="true" />
              <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#FFE11A]">
                {t.winner.battleAlignEyebrow}
              </span>
              {totalEntrants > 0 && (
                <span className="font-mono-keep ml-1 rounded bg-[#FFE11A]/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {totalEntrants}
                </span>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FFE11A]/35 bg-[#0C0D12]/85 px-3 py-0.5 backdrop-blur-md">
              <Swords className="h-3 w-3 shrink-0 text-[#FFE11A]" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase text-[#FFE11A]">
                {t.winner.battleRoundPrefix} #{currentRound!.roundIndex + 1} /{' '}
                {currentRound!.totalRounds}
              </span>
            </div>
          )}

          {/* Alignment Subtitle OR Active 1v1 VS Strip (Matches 3D Left / Right Balls 1-to-1) */}
          {isAligning ? (
            <p className="mt-1.5 rounded-full bg-[#050507]/70 px-3 py-0.5 text-center text-[11.5px] sm:text-[12px] font-medium text-[#D1D5DB] backdrop-blur-sm">
              {t.winner.battleAlignSub}
            </p>
          ) : (
            <div
              ref={vsBarRef}
              className={`mt-1.5 grid w-full max-w-[440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-2xl border bg-[#0A0B10]/86 px-3 py-2 backdrop-blur-xl transition-colors ${
                isFinalClash
                  ? 'border-[#FFE11A]/80 shadow-[0_0_32px_rgba(255,225,26,0.3)]'
                  : 'border-[#FFE11A]/35 shadow-[0_10px_30px_rgba(0,0,0,0.65)]'
              }`}
            >
              {/* LEFT FIGHTER (Synced 1-to-1 with 3D Left Duel Pad) */}
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
                    leftEliminated
                      ? 'bg-[#F43F5E]/60'
                      : leftSurvived
                        ? 'bg-[#FFE11A] shadow-[0_0_12px_#FFE11A]'
                        : currentRound!.incomingSide === 'left'
                          ? 'bg-[#FFB800]'
                          : 'bg-[#FFE11A]'
                  }`}
                />
                <span
                  className={`font-mono-keep truncate text-[12px] sm:text-[14px] font-bold transition-all ${
                    leftEliminated
                      ? 'text-[#9CA3AF]/55 line-through'
                      : leftSurvived
                        ? 'text-[#FFE11A] drop-shadow-[0_0_10px_rgba(255,225,26,0.65)]'
                        : 'text-white'
                  }`}
                >
                  {currentRound!.leftFighter.display}
                </span>
                {leftStreak >= 2 && !leftEliminated && (
                  <span
                    className="inline-flex shrink-0 items-center gap-0.5 rounded border border-[#FFE11A]/45 bg-[#FFB800]/20 px-1 py-0.5 font-mono-keep text-[10px] font-bold leading-none text-[#FFE11A]"
                    title={`${leftStreak} win streak`}
                  >
                    <Flame className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    <span>{leftStreak}×</span>
                  </span>
                )}
              </div>

              {/* Center Electric Gold VS Emblem */}
              <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-[#FFE11A]/45 bg-[#FFE11A]/15 px-2 py-0.5">
                <Zap className="h-3 w-3 text-[#FFE11A]" aria-hidden="true" />
                <span className="brand-latin font-display text-[11px] font-bold tracking-[0.12em] text-[#FFE11A]">
                  VS
                </span>
                <Zap className="h-3 w-3 text-[#FFE11A]" aria-hidden="true" />
              </div>

              {/* RIGHT FIGHTER (Synced 1-to-1 with 3D Right Duel Pad) */}
              <div className="flex min-w-0 items-center justify-end gap-1.5">
                {rightStreak >= 2 && !rightEliminated && (
                  <span
                    className="inline-flex shrink-0 items-center gap-0.5 rounded border border-[#FFE11A]/45 bg-[#FFB800]/20 px-1 py-0.5 font-mono-keep text-[10px] font-bold leading-none text-[#FFE11A]"
                    title={`${rightStreak} win streak`}
                  >
                    <Flame className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    <span>{rightStreak}×</span>
                  </span>
                )}
                <span
                  className={`font-mono-keep truncate text-right text-[12px] sm:text-[14px] font-bold transition-all ${
                    rightEliminated
                      ? 'text-[#9CA3AF]/55 line-through'
                      : rightSurvived
                        ? 'text-[#FFE11A] drop-shadow-[0_0_10px_rgba(255,225,26,0.65)]'
                        : 'text-white'
                  }`}
                >
                  {currentRound!.rightFighter.display}
                </span>
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
                    rightEliminated
                      ? 'bg-[#F43F5E]/60'
                      : rightSurvived
                        ? 'bg-[#FFE11A] shadow-[0_0_12px_#FFE11A]'
                        : currentRound!.incomingSide === 'right'
                          ? 'bg-[#FFB800]'
                          : 'bg-[#FFE11A]'
                  }`}
                />
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM COMPACT SURVIVORS COUNTER & ELIMINATION FLASH */}
        <div
          className="flex flex-col items-center px-3 sm:px-6"
          style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom, 0.85rem))' }}
        >
          {/* Brief Elimination / Advance Flash on Impact */}
          {isClashMoment && currentRound && (
            <div
              ref={elimFlashRef}
              role="status"
              aria-live="polite"
              className="mb-2 flex max-w-[440px] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-xl border border-[#FFE11A]/40 bg-[#0A0B10]/90 px-3 py-1.5 text-center text-[11px] sm:text-[12px] font-semibold shadow-xl backdrop-blur-xl"
            >
              <span className="inline-flex items-center gap-1 text-[#FB7185]">
                <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="font-mono-keep font-bold">
                  {currentRound.eliminated.display}
                </span>
                <span>{t.winner.battleEliminated}</span>
              </span>
              <span aria-hidden="true" className="text-white/30">
                —
              </span>
              <span className="inline-flex items-center gap-1 text-[#FFE11A]">
                <span className="font-mono-keep font-bold">
                  {currentRound.survivor.display}
                </span>
                <span>
                  {currentRound.isFinal
                    ? t.winner.battleLastStandingFlash
                    : t.winner.battleAdvances}
                </span>
              </span>
            </div>
          )}

          {/* Compact X / N Survivors Left Pill with Progress Hairline */}
          <div className="relative w-full max-w-[300px] overflow-hidden rounded-full border border-[#FFE11A]/35 bg-[#0C0D12]/88 px-4 py-2 text-center shadow-[0_10px_32px_rgba(0,0,0,0.72)] backdrop-blur-xl">
            <div className="flex items-center justify-center gap-2">
              <Users className="h-3.5 w-3.5 shrink-0 text-[#FFE11A]" aria-hidden="true" />
              <span className="font-mono-keep text-[13px] font-bold text-[#FFE11A] tabular-nums-strict">
                {survivorsLeft} / {totalEntrants}
              </span>
              <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-white">
                {t.winner.battleSurvivorsLeft}
              </span>
            </div>
            {/* Bottom gold progress hairline */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10"
            >
              <div
                className="h-full bg-gradient-to-r from-[#FFB800] to-[#FFE11A] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // PHASE B: CROWNED (if user dismissed to admire 3D supernova, EntryDock restores)
  // ============================================================================
  if (hiddenByUser) {
    return null;
  }

  // Edge Case: Zero eligible entries at draw time
  if (!drawResult) {
    return (
      <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#050507]/70 p-4 backdrop-blur-md">
        <div
          ref={cardRef}
          className="inferno-glass-strong w-full max-w-[420px] rounded-3xl p-6 text-center"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#FFE11A]/35 bg-[#FFE11A]/10 text-[#FFE11A]">
            <Users className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold text-white">
            {t.winner.noEntrantsTitle}
          </h2>
          <p className="mt-2 text-sm text-[#9CA3AF]">{t.winner.noEntrantsBody}</p>
          <div className="mt-5 flex flex-col gap-2">
            {isSimulationMode && onExitSimulation && (
              <button
                type="button"
                onClick={onExitSimulation}
                className="inferno-gold-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t.winner.returnToLive}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismissTo3D}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10 cursor-pointer"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>{t.winner.view3dScene}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isLocalWinner =
    Boolean(localUsername) &&
    localUsername?.toLowerCase() === drawResult.winner.username.toLowerCase();
  const excludedCount = drawResult.excludedUsernames?.length ?? 0;
  const clashesSurvived = (drawResult.battleRounds ?? []).filter(
    (r) => r.survivor.username === drawResult.winner.username,
  ).length;

  const clashBadgeText =
    clashesSurvived > 1
      ? `${t.winner.battleLastStandingBadge} · ${t.winner.battleSurvivedTemplate.replace('{n}', String(clashesSurvived))}`
      : clashesSurvived === 1
        ? `${t.winner.battleLastStandingBadge} · ${t.winner.battleSurvivedSingle}`
        : t.winner.battleSoleChallenger;

  const copyText = async (text: string, which: 'proof' | 'hash') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'proof') {
        setCopiedProof(true);
        window.setTimeout(() => setCopiedProof(false), 2200);
      } else {
        setCopiedHash(true);
        window.setTimeout(() => setCopiedHash(false), 2200);
      }
    } catch {
      // Clipboard fallback unavailable
    }
  };

  const proofSummaryText = [
    `INFERNO X — 12-Month Telegram Premium Giveaway`,
    `Official Winner: ${drawResult.winner.display} (${drawResult.winner.telegramUrl})`,
    `Battle Result: Last Ball Standing (Survived ${clashesSurvived} 1v1 Clashes)`,
    `Eligible Entrants: ${drawResult.totalEntries}`,
    `Draw Timestamp (MMT): ${formatMmtDrawStamp(drawResult.drawnAtMs)} MMT`,
    `SHA-256 Draw Hash: ${drawResult.drawHash}`,
    excludedCount > 0
      ? `Excluded (Premium): ${drawResult.excludedUsernames?.map((u) => `@${u}`).join(', ')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.winner.officialWinner}
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#050507]/62 p-3 sm:p-6 backdrop-blur-sm inferno-scroll"
    >
      <div
        ref={cardRef}
        className="relative my-auto w-full max-w-[450px] overflow-hidden rounded-3xl border border-[#FFE11A]/55 bg-[#0A0B10]/94 p-5 sm:p-6 shadow-[0_0_70px_rgba(255,225,26,0.22),0_24px_64px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
      >
        {/* Top radiant gold aura */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32"
          style={{
            background:
              'radial-gradient(ellipse at 50% 0%, rgba(255, 225, 26, 0.24) 0%, rgba(255, 184, 0, 0.06) 55%, transparent 80%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFE11A] to-transparent"
        />

        {/* Simulation Banner */}
        {isSimulationMode && (
          <div className="relative mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#FFB800]/45 bg-[#FFB800]/12 px-3 py-1.5 text-[11px] font-semibold text-[#FFE11A]">
            <span>{t.winner.simulationNotice}</span>
          </div>
        )}

        {/* Glowing Crown Emblem */}
        <div className="relative flex flex-col items-center text-center">
          <div className="animate-crown-float relative flex h-16 w-16 items-center justify-center rounded-2xl border border-[#FFE11A]/60 bg-gradient-to-b from-[#FFE11A]/25 to-[#FFB800]/10 shadow-[0_0_32px_rgba(255,225,26,0.4)]">
            <Crown className="h-8 w-8 text-[#FFE11A]" aria-hidden="true" />
          </div>

          {/* Last Ball Standing Achievement Pill */}
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#FFE11A]/50 bg-[#FFE11A]/12 px-3 py-1 text-[10.5px] sm:text-[11px] font-bold tracking-[0.08em] uppercase text-[#FFE11A]">
            <Swords className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{clashBadgeText}</span>
          </div>

          <p className="mt-2 text-[11px] font-bold tracking-[0.2em] uppercase text-white/85">
            {t.winner.officialWinner}
          </p>
          <p className="mt-0.5 text-[12px] sm:text-[13px] font-semibold text-[#D1D5DB]">
            {t.winner.prizeSubtitle}
          </p>

          {isLocalWinner && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#FFE11A]/70 bg-[#FFE11A]/18 px-3.5 py-1 text-[11px] font-bold text-[#FFE11A]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.winner.youWonBadge}</span>
            </div>
          )}

          {/* Monumental Winner Handle */}
          <div className="mt-3 w-full rounded-2xl border border-[#FFE11A]/35 bg-[#050507]/85 px-4 py-3.5 shadow-inner">
            <h2 className="font-mono-keep break-all text-[1.55rem] sm:text-[1.95rem] font-bold leading-tight text-white drop-shadow-[0_0_20px_rgba(255,225,26,0.45)]">
              {drawResult.winner.display}
            </h2>
          </div>
        </div>

        {/* Verifiable Proof Grid */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-white/10 bg-[#11131B]/90 px-3 py-2">
            <p className="text-[10px] font-medium uppercase text-[#9CA3AF]">
              {t.winner.totalEntrants}
            </p>
            <p className="font-mono-keep mt-0.5 text-[15px] font-bold text-white tabular-nums-strict">
              {drawResult.totalEntries}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#11131B]/90 px-3 py-2">
            <p className="text-[10px] font-medium uppercase text-[#9CA3AF]">
              {t.winner.drawTime}
            </p>
            <p className="font-mono-keep mt-0.5 text-[13px] sm:text-[14px] font-bold text-white tabular-nums-strict">
              {formatMmtDrawStamp(drawResult.drawnAtMs)}
            </p>
          </div>
        </div>

        {/* Draw Hash Row */}
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#FFE11A]/20 bg-[#11131B]/90 px-3 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase text-[#9CA3AF]">
              <ShieldCheck className="h-3 w-3 text-[#FFE11A]" aria-hidden="true" />
              <span>{t.winner.drawHash}</span>
            </div>
            <p className="font-mono-keep mt-0.5 truncate text-[12px] font-semibold text-[#FFE11A]">
              {drawResult.drawHash.slice(0, 16)}…
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText(drawResult.drawHash, 'hash')}
            className="flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 text-[11px] font-semibold text-white hover:border-[#FFE11A]/40 hover:text-[#FFE11A] cursor-pointer"
          >
            {copiedHash ? (
              <Check className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copiedHash ? t.fairness.copied : t.fairness.copyHash}</span>
          </button>
        </div>

        {excludedCount > 0 && (
          <p className="mt-2 text-center text-[11px] text-[#9CA3AF]">
            <span className="font-mono-keep font-semibold text-[#FFB800]">
              {excludedCount}
            </span>{' '}
            {t.winner.disqualifiedSkippedNote}
          </p>
        )}

        {/* Primary Action: Direct Open t.me/<winner> */}
        <a
          href={drawResult.winner.telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inferno-gold-btn mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[14px] sm:text-[15px] font-bold cursor-pointer"
        >
          <span>
            {t.winner.openTelegram} t.me/{drawResult.winner.username}
          </span>
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>

        {/* Secondary Action Row */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => copyText(proofSummaryText, 'proof')}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/14 bg-[#13151E] px-3 text-[12px] font-semibold text-white transition-colors hover:border-[#FFE11A]/40 hover:text-[#FFE11A] cursor-pointer"
          >
            {copiedProof ? (
              <Check className="h-4 w-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {copiedProof ? t.winner.proofCopied : t.winner.copyProof}
            </span>
          </button>

          <button
            type="button"
            onClick={onReplayCeremony}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#FFE11A]/30 bg-[#FFE11A]/10 px-3 text-[12px] font-semibold text-[#FFE11A] transition-colors hover:bg-[#FFE11A]/20 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.winner.replayCeremony}</span>
          </button>
        </div>

        {/* Explore 3D Supernova / Exit Preview */}
        <div className="mt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onDismissTo3D}
            className="flex min-h-[44px] items-center gap-1.5 px-3 text-[12px] font-medium text-[#9CA3AF] hover:text-white cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.winner.view3dScene}</span>
          </button>

          {isSimulationMode && onExitSimulation && (
            <button
              type="button"
              onClick={onExitSimulation}
              className="flex min-h-[44px] items-center gap-1.5 px-3 text-[12px] font-semibold text-[#FFB800] hover:text-[#FFE11A] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.winner.returnToLive}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
