import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Fingerprint,
  Hash,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { DrawResult, Language } from '../types/giveaway';
import { TRANSLATIONS } from '../i18n/translations';

export interface FairnessModalProps {
  open: boolean;
  lang: Language;
  drawResult: DrawResult | null;
  onClose: () => void;
}

export function FairnessModal({
  open,
  lang,
  drawResult,
  onClose,
}: FairnessModalProps) {
  const t = TRANSLATIONS[lang];
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyHash = async () => {
    if (!drawResult) return;
    try {
      await navigator.clipboard.writeText(drawResult.drawHash);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const rules = [
    {
      icon: UserCheck,
      title: t.fairness.ruleUniqueTitle,
      desc: t.fairness.ruleUniqueDesc,
    },
    {
      icon: Fingerprint,
      title: t.fairness.ruleDeviceTitle,
      desc: t.fairness.ruleDeviceDesc,
    },
    {
      icon: Crown,
      title: t.fairness.ruleNonPremiumTitle,
      desc: t.fairness.ruleNonPremiumDesc,
    },
    {
      icon: Clock,
      title: t.fairness.ruleClockTitle,
      desc: t.fairness.ruleClockDesc,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fairness-modal-title"
      className="pointer-events-auto fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#050507]/80 p-0 sm:p-5 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="inferno-glass-strong inferno-scroll relative max-h-[88dvh] w-full max-w-[540px] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#FFE11A]/35 bg-[#FFE11A]/12 text-[#FFE11A]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="fairness-modal-title"
                className="font-display text-[17px] sm:text-[19px] font-bold text-white"
              >
                {t.fairness.title}
              </h2>
              <p className="text-[12px] text-[#9CA3AF]">{t.fairness.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.fairness.close}
            className="flex min-h-[44px] min-w-[44px] -mt-1 -mr-1 items-center justify-center rounded-xl text-[#9CA3AF] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Fair-Play Rules */}
        <div className="mt-5">
          <h3 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#FFE11A]">
            {t.fairness.antiCheatHeading}
          </h3>
          <div className="mt-2.5 space-y-2">
            {rules.map((rule) => {
              const Icon = rule.icon;
              return (
                <div
                  key={rule.title}
                  className="flex items-start gap-3 rounded-2xl border border-white/10 bg-[#11131B]/85 p-3"
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FFE11A]/25 bg-[#FFE11A]/10 text-[#FFE11A]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-white">{rule.title}</p>
                    <p className="mt-0.5 text-[12px] text-[#9CA3AF]">{rule.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Formula Block */}
        <div className="mt-5">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] uppercase text-[#FFE11A]">
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.fairness.formulaHeading}</span>
          </h3>
          <p className="mt-1.5 text-[12px] text-[#D1D5DB]">{t.fairness.formulaDesc}</p>
          <pre className="font-mono-keep mt-2.5 overflow-x-auto rounded-xl border border-[#FFE11A]/20 bg-[#050507] p-3 text-[11px] leading-relaxed text-[#FFE11A]">
            {`payload = "INFERNO_X_DRAW_V1|" + drawISO + "|" + sortedEntries
hash    = SHA256(payload)
index   = BigInt("0x" + hash.slice(0, 16)) % BigInt(N)
winner  = sortedEntries[index]`}
          </pre>
        </div>

        {/* Live Verification Record */}
        <div className="mt-5 rounded-2xl border border-[#FFE11A]/30 bg-[#0E1017] p-4">
          <h3 className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#FFE11A]">
            {t.fairness.liveProofHeading}
          </h3>

          {drawResult ? (
            <div className="mt-2.5 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-white/10 bg-[#07080C] px-2.5 py-2">
                  <p className="text-[10px] text-[#9CA3AF]">{t.fairness.totalCounted}</p>
                  <p className="font-mono-keep text-[14px] font-bold text-white">
                    {drawResult.totalEntries}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#07080C] px-2.5 py-2">
                  <p className="text-[10px] text-[#9CA3AF]">{t.fairness.winnerIndex}</p>
                  <p className="font-mono-keep text-[14px] font-bold text-[#FFE11A]">
                    #{drawResult.winnerIndex}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#07080C] px-2.5 py-2">
                  <p className="text-[10px] text-[#9CA3AF]">
                    {t.fairness.disqualifiedCount}
                  </p>
                  <p className="font-mono-keep text-[14px] font-bold text-white">
                    {drawResult.excludedUsernames?.length ?? 0}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#050507] p-3">
                <p className="font-mono-keep break-all text-[11px] text-[#FFE11A]">
                  {drawResult.drawHash}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopyHash}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FFE11A]/35 bg-[#FFE11A]/12 px-4 text-[13px] font-bold text-[#FFE11A] hover:bg-[#FFE11A]/20 cursor-pointer"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-[#4ADE80]" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{copied ? t.fairness.copied : t.fairness.copyHash}</span>
              </button>
            </div>
          ) : (
            <p className="mt-2 text-[12px] text-[#9CA3AF]">{t.fairness.pendingDraw}</p>
          )}
        </div>
      </div>
    </div>
  );
}
