import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  AtSign,
  Check,
  CheckCircle2,
  Crosshair,
  Crown,
  KeyRound,
  Loader2,
  Lock,
  Orbit,
  Send,
  Trophy,
  X,
} from 'lucide-react';
import type {
  CountdownStage,
  GiveawayConfig,
  GiveawayEntry,
  Language,
  SubmitEntryResult,
} from '../types/giveaway';
import { normalizeTelegramInput } from '../lib/username';
import { TRANSLATIONS } from '../i18n/translations';

export interface EntryDockProps {
  lang: Language;
  stage: CountdownStage;
  secondsRemaining: number;
  config: GiveawayConfig;
  entries: GiveawayEntry[];
  localEntry: GiveawayEntry | null;
  localEntryNumber: number | null;
  removedNotice: { display: string; isPremiumRejected: boolean } | null;
  onDismissRemovedNotice: () => void;
  isFocusingLocal: boolean;
  onSubmitEntry: (params: {
    rawInput: string;
    passcode?: string;
  }) => Promise<SubmitEntryResult>;
  onLocateMyPlanet: () => void;
  onShowWinnerCard?: () => void;
  winnerCardHidden?: boolean;
}

export function EntryDock({
  lang,
  stage,
  secondsRemaining,
  config,
  entries,
  localEntry,
  localEntryNumber,
  removedNotice,
  onDismissRemovedNotice,
  isFocusingLocal,
  onSubmitEntry,
  onLocateMyPlanet,
  onShowWinnerCard,
  winnerCardHidden = false,
}: EntryDockProps) {
  const t = TRANSLATIONS[lang];

  const [rawInput, setRawInput] = useState('');
  const [passcode, setPasscode] = useState('');
  const [confirmedNonPremium, setConfirmedNonPremium] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ en: string; my: string } | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const normalized = useMemo(() => {
    if (!rawInput.trim()) return null;
    return normalizeTelegramInput(rawInput);
  }, [rawInput]);

  const usernameAlreadyInPool = useMemo(() => {
    if (isSubmitting || !normalized || !normalized.ok) return false;
    return entries.some((e) => e.username === normalized.username);
  }, [entries, normalized, isSubmitting]);

  const usernameRejectedPremium = useMemo(() => {
    if (!normalized || !normalized.ok) return false;
    return (config.rejectedPremiumUsernames ?? []).includes(normalized.username);
  }, [config.rejectedPremiumUsernames, normalized]);

  const isCutoffLocked =
    stage === 'final10' ||
    stage === 'roulette' ||
    stage === 'crowned' ||
    (stage === 'hyperdrive' && secondsRemaining <= config.cutoffSeconds) ||
    secondsRemaining <= config.cutoffSeconds;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isCutoffLocked || localEntry) return;
    setHasInteracted(true);
    setSubmitError(null);

    const check = normalizeTelegramInput(rawInput);
    if (!check.ok) {
      setSubmitError({ en: check.messageEn, my: check.messageMy });
      return;
    }

    if (!confirmedNonPremium) {
      setSubmitError({
        en: TRANSLATIONS.en.dock.nonPremiumRequiredError,
        my: TRANSLATIONS.my.dock.nonPremiumRequiredError,
      });
      return;
    }

    if (config.passcodeEnabled && !passcode.trim()) {
      setSubmitError({
        en: 'Please enter the group passcode to join.',
        my: 'ပါဝင်ရန် ဂရု(ပ်) လျှို့ဝှက်ကုဒ်ကို ထည့်သွင်းပါ။',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onSubmitEntry({
        rawInput,
        passcode: config.passcodeEnabled ? passcode.trim() : undefined,
      });
      if (!res.ok) {
        setSubmitError({ en: res.messageEn, my: res.messageMy });
      } else {
        setSubmitError(null);
      }
    } catch {
      setSubmitError({
        en: 'Could not reach the giveaway server. Please try again.',
        my: 'ဆာဗာသို့ ချိတ်ဆက်၍မရပါ။ ခဏနေပြီး ထပ်မံကြိုးစားပါ။',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // During roulette, WinnerOverlay owns cinema framing
  if (stage === 'roulette') {
    return null;
  }

  // During crowned while Coronation Card is visible, keep bottom clear
  if (stage === 'crowned' && !winnerCardHidden) {
    return null;
  }

  return (
    <div
      className="pointer-events-none relative z-20 w-full px-3 sm:px-6"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0.75rem))' }}
    >
      {/* Subtle 1-line orbit guidance right above dock */}
      {(stage === 'calm' || stage === 'ignition') && (
        <div className="mb-1.5 flex items-center justify-center gap-1.5 text-center">
          <Orbit className="h-3 w-3 shrink-0 text-[#FFE11A]/75" aria-hidden="true" />
          <span className="text-[11px] font-medium text-[#9CA3AF]">
            {entries.length === 0 ? t.dock.noEntriesYet : t.dock.orbitHint}
          </span>
        </div>
      )}

      <div className="pointer-events-auto mx-auto w-full max-w-[460px] space-y-2">
        {/* Graceful Removed / Premium-Rejected & Device Unlocked Notice above re-opened form */}
        {removedNotice && !localEntry && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-start justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 backdrop-blur-xl shadow-lg border ${
              removedNotice.isPremiumRejected
                ? 'border-[#FFB800]/60 bg-[#1B1304]/92'
                : 'border-[#F43F5E]/45 bg-[#190B10]/92'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {removedNotice.isPremiumRejected ? (
                <Crown
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#FFE11A]"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#FB7185]"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                {removedNotice.isPremiumRejected ? (
                  <p className="text-[12px] font-medium text-[#FEF3C7]">
                    <span className="font-mono-keep font-bold text-[#FFE11A]">
                      {removedNotice.display}
                    </span>{' '}
                    {lang === 'my'
                      ? t.dock.premiumRejectedBannerMy
                      : t.dock.premiumRejectedBannerEn}
                  </p>
                ) : (
                  <>
                    <p className="text-[12px] font-bold text-[#FDA4AF]">
                      {t.dock.removedEntryTitle}:{' '}
                      <span className="font-mono-keep text-white">
                        {removedNotice.display}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#E5E7EB]">
                      {t.dock.removedEntryBody}
                    </p>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissRemovedNotice}
              aria-label={t.dock.dismissNotice}
              className="flex min-h-[36px] min-w-[36px] -mt-1 -mr-1 shrink-0 items-center justify-center rounded-lg text-[#9CA3AF] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* STATE 1: CROWNED (while exploring 3D supernova) */}
        {stage === 'crowned' && winnerCardHidden ? (
          <div className="inferno-glass-strong flex items-center justify-between gap-3 rounded-2xl p-3 sm:p-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FFE11A]/40 bg-[#FFE11A]/15 text-[#FFE11A]">
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-white">
                  {t.dock.drawCompleteTitle}
                </p>
                {localEntry && (
                  <p className="font-mono-keep truncate text-[11px] text-[#FFE11A]">
                    {localEntry.display}
                  </p>
                )}
              </div>
            </div>
            {onShowWinnerCard && (
              <button
                type="button"
                onClick={onShowWinnerCard}
                className="inferno-gold-btn flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-[13px] font-bold cursor-pointer"
              >
                <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.dock.viewWinnerCard}</span>
              </button>
            )}
          </div>
        ) : /* STATE 2: LOCKED-IN ORBIT TICKET */
        localEntry ? (
          <div className="inferno-glass-strong relative overflow-hidden rounded-2xl border-[#FFE11A]/45 p-3 sm:p-4 shimmer-sweep">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFE11A] to-transparent opacity-80"
            />

            <div className="relative flex items-center justify-between gap-2.5 sm:gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#4ADE80]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                    <span>{t.dock.lockedInOrbit}</span>
                  </span>
                  {localEntryNumber !== null && localEntryNumber > 0 && (
                    <span className="font-mono-keep rounded-md border border-[#FFE11A]/30 bg-[#FFE11A]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#FFE11A]">
                      {t.dock.entryNumber} #{String(localEntryNumber).padStart(3, '0')}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex items-center gap-1.5">
                  <Crown className="h-4 w-4 shrink-0 text-[#FFE11A]" aria-hidden="true" />
                  <p className="font-mono-keep truncate text-[16px] sm:text-[18px] font-bold text-white">
                    {localEntry.display}
                  </p>
                </div>

                {isCutoffLocked && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#FFB800]">
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t.dock.entriesLockedTitle}</span>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onLocateMyPlanet}
                className="inferno-gold-btn flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 sm:px-4 text-[12px] sm:text-[13px] font-bold cursor-pointer"
              >
                <Crosshair
                  className={`h-4 w-4 shrink-0 ${isFocusingLocal ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isFocusingLocal ? t.dock.locatingPlanet : t.dock.locatePlanet}
                </span>
              </button>
            </div>
          </div>
        ) : /* STATE 3: ENTRIES LOCKED AT T-15s */
        isCutoffLocked ? (
          <div className="inferno-glass-strong rounded-2xl border-[#FFB800]/45 p-3.5 sm:p-4 text-center">
            <div className="flex items-center justify-center gap-2 text-[#FFE11A]">
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="text-[13px] sm:text-[14px] font-bold">
                {t.dock.entriesLockedTitle}
              </p>
            </div>
            <p className="mt-1 text-[11px] sm:text-[12px] text-[#9CA3AF]">
              {t.dock.entriesLockedSubtitle}
            </p>
          </div>
        ) : (
          /* STATE 4: ACTIVE DIRECT-LINK ENTRY FORM */
          <form
            onSubmit={handleSubmit}
            noValidate
            className="inferno-glass-strong rounded-2xl p-3 sm:p-3.5"
          >
            {/* Primary Input + Submit Row */}
            <div className="flex items-stretch gap-2">
              <div
                className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl border bg-[#07080C]/90 px-3 transition-colors ${
                  submitError ||
                  usernameRejectedPremium ||
                  usernameAlreadyInPool ||
                  (hasInteracted && normalized && !normalized.ok)
                    ? 'border-[#F43F5E]/70'
                    : normalized?.ok
                      ? 'border-[#22C55E]/55'
                      : 'border-white/14 focus-within:border-[#FFE11A]/75'
                }`}
              >
                <AtSign className="h-4 w-4 shrink-0 text-[#FFE11A]/80" aria-hidden="true" />
                <input
                  type="text"
                  name="telegramUsername"
                  value={rawInput}
                  onChange={(e) => {
                    setRawInput(e.target.value);
                    setSubmitError(null);
                    if (!hasInteracted) setHasInteracted(true);
                  }}
                  placeholder={t.dock.inputPlaceholder}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="send"
                  aria-label={t.dock.inputPlaceholder}
                  className="min-h-[44px] w-full min-w-0 bg-transparent text-[16px] font-medium text-white placeholder-[#9CA3AF]/75 focus:outline-none select-text"
                />
              </div>

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  !normalized?.ok ||
                  usernameAlreadyInPool ||
                  usernameRejectedPremium ||
                  !confirmedNonPremium
                }
                className="inferno-gold-btn flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 sm:px-5 text-[13px] sm:text-[14px] font-bold cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                    <span className="hidden xs:inline">{t.dock.joiningButton}</span>
                  </>
                ) : (
                  <>
                    <span>{t.dock.joinButton}</span>
                    <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>

            {/* Optional Group Passcode Input (only when enabled in Firebase config) */}
            {config.passcodeEnabled && (
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#FFE11A]/28 bg-[#07080C]/90 px-3 focus-within:border-[#FFE11A]/75">
                <KeyRound className="h-4 w-4 shrink-0 text-[#FFB800]" aria-hidden="true" />
                <input
                  type="password"
                  name="groupPasscode"
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    setSubmitError(null);
                  }}
                  placeholder={t.dock.passcodePlaceholder}
                  autoComplete="off"
                  aria-label={t.dock.passcodeLabel}
                  className="min-h-[40px] w-full min-w-0 bg-transparent text-[16px] text-white placeholder-[#9CA3AF]/70 focus:outline-none select-text"
                />
              </div>
            )}

            {/* Compact Non-Premium Eligibility Confirmation Checkbox */}
            <label className="mt-2 flex min-h-[38px] items-start gap-2.5 rounded-lg px-0.5 py-0.5 text-[11px] sm:text-[11.5px] text-[#E5E7EB] cursor-pointer select-none">
              <span className="relative mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                <input
                  type="checkbox"
                  checked={confirmedNonPremium}
                  onChange={(e) => {
                    setConfirmedNonPremium(e.target.checked);
                    setSubmitError(null);
                  }}
                  className="peer sr-only"
                />
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                    confirmedNonPremium
                      ? 'border-[#FFE11A] bg-[#FFE11A] text-[#050507]'
                      : 'border-white/28 bg-[#0C0D12] text-transparent peer-focus-visible:ring-2 peer-focus-visible:ring-[#FFE11A]'
                  }`}
                >
                  <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                </span>
              </span>
              <span className="min-w-0 flex-1 leading-snug text-[#D1D5DB]">
                {t.dock.nonPremiumCheckbox}
              </span>
            </label>

            {/* Live Normalized Preview / Inline Error / Helper */}
            <div className="mt-1 min-h-[20px]">
              {submitError ? (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 text-[11.5px] font-medium text-[#FB7185]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{lang === 'my' ? submitError.my : submitError.en}</span>
                </p>
              ) : normalized && !normalized.ok ? (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 text-[11.5px] font-medium text-[#FB7185]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{lang === 'my' ? normalized.messageMy : normalized.messageEn}</span>
                </p>
              ) : normalized && normalized.ok && usernameRejectedPremium ? (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 text-[11.5px] font-medium text-[#FFB800]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="font-mono-keep font-bold text-[#FFE11A]">
                      {normalized.display}
                    </span>{' '}
                    {t.dock.premiumAlreadyRejectedInline}
                  </span>
                </p>
              ) : normalized && normalized.ok && usernameAlreadyInPool ? (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 text-[11.5px] font-medium text-[#FB7185]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'my'
                      ? `${normalized.display} သည် စာရင်းသွင်းပြီးသား ဖြစ်နေပါသည်။`
                      : `${normalized.display} is already in the draw.`}
                  </span>
                </p>
              ) : normalized && normalized.ok ? (
                <p className="flex items-center gap-1.5 text-[12px] font-medium text-[#4ADE80]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {t.dock.enteringAs}{' '}
                    <strong className="font-mono-keep font-bold text-[#FFE11A]">
                      {normalized.display}
                    </strong>
                  </span>
                </p>
              ) : (
                <p className="text-[11px] text-[#9CA3AF]">{t.dock.helperDefault}</p>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
