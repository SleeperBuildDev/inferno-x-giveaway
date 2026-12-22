import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Crown,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  UserX,
  X,
} from 'lucide-react';
import type {
  DrawResult,
  GiveawayConfig,
  GiveawayEntry,
  Language,
} from '../types/giveaway';
import { TRANSLATIONS } from '../i18n/translations';
import {
  DEFAULT_TARGET_DRAW_AT_MS,
  adminClearAllEntries,
  adminDeleteEntry,
  adminDisqualifyUsername,
  adminRejectPremiumEntry,
  adminUpdateConfig,
  exportEntriesToCsv,
  getSyncedNowMs,
  isAdminAuthenticated,
  signOutAdmin,
  verifyAdminPin,
} from '../lib/firebase';

export interface AdminDrawerProps {
  open: boolean;
  lang: Language;
  config: GiveawayConfig;
  entries: GiveawayEntry[];
  drawResult: DrawResult | null;
  isSimulationMode: boolean;
  simDisqualified: string[];
  onClose: () => void;
  onStartSimulation: (mode: 'live' | 'mock') => void;
  onResetSimulation: () => void;
  onSimDisqualifyWinner: (username: string) => void;
  onSimRestoreUsername: (username: string) => void;
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminDrawer({
  open,
  lang,
  config,
  entries,
  drawResult,
  isSimulationMode,
  simDisqualified,
  onClose,
  onStartSimulation,
  onResetSimulation,
  onSimDisqualifyWinner,
  onSimRestoreUsername,
}: AdminDrawerProps) {
  const t = TRANSLATIONS[lang];

  const [unlocked, setUnlocked] = useState<boolean>(() => isAdminAuthenticated());
  const [pinInput, setPinInput] = useState('');
  const [verifiedPin, setVerifiedPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const [pinChecking, setPinChecking] = useState(false);

  // Passcode state
  const [passcodeEnabled, setPasscodeEnabled] = useState(config.passcodeEnabled);
  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeStatus, setPasscodeStatus] = useState<string | null>(null);

  // Target override state
  const [customDatetime, setCustomDatetime] = useState(() =>
    toDatetimeLocalValue(config.targetDrawAtMs),
  );
  const [targetStatus, setTargetStatus] = useState<string | null>(null);

  // Eligibility / Disqualify feedback
  const [eligibilityStatus, setEligibilityStatus] = useState<string | null>(null);

  // Entries management state
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setPasscodeEnabled(config.passcodeEnabled);
    setCustomDatetime(toDatetimeLocalValue(config.targetDrawAtMs));
  }, [config.passcodeEnabled, config.targetDrawAtMs]);

  useEffect(() => {
    if (!open) return;
    setUnlocked(isAdminAuthenticated());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    if (!q) return entries;
    return entries.filter((e) => e.username.includes(q));
  }, [entries, searchQuery]);

  if (!open) return null;

  const activeDisqualified = isSimulationMode
    ? simDisqualified
    : (config.disqualifiedUsernames ?? []);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim() || pinChecking) return;
    setPinChecking(true);
    setPinError(false);
    const ok = await verifyAdminPin(pinInput);
    setPinChecking(false);
    if (ok) {
      setVerifiedPin(pinInput.trim());
      setPinInput('');
      setUnlocked(true);
    } else {
      setPinError(true);
    }
  };

  const handleLock = async () => {
    await signOutAdmin();
    setVerifiedPin('');
    setUnlocked(false);
  };

  const handleDisqualifyCurrentWinner = async () => {
    if (!drawResult) return;
    const targetUsername = drawResult.winner.username;
    if (isSimulationMode) {
      onSimDisqualifyWinner(targetUsername);
      setEligibilityStatus(t.admin.disqualifySuccess);
      window.setTimeout(() => setEligibilityStatus(null), 2600);
      return;
    }

    setBusyAction('disqualify');
    setActionError(null);
    const res = await adminDisqualifyUsername(verifiedPin, targetUsername);
    setBusyAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to disqualify winner.');
    } else {
      setEligibilityStatus(t.admin.disqualifySuccess);
      window.setTimeout(() => setEligibilityStatus(null), 2600);
    }
  };

  const handleRestoreDisqualified = async (username: string) => {
    if (isSimulationMode) {
      onSimRestoreUsername(username);
      return;
    }
    setBusyAction(`restore_${username}`);
    setActionError(null);
    const next = (config.disqualifiedUsernames ?? []).filter((u) => u !== username);
    const res = await adminUpdateConfig(verifiedPin, { disqualifiedUsernames: next });
    setBusyAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to restore handle.');
    }
  };

  const handleSavePasscode = async () => {
    setBusyAction('passcode');
    setActionError(null);
    const patch: Partial<GiveawayConfig> & { newPasscode?: string | null } = {
      passcodeEnabled,
    };
    if (newPasscode.trim()) {
      patch.newPasscode = newPasscode.trim();
    } else if (!passcodeEnabled) {
      patch.passcodeEnabled = false;
    }
    const res = await adminUpdateConfig(verifiedPin, patch);
    setBusyAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to update passcode.');
    } else {
      setNewPasscode('');
      setPasscodeStatus(t.admin.passcodeSaved);
      window.setTimeout(() => setPasscodeStatus(null), 2200);
    }
  };

  const handleApplyTargetMs = async (targetMs: number) => {
    setBusyAction('target');
    setActionError(null);
    const res = await adminUpdateConfig(verifiedPin, { targetDrawAtMs: targetMs });
    setBusyAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to update draw time.');
    } else {
      setCustomDatetime(toDatetimeLocalValue(targetMs));
      setTargetStatus(t.admin.targetSaved);
      window.setTimeout(() => setTargetStatus(null), 2200);
    }
  };

  const handleExportCsv = () => {
    const csv = exportEntriesToCsv(entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inferno-x-entries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteEntry = async (username: string) => {
    setBusyAction(`del_${username}`);
    setActionError(null);
    const res = await adminDeleteEntry(verifiedPin, username);
    setBusyAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to remove entry.');
    }
  };

  const handleRejectPremiumEntry = async (username: string) => {
    setBusyAction(`prem_${username}`);
    setActionError(null);
    const res = await adminRejectPremiumEntry(verifiedPin, username);
    setBusyAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to reject Premium entry.');
    }
  };

  const handleRestoreRejectedPremium = async (username: string) => {
    setBusyAction(`unrej_${username}`);
    setActionError(null);
    const next = (config.rejectedPremiumUsernames ?? []).filter((u) => u !== username);
    const res = await adminUpdateConfig(verifiedPin, { rejectedPremiumUsernames: next });
    setBusyAction(null);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to restore handle.');
    }
  };

  const handleClearAll = async () => {
    setBusyAction('clear_all');
    setActionError(null);
    const res = await adminClearAllEntries(verifiedPin);
    setBusyAction(null);
    setConfirmClearAll(false);
    if (!res.ok) {
      setActionError(res.error ?? 'Failed to clear entries.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-drawer-title"
      className="pointer-events-auto fixed inset-0 z-40 flex justify-end bg-[#050507]/78 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="inferno-glass-strong inferno-scroll flex h-[100dvh] w-full max-w-[440px] flex-col overflow-y-auto border-l border-[#FFE11A]/25">
        {/* Sticky Drawer Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0A0B10]/95 px-4 py-3.5 backdrop-blur-xl">
          <div className="min-w-0">
            <h2
              id="admin-drawer-title"
              className="font-display truncate text-[16px] font-bold text-white"
            >
              {t.admin.title}
            </h2>
            <p className="truncate text-[11px] text-[#9CA3AF]">{t.admin.subtitle}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {unlocked && (
              <button
                type="button"
                onClick={handleLock}
                className="flex min-h-[40px] items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 text-[11px] font-semibold text-[#9CA3AF] hover:text-white cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.admin.lockButton}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.admin.close}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#9CA3AF] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 p-4">
          {!unlocked ? (
            /* PIN GATE (NEVER displays the PIN!) */
            <form
              onSubmit={handleUnlock}
              className="mt-6 rounded-2xl border border-[#FFE11A]/25 bg-[#0F1119] p-5"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#FFE11A]/35 bg-[#FFE11A]/12 text-[#FFE11A]">
                <Lock className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-[17px] font-bold text-white">
                {t.admin.pinPromptTitle}
              </h3>
              <p className="mt-1 text-[12px] text-[#9CA3AF]">{t.admin.pinPromptDesc}</p>

              <input
                type="password"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(false);
                }}
                placeholder={t.admin.pinPlaceholder}
                autoFocus
                autoComplete="current-password"
                className="mt-4 min-h-[46px] w-full rounded-xl border border-white/15 bg-[#06070B] px-3.5 text-[16px] text-white placeholder-[#9CA3AF]/65 focus:border-[#FFE11A] focus:outline-none select-text"
              />

              {pinError && (
                <p role="alert" className="mt-2 text-[12px] font-medium text-[#FB7185]">
                  {t.admin.invalidPin}
                </p>
              )}

              <button
                type="submit"
                disabled={pinChecking || !pinInput.trim()}
                className="inferno-gold-btn mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-bold cursor-pointer"
              >
                <Unlock className="h-4 w-4" aria-hidden="true" />
                <span>{t.admin.unlockButton}</span>
              </button>
            </form>
          ) : (
            <>
              {/* Demo Mode Notice */}
              {config.isDemoMode && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FFB800]/35 bg-[#FFB800]/10 p-3 text-[11.5px] text-[#FFE11A]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.admin.demoModeWarning}</span>
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/12 p-3 text-[12px] font-medium text-[#FB7185]"
                >
                  {actionError}
                </div>
              )}

              {/* 1. FINAL 15s LOCAL SIMULATION PREVIEW */}
              <section className="rounded-2xl border border-[#FFE11A]/30 bg-[#10121B] p-4">
                <div className="flex items-center gap-2 text-[#FFE11A]">
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <h3 className="text-[12px] font-bold tracking-[0.12em] uppercase">
                    {t.admin.simHeading}
                  </h3>
                </div>
                <p className="mt-1 text-[12px] text-[#9CA3AF]">{t.admin.simDesc}</p>

                {isSimulationMode && (
                  <p className="mt-2 rounded-lg border border-[#FFE11A]/30 bg-[#FFE11A]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#FFE11A]">
                    {t.admin.simActiveNotice}
                  </p>
                )}

                <div className="mt-3 grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onStartSimulation('mock');
                      onClose();
                    }}
                    className="inferno-gold-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3.5 text-[13px] font-bold cursor-pointer"
                  >
                    <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.admin.simRunMock}</span>
                  </button>

                  <button
                    type="button"
                    disabled={entries.length === 0}
                    onClick={() => {
                      onStartSimulation('live');
                      onClose();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FFE11A]/35 bg-[#FFE11A]/10 px-3.5 text-[13px] font-semibold text-[#FFE11A] hover:bg-[#FFE11A]/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {t.admin.simRunLive} ({entries.length})
                    </span>
                  </button>

                  {isSimulationMode && (
                    <button
                      type="button"
                      onClick={onResetSimulation}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 text-[13px] font-semibold text-white hover:bg-white/10 cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.admin.simReset}</span>
                    </button>
                  )}
                </div>
              </section>

              {/* 2. WINNER & PREMIUM DISQUALIFICATION */}
              {(drawResult || activeDisqualified.length > 0) && (
                <section className="rounded-2xl border border-white/12 bg-[#10121B] p-4">
                  <div className="flex items-center gap-2 text-[#FFE11A]">
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <h3 className="text-[12px] font-bold tracking-[0.12em] uppercase">
                      {t.admin.eligibilityHeading}
                    </h3>
                  </div>

                  {/* Current Winner Quick Open & 1-Tap Disqualify (Has Premium) -> Next Fair Draw */}
                  {drawResult && (
                    <div className="mt-3 space-y-2 rounded-xl border border-[#FFE11A]/30 bg-[#08090E] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-keep truncate text-[14px] font-bold text-[#FFE11A]">
                          {drawResult.winner.display}
                        </span>
                        <a
                          href={drawResult.winner.telegramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[#FFE11A]/35 bg-[#FFE11A]/12 px-2.5 text-[11px] font-bold text-[#FFE11A] hover:bg-[#FFE11A]/20 cursor-pointer"
                        >
                          <span>{t.admin.openWinnerTg}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>

                      <button
                        type="button"
                        disabled={busyAction === 'disqualify'}
                        onClick={handleDisqualifyCurrentWinner}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#F43F5E]/55 bg-[#F43F5E]/15 px-3 text-[12px] font-bold text-[#FDA4AF] hover:bg-[#F43F5E]/25 cursor-pointer"
                      >
                        <UserX className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{t.admin.disqualifyWinnerBtn}</span>
                      </button>
                    </div>
                  )}

                  {/* Disqualified handles list */}
                  {activeDisqualified.length > 0 && (
                    <div className="mt-3">
                      <p className="text-[11px] font-semibold text-[#9CA3AF]">
                        {t.admin.disqualifiedListLabel} ({activeDisqualified.length})
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {activeDisqualified.map((u) => (
                          <span
                            key={u}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F43F5E]/35 bg-[#F43F5E]/10 px-2 py-1 text-[11px] text-[#FDA4AF]"
                          >
                            <span className="font-mono-keep">@{u}</span>
                            <button
                              type="button"
                              onClick={() => handleRestoreDisqualified(u)}
                              className="rounded px-1 text-[10px] font-bold text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              {t.admin.restoreHandle}
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {eligibilityStatus && (
                    <p className="mt-2 flex items-center gap-1 text-[11.5px] font-medium text-[#4ADE80]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{eligibilityStatus}</span>
                    </p>
                  )}
                </section>
              )}

              {/* 3. GROUP PASSCODE GATE */}
              <section className="rounded-2xl border border-white/12 bg-[#10121B] p-4">
                <div className="flex items-center gap-2 text-[#FFE11A]">
                  <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <h3 className="text-[12px] font-bold tracking-[0.12em] uppercase">
                    {t.admin.passcodeHeading}
                  </h3>
                </div>

                <label className="mt-3 flex min-h-[40px] items-center justify-between gap-3 cursor-pointer">
                  <span className="text-[12.5px] font-medium text-white">
                    {t.admin.passcodeEnableLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={passcodeEnabled}
                    onChange={(e) => setPasscodeEnabled(e.target.checked)}
                    className="h-5 w-5 accent-[#FFE11A] cursor-pointer"
                  />
                </label>

                <input
                  type="text"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder={t.admin.passcodeNewPlaceholder}
                  className="mt-2 min-h-[44px] w-full rounded-xl border border-white/14 bg-[#07080C] px-3 text-[15px] text-white placeholder-[#9CA3AF]/65 focus:border-[#FFE11A] focus:outline-none select-text"
                />

                <button
                  type="button"
                  disabled={busyAction === 'passcode'}
                  onClick={handleSavePasscode}
                  className="mt-2.5 flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#FFE11A]/35 bg-[#FFE11A]/12 px-3 text-[13px] font-bold text-[#FFE11A] hover:bg-[#FFE11A]/20 cursor-pointer"
                >
                  {t.admin.passcodeSave}
                </button>

                {passcodeStatus && (
                  <p className="mt-2 flex items-center gap-1 text-[11.5px] font-medium text-[#4ADE80]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{passcodeStatus}</span>
                  </p>
                )}
              </section>

              {/* 4. DRAW TARGET OVERRIDE */}
              <section className="rounded-2xl border border-white/12 bg-[#10121B] p-4">
                <div className="flex items-center gap-2 text-[#FFE11A]">
                  <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <h3 className="text-[12px] font-bold tracking-[0.12em] uppercase">
                    {t.admin.targetHeading}
                  </h3>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyAction === 'target'}
                    onClick={() => handleApplyTargetMs(DEFAULT_TARGET_DRAW_AT_MS)}
                    className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/14 bg-[#08090E] px-2.5 text-[12px] font-semibold text-white hover:border-[#FFE11A]/45 hover:text-[#FFE11A] cursor-pointer"
                  >
                    {t.admin.targetTonight}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'target'}
                    onClick={() => handleApplyTargetMs(getSyncedNowMs() + 120_000)}
                    className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/14 bg-[#08090E] px-2.5 text-[12px] font-semibold text-white hover:border-[#FFE11A]/45 hover:text-[#FFE11A] cursor-pointer"
                  >
                    {t.admin.targetPlus2m}
                  </button>
                </div>

                <div className="mt-2.5 flex gap-2">
                  <input
                    type="datetime-local"
                    value={customDatetime}
                    onChange={(e) => setCustomDatetime(e.target.value)}
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/14 bg-[#07080C] px-3 text-[13px] text-white focus:border-[#FFE11A] focus:outline-none select-text"
                  />
                  <button
                    type="button"
                    disabled={busyAction === 'target' || !customDatetime}
                    onClick={() => {
                      const parsed = Date.parse(customDatetime);
                      if (!Number.isNaN(parsed)) {
                        handleApplyTargetMs(parsed);
                      }
                    }}
                    className="flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[#FFE11A]/35 bg-[#FFE11A]/12 px-3 text-[12px] font-bold text-[#FFE11A] hover:bg-[#FFE11A]/20 cursor-pointer"
                  >
                    {t.admin.targetCustomSave}
                  </button>
                </div>

                {targetStatus && (
                  <p className="mt-2 flex items-center gap-1 text-[11.5px] font-medium text-[#4ADE80]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{targetStatus}</span>
                  </p>
                )}
              </section>

              {/* 5. ENTRIES MANAGER */}
              <section className="rounded-2xl border border-white/12 bg-[#10121B] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[12px] font-bold tracking-[0.12em] uppercase text-[#FFE11A]">
                    {t.admin.entriesHeading} ({entries.length})
                  </h3>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={entries.length === 0}
                      onClick={handleExportCsv}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg border border-white/14 bg-white/5 px-2.5 text-[11px] font-semibold text-white hover:border-[#FFE11A]/40 hover:text-[#FFE11A] disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.admin.exportCsv}</span>
                    </button>

                    {!confirmClearAll ? (
                      <button
                        type="button"
                        disabled={entries.length === 0}
                        onClick={() => setConfirmClearAll(true)}
                        className="flex min-h-[36px] items-center gap-1 rounded-lg border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-2.5 text-[11px] font-semibold text-[#FDA4AF] hover:bg-[#F43F5E]/20 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.admin.clearAll}</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyAction === 'clear_all'}
                          onClick={handleClearAll}
                          className="min-h-[36px] rounded-lg bg-[#F43F5E] px-2.5 text-[11px] font-bold text-white cursor-pointer"
                        >
                          {t.admin.clearConfirm}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="min-h-[36px] rounded-lg border border-white/15 px-2 text-[11px] text-[#9CA3AF] cursor-pointer"
                        >
                          {t.admin.clearCancel}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Search Input */}
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/12 bg-[#07080C] px-3 focus-within:border-[#FFE11A]/60">
                  <Search className="h-4 w-4 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.admin.searchPlaceholder}
                    className="min-h-[42px] w-full min-w-0 bg-transparent text-[14px] text-white placeholder-[#9CA3AF]/65 focus:outline-none select-text"
                  />
                </div>

                {/* Entries List */}
                <div className="inferno-scroll mt-3 max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                  {filteredEntries.length === 0 ? (
                    <p className="py-6 text-center text-[12px] text-[#9CA3AF]">
                      {t.admin.noMatches}
                    </p>
                  ) : (
                    filteredEntries.map((entry, idx) => (
                      <div
                        key={entry.username}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#08090E] px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-keep text-[10px] text-[#9CA3AF]">
                              #{idx + 1}
                            </span>
                            <a
                              href={entry.telegramUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono-keep truncate text-[13px] font-semibold text-white hover:text-[#FFE11A]"
                            >
                              {entry.display}
                            </a>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyAction === `prem_${entry.username}`}
                            onClick={() => handleRejectPremiumEntry(entry.username)}
                            title={t.admin.rejectPremiumBtn}
                            aria-label={`${t.admin.rejectPremiumBtn} ${entry.display}`}
                            className="flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[#FFB800]/40 bg-[#FFB800]/12 px-2 text-[10.5px] font-bold text-[#FFE11A] hover:bg-[#FFB800]/22 cursor-pointer"
                          >
                            <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{t.admin.rejectPremiumShort}</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyAction === `del_${entry.username}`}
                            onClick={() => handleDeleteEntry(entry.username)}
                            title={t.admin.deleteEntry}
                            aria-label={`${t.admin.deleteEntry} ${entry.display}`}
                            className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-white/10 text-[#9CA3AF] hover:border-[#F43F5E]/50 hover:bg-[#F43F5E]/15 hover:text-[#FDA4AF] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Rejected Premium Handles (blocked from re-submission) */}
                {(config.rejectedPremiumUsernames?.length ?? 0) > 0 && (
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <p className="text-[11px] font-semibold text-[#FFB800]">
                      {t.admin.rejectedPremiumListLabel} (
                      {config.rejectedPremiumUsernames?.length ?? 0})
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(config.rejectedPremiumUsernames ?? []).map((u) => (
                        <span
                          key={u}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFB800]/35 bg-[#FFB800]/10 px-2 py-1 text-[11px] text-[#FEF3C7]"
                        >
                          <span className="font-mono-keep">@{u}</span>
                          <button
                            type="button"
                            disabled={busyAction === `unrej_${u}`}
                            onClick={() => handleRestoreRejectedPremium(u)}
                            className="rounded px-1 text-[10px] font-bold text-[#FFE11A] hover:bg-white/10 cursor-pointer"
                          >
                            {t.admin.restoreHandle}
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
