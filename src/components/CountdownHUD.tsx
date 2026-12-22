import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { Clock, Flame, Lock, Radio, RotateCcw, Sparkles } from 'lucide-react';
import type { CountdownStage, Language } from '../types/giveaway';
import { TRANSLATIONS } from '../i18n/translations';

export interface CountdownHUDProps {
  lang: Language;
  stage: CountdownStage;
  secondsRemaining: number;
  cutoffSeconds: number;
  targetDrawAtMs: number;
  isSimulationMode: boolean;
  onExitSimulation?: () => void;
  reducedMotion: boolean;
}

function formatMmtTargetLabel(targetDrawAtMs: number): string {
  try {
    // Format explicitly in Asia/Yangon (UTC+6:30)
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Yangon',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${fmt.format(new Date(targetDrawAtMs))} MMT`;
  } catch {
    return '12:00 AM MMT';
  }
}

export function CountdownHUD({
  lang,
  stage,
  secondsRemaining,
  cutoffSeconds,
  targetDrawAtMs,
  isSimulationMode,
  onExitSimulation,
  reducedMotion,
}: CountdownHUDProps) {
  const t = TRANSLATIONS[lang];
  const totalSec = Math.max(0, Math.ceil(secondsRemaining));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  const isLockedWindow =
    (stage === 'hyperdrive' && secondsRemaining <= cutoffSeconds) ||
    stage === 'final10' ||
    stage === 'roulette' ||
    stage === 'crowned';

  // Final 10 seconds centered takeover refs
  const finalDigit = stage === 'final10' ? Math.max(1, Math.min(10, totalSec)) : 0;
  const burstWrapRef = useRef<HTMLDivElement | null>(null);
  const digitRef = useRef<HTMLDivElement | null>(null);
  const ringARef = useRef<HTMLDivElement | null>(null);
  const ringBRef = useRef<HTMLDivElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (stage !== 'final10' || finalDigit <= 0) return;

    const digitEl = digitRef.current;
    const ringA = ringARef.current;
    const ringB = ringBRef.current;
    const flash = flashRef.current;
    const wrap = burstWrapRef.current;

    if (!digitEl) return;

    if (reducedMotion) {
      gsap.set(digitEl, { scale: 1, opacity: 1 });
      return;
    }

    const tl = gsap.timeline();

    tl.fromTo(
      digitEl,
      { scale: 1.55, opacity: 0, filter: 'blur(8px)' },
      {
        scale: 1,
        opacity: 1,
        filter: 'blur(0px)',
        duration: 0.36,
        ease: 'expo.out',
      },
      0,
    ).to(
      digitEl,
      {
        scale: 0.92,
        opacity: 0.88,
        duration: 0.56,
        ease: 'power2.in',
      },
      0.38,
    );

    if (ringA) {
      tl.fromTo(
        ringA,
        { scale: 0.45, opacity: 0.9 },
        { scale: 2.4, opacity: 0, duration: 0.85, ease: 'power3.out' },
        0,
      );
    }

    if (ringB) {
      tl.fromTo(
        ringB,
        { scale: 0.35, opacity: 0.65 },
        { scale: 1.85, opacity: 0, duration: 0.72, ease: 'power2.out' },
        0.08,
      );
    }

    if (flash) {
      tl.fromTo(
        flash,
        { opacity: 0.38 },
        { opacity: 0, duration: 0.42, ease: 'power2.out' },
        0,
      );
    }

    if (wrap) {
      // Crisp subtle impact micro-shake on each countdown drop
      const intensity = finalDigit <= 3 ? 6 : 3.5;
      tl.fromTo(
        wrap,
        { x: -intensity, y: intensity * 0.5 },
        {
          x: 0,
          y: 0,
          duration: 0.24,
          ease: 'elastic.out(1.4, 0.35)',
        },
        0,
      );
    }

    return () => {
      tl.kill();
    };
  }, [stage, finalDigit, reducedMotion]);

  const stageConfig = (() => {
    switch (stage) {
      case 'ignition':
        return {
          label: t.countdown.ignitionLabel,
          icon: Flame,
          borderClass:
            'border-[#FFB800]/55 shadow-[0_0_28px_rgba(255,184,0,0.22)]',
          digitClass: 'text-[#FFF4C2] drop-shadow-[0_0_18px_rgba(255,184,0,0.5)]',
          badgeClass: 'text-[#FFB800]',
        };
      case 'hyperdrive':
        return {
          label: isLockedWindow
            ? t.countdown.entriesLockedBanner
            : t.countdown.hyperdriveLabel,
          icon: isLockedWindow ? Lock : Flame,
          borderClass:
            'border-[#FFE11A]/75 animate-hyperdrive-glow',
          digitClass: 'text-[#FFE11A] drop-shadow-[0_0_24px_rgba(255,225,26,0.62)]',
          badgeClass: 'text-[#FFE11A]',
        };
      case 'final10':
        return {
          label: t.countdown.entriesLockedBanner,
          icon: Lock,
          borderClass: 'border-[#FFE11A]/80 shadow-[0_0_32px_rgba(255,225,26,0.35)]',
          digitClass: 'text-[#FFE11A]',
          badgeClass: 'text-[#FFE11A]',
        };
      case 'roulette':
        return {
          label: t.countdown.rouletteLabel,
          icon: Sparkles,
          borderClass: 'border-[#FFE11A]/65',
          digitClass: 'text-[#FFE11A]',
          badgeClass: 'text-[#FFE11A]',
        };
      case 'crowned':
        return {
          label: t.countdown.drawCompleteLabel,
          icon: Sparkles,
          borderClass: 'border-[#FFE11A]/50',
          digitClass: 'text-[#FFE11A]',
          badgeClass: 'text-[#FFE11A]',
        };
      default:
        return {
          label: `${t.countdown.liveDrawAt.split('•')[0].trim()} • ${formatMmtTargetLabel(targetDrawAtMs)}`,
          icon: Radio,
          borderClass: 'border-[#FFE11A]/22',
          digitClass: 'text-white drop-shadow-[0_0_16px_rgba(255,225,26,0.2)]',
          badgeClass: 'text-[#9CA3AF]',
        };
    }
  })();

  const StatusIcon = stageConfig.icon;

  return (
    <>
      {/* Top-Center Compact HUD (Preserves center viewport for 3D Solar System) */}
      <div className="pointer-events-none relative z-10 flex w-full flex-col items-center px-3 pt-2 sm:pt-3">
        {/* Simulation Mode Banner (hidden during roulette/crowned where WinnerOverlay owns top framing) */}
        {isSimulationMode && stage !== 'roulette' && stage !== 'crowned' && (
          <div className="pointer-events-auto mb-1.5 flex items-center gap-2 rounded-full border border-[#FFB800]/55 bg-[#1B1304]/90 px-3 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FFE11A]" />
            <span className="text-[11px] font-semibold text-[#FFE11A]">
              {t.countdown.previewModeBadge}
            </span>
            {onExitSimulation && (
              <button
                type="button"
                onClick={onExitSimulation}
                className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#FFE11A]/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#FFE11A]/25 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{t.countdown.exitPreview}</span>
              </button>
            )}
          </div>
        )}

        {/* Hide main numeric box during roulette/crowned/final10 so scene & overlays breathe */}
        {stage !== 'roulette' && stage !== 'crowned' && (
          <div
            className={`pointer-events-none relative overflow-visible rounded-2xl bg-[#0C0D12]/72 px-4 py-2 sm:px-6 sm:py-2.5 backdrop-blur-xl transition-all duration-300 border ${stageConfig.borderClass}`}
          >
            {/* Status micro-row */}
            <div className="flex items-center justify-center gap-1.5 text-center">
              <StatusIcon
                className={`h-3 w-3 shrink-0 ${
                  stage === 'calm' ? 'text-[#FFE11A]' : stageConfig.badgeClass
                }`}
                aria-hidden="true"
              />
              <span
                className={`text-[10px] sm:text-[11px] font-semibold tracking-[0.12em] uppercase ${
                  stage === 'calm' ? 'text-[#D1D5DB]' : stageConfig.badgeClass
                }`}
              >
                {stageConfig.label}
              </span>
            </div>

            {/* Tabular Countdown Clock (compacted during final10 since monumental digit owns center) */}
            {stage !== 'final10' && (
              <div
                className="mt-0.5 flex items-baseline justify-center gap-1 sm:gap-2"
                role="timer"
                aria-live="off"
                aria-label={`${hh} hours ${mm} minutes ${ss} seconds`}
              >
                <div className="flex flex-col items-center">
                  <span
                    className={`font-mono-keep font-mono text-[1.95rem] sm:text-[2.65rem] font-bold leading-none tabular-nums-strict ${stageConfig.digitClass}`}
                  >
                    {hh}
                  </span>
                  <span className="mt-0.5 text-[9px] font-medium uppercase text-[#9CA3AF]">
                    {t.countdown.hours}
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className="font-mono-keep font-mono text-[1.6rem] sm:text-[2.1rem] font-bold text-[#FFE11A]/75 leading-none -translate-y-2.5 sm:-translate-y-3"
                >
                  :
                </span>

                <div className="flex flex-col items-center">
                  <span
                    className={`font-mono-keep font-mono text-[1.95rem] sm:text-[2.65rem] font-bold leading-none tabular-nums-strict ${stageConfig.digitClass}`}
                  >
                    {mm}
                  </span>
                  <span className="mt-0.5 text-[9px] font-medium uppercase text-[#9CA3AF]">
                    {t.countdown.minutes}
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className="font-mono-keep font-mono text-[1.6rem] sm:text-[2.1rem] font-bold text-[#FFE11A]/75 leading-none -translate-y-2.5 sm:-translate-y-3"
                >
                  :
                </span>

                <div className="flex flex-col items-center">
                  <span
                    className={`font-mono-keep font-mono text-[1.95rem] sm:text-[2.65rem] font-bold leading-none tabular-nums-strict ${stageConfig.digitClass}`}
                  >
                    {ss}
                  </span>
                  <span className="mt-0.5 text-[9px] font-medium uppercase text-[#9CA3AF]">
                    {t.countdown.seconds}
                  </span>
                </div>
              </div>
            )}

            {/* Subtle T-15s locked bar when inside hyperdrive <= cutoff */}
            {stage === 'hyperdrive' && secondsRemaining > cutoffSeconds && (
              <div className="mt-1 flex items-center justify-center gap-1 text-[10px] text-[#9CA3AF]">
                <Clock className="h-3 w-3 text-[#FFB800]" aria-hidden="true" />
                <span>{t.countdown.entriesLockIn}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* FINAL 10 SECONDS CENTERED GSAP SHOCKWAVE TAKEOVER */}
      {stage === 'final10' && finalDigit > 0 && (
        <div
          ref={burstWrapRef}
          aria-live="assertive"
          className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center"
        >
          {/* Radial golden shockwave flash */}
          <div
            ref={flashRef}
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(255, 225, 26, 0.36) 0%, rgba(255, 107, 0, 0.14) 36%, transparent 72%)',
              opacity: 0,
            }}
          />

          {/* Twin expanding gold shockwave rings */}
          <div
            ref={ringARef}
            aria-hidden="true"
            className="absolute h-48 w-48 sm:h-64 sm:w-64 rounded-full border-2 border-[#FFE11A]/80 shadow-[0_0_40px_rgba(255,225,26,0.55)]"
            style={{ opacity: 0 }}
          />
          <div
            ref={ringBRef}
            aria-hidden="true"
            className="absolute h-48 w-48 sm:h-64 sm:w-64 rounded-full border border-[#FFB800]/65"
            style={{ opacity: 0 }}
          />

          {/* Monumental Digit */}
          <div
            ref={digitRef}
            className="relative flex flex-col items-center justify-center select-none"
          >
            <span
              className="font-mono-keep font-display text-[clamp(6.25rem,28vw,13rem)] font-bold leading-none tabular-nums-strict bg-gradient-to-b from-white via-[#FFE11A] to-[#FF6B00] bg-clip-text text-transparent"
              style={{
                filter:
                  'drop-shadow(0 0 36px rgba(255, 225, 26, 0.72)) drop-shadow(0 8px 24px rgba(0, 0, 0, 0.85))',
              }}
            >
              {finalDigit}
            </span>
            <span className="mt-2 rounded-full border border-[#FFE11A]/45 bg-[#050507]/80 px-4 py-1 text-[11px] sm:text-xs font-bold tracking-[0.2em] uppercase text-[#FFE11A] backdrop-blur-md">
              {t.countdown.finalSecondsLabel}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
