import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Users, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../types/giveaway';
import { TRANSLATIONS } from '../i18n/translations';

export interface HeaderBarProps {
  lang: Language;
  onToggleLang: () => void;
  entrantCount: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenFairness: () => void;
  onSecretAdminTrigger: () => void;
  isSimulationMode: boolean;
  isDemoMode: boolean;
  reducedMotion: boolean;
}

export function HeaderBar({
  lang,
  onToggleLang,
  entrantCount,
  soundEnabled,
  onToggleSound,
  onOpenFairness,
  onSecretAdminTrigger,
  isSimulationMode,
  isDemoMode,
  reducedMotion,
}: HeaderBarProps) {
  const t = TRANSLATIONS[lang];
  const tapTimestampsRef = useRef<number[]>([]);
  const prevCountRef = useRef<number>(entrantCount);
  const [countPop, setCountPop] = useState(false);
  const [showSoundHint, setShowSoundHint] = useState(true);

  // Pulse entrant counter whenever a new user joins
  useEffect(() => {
    if (entrantCount > prevCountRef.current && !reducedMotion) {
      setCountPop(true);
      const timer = window.setTimeout(() => setCountPop(false), 560);
      prevCountRef.current = entrantCount;
      return () => window.clearTimeout(timer);
    }
    prevCountRef.current = entrantCount;
    return undefined;
  }, [entrantCount, reducedMotion]);

  // Dismiss subtle sound hint once sound is toggled or after 7s
  useEffect(() => {
    if (soundEnabled) {
      setShowSoundHint(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setShowSoundHint(false), 7500);
    return () => window.clearTimeout(timer);
  }, [soundEnabled]);

  const handleBrandTap = () => {
    const now = Date.now();
    // Retain taps within a 1.8s window for 5-tap secret admin trigger
    const recent = [...tapTimestampsRef.current.filter((ts) => now - ts < 1800), now];
    tapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      tapTimestampsRef.current = [];
      onSecretAdminTrigger();
    }
  };

  return (
    <header
      className="pointer-events-auto relative z-20 w-full border-b border-[#FFE11A]/15 bg-[#050507]/75 backdrop-blur-xl"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      {/* Crisp top gold hairline shimmer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FFE11A]/50 to-transparent"
      />

      <div className="mx-auto flex h-[54px] sm:h-[60px] max-w-[1400px] items-center justify-between gap-2 px-3 sm:px-6">
        {/* Left: INFERNO X Brand Mark (5 rapid taps opens AdminDrawer) */}
        <button
          type="button"
          onClick={handleBrandTap}
          className="group flex min-h-[44px] min-w-0 shrink items-center gap-2 sm:gap-2.5 rounded-lg pr-1 text-left cursor-pointer"
          aria-label="INFERNO X"
        >
          <img
            src={`${import.meta.env.BASE_URL}assets/inferno-x-logo.png`}
            alt="INFERNO X"
            width={34}
            height={34}
            className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 object-contain drop-shadow-[0_0_12px_rgba(255,225,26,0.45)] transition-transform duration-200 group-active:scale-95"
          />
          <div className="flex min-w-0 flex-col justify-center">
            <div className="flex items-center gap-1.5">
              <span className="brand-latin font-display text-[14px] sm:text-[16px] font-bold tracking-[0.09em] text-white leading-none">
                {t.brand.name}
              </span>
              {isSimulationMode ? (
                <span className="hidden xs:inline-flex items-center rounded border border-[#FFB800]/50 bg-[#FFB800]/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#FFE11A] leading-none">
                  {t.brand.simulationTag}
                </span>
              ) : isDemoMode ? (
                <span className="hidden sm:inline-flex items-center rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#9CA3AF] leading-none">
                  {t.brand.demoTag}
                </span>
              ) : null}
            </div>
            <span className="truncate text-[10px] sm:text-[11px] font-semibold text-[#FFE11A] leading-tight mt-0.5">
              <span className="sm:hidden">{t.brand.prizeShort}</span>
              <span className="hidden sm:inline">{t.brand.prizeFull}</span>
            </span>
          </div>
        </button>

        {/* Right: Compact Architectural Controls */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Live Entrants Counter */}
          <div
            className={`flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full border border-[#FFE11A]/22 bg-[#0C0D12]/85 px-2 sm:px-3 transition-colors ${
              countPop ? 'animate-entrant-pop' : ''
            }`}
            aria-label={`${entrantCount} ${t.header.entrantsLabel}`}
            title={`${entrantCount} ${t.header.entrantsLabel}`}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]"
            />
            <Users className="h-3.5 w-3.5 shrink-0 text-[#FFE11A]" aria-hidden="true" />
            <span className="font-mono-keep font-mono text-[12px] sm:text-[13px] font-bold text-white tabular-nums-strict leading-none">
              {entrantCount}
            </span>
            <span className="hidden md:inline text-[11px] font-medium text-[#9CA3AF]">
              {t.header.entrantsLabel}
            </span>
          </div>

          {/* Sound Toggle with friendly initial hint */}
          <div className="relative">
            <button
              type="button"
              data-sound-toggle="true"
              onClick={() => {
                setShowSoundHint(false);
                onToggleSound();
              }}
              aria-label={soundEnabled ? t.header.soundOn : t.header.soundOff}
              aria-pressed={soundEnabled}
              title={soundEnabled ? t.header.soundOn : t.header.soundEnableHint}
              className={`flex min-h-[44px] min-w-[40px] sm:min-w-[44px] items-center justify-center rounded-xl border transition-all duration-200 cursor-pointer ${
                soundEnabled
                  ? 'border-[#FFE11A]/50 bg-[#FFE11A]/15 text-[#FFE11A] shadow-[0_0_16px_rgba(255,225,26,0.2)]'
                  : 'border-white/10 bg-[#0C0D12]/80 text-[#9CA3AF] hover:border-[#FFE11A]/30 hover:text-white'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {showSoundHint && !soundEnabled && (
              <div
                role="status"
                className="pointer-events-none absolute right-0 top-[calc(100%+6px)] hidden sm:flex whitespace-nowrap items-center gap-1.5 rounded-lg border border-[#FFE11A]/30 bg-[#0C0D12]/95 px-2.5 py-1 text-[11px] font-medium text-[#FFE11A] shadow-xl"
              >
                <Volume2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t.header.soundEnableHint}</span>
              </div>
            )}
          </div>

          {/* Language Toggle: EN | မြန်မာ */}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.header.switchLangAria}
            className="flex min-h-[44px] items-center gap-1 rounded-xl border border-white/12 bg-[#0C0D12]/85 px-2 sm:px-3 text-[11px] sm:text-[12px] font-semibold transition-all duration-200 hover:border-[#FFE11A]/40 cursor-pointer"
          >
            <span
              className={`transition-colors ${
                lang === 'en' ? 'text-[#FFE11A]' : 'text-[#9CA3AF]'
              }`}
            >
              EN
            </span>
            <span aria-hidden="true" className="text-white/25">
              |
            </span>
            <span
              className={`transition-colors ${
                lang === 'my' ? 'text-[#FFE11A]' : 'text-[#9CA3AF]'
              }`}
              style={{ fontFamily: "'Pyidaungsu', sans-serif", letterSpacing: 0 }}
            >
              မြန်မာ
            </span>
          </button>

          {/* Provably Fair Modal Trigger */}
          <button
            type="button"
            onClick={onOpenFairness}
            aria-label={t.header.fairnessLabel}
            title={t.header.fairnessLabel}
            className="flex min-h-[44px] min-w-[40px] sm:min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#0C0D12]/80 px-2 sm:px-2.5 text-[#9CA3AF] transition-all duration-200 hover:border-[#FFE11A]/40 hover:text-[#FFE11A] cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#FFE11A]" aria-hidden="true" />
            <span className="hidden lg:inline text-[12px] font-medium text-white">
              {t.header.fairnessLabel}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
