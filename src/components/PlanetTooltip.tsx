import { Crown, ExternalLink, Sparkles, X } from 'lucide-react';
import type { GiveawayEntry, Language } from '../types/giveaway';
import { TRANSLATIONS } from '../i18n/translations';

export interface PlanetTooltipProps {
  lang: Language;
  entry: GiveawayEntry | null;
  entryNumber: number;
  isLocalUser: boolean;
  onClose: () => void;
}

function formatMmtJoinTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Yangon',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return '--:--';
  }
}

export function PlanetTooltip({
  lang,
  entry,
  entryNumber,
  isLocalUser,
  onClose,
}: PlanetTooltipProps) {
  if (!entry) return null;

  const t = TRANSLATIONS[lang];

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto mx-auto mb-2 w-full max-w-[360px] rounded-2xl border border-[#FFE11A]/35 bg-[#0C0D12]/90 p-3 shadow-[0_14px_40px_rgba(0,0,0,0.72)] backdrop-blur-xl transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-[#FFE11A]/30 bg-[#FFE11A]/12 px-2 py-0.5 font-mono-keep text-[10px] font-bold text-[#FFE11A]">
              {t.tooltip.entryBadge} #{String(entryNumber).padStart(3, '0')}
            </span>
            {isLocalUser && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#FFB800]/50 bg-[#FFB800]/18 px-2 py-0.5 text-[10px] font-bold text-[#FFE11A]">
                <Crown className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t.tooltip.yourPlanet}</span>
              </span>
            )}
          </div>

          <div className="mt-1.5 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 shrink-0 text-[#FFE11A]" aria-hidden="true" />
            <p className="font-mono-keep truncate text-[15px] font-bold text-white">
              {entry.display}
            </p>
          </div>

          <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
            {t.tooltip.joinedAt}:{' '}
            <span className="font-mono-keep text-[#D1D5DB]">
              {formatMmtJoinTime(entry.createdAtMs)} MMT
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t.tooltip.close}
          className="flex min-h-[44px] min-w-[44px] -mt-1.5 -mr-1.5 items-center justify-center rounded-xl text-[#9CA3AF] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <a
        href={entry.telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FFE11A]/30 bg-[#FFE11A]/10 px-3 text-[13px] font-semibold text-[#FFE11A] transition-colors hover:bg-[#FFE11A]/20 cursor-pointer"
      >
        <span>{t.tooltip.openTelegram}</span>
        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </a>
    </div>
  );
}
