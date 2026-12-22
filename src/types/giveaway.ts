export type Language = 'en' | 'my';

export type CountdownStage =
  | 'calm'
  | 'ignition'
  | 'hyperdrive'
  | 'final10'
  | 'roulette'
  | 'crowned';

export interface GiveawayEntry {
  username: string;
  display: string;
  telegramUrl: string;
  createdAtMs: number;
  deviceHash: string;
  orbitSeed: number;
  isLocalUser?: boolean;
}

export interface GiveawayConfig {
  targetDrawAtMs: number;
  cutoffSeconds: number;
  passcodeEnabled: boolean;
  passcodeHash: string | null;
  prizeTitleEn: string;
  prizeTitleMy: string;
  groupName: string;
  isDemoMode: boolean;
  disqualifiedUsernames?: string[];
  rejectedPremiumUsernames?: string[];
  requireMiniApp?: boolean;
}

export type BattlePhase = 'align' | 'duel' | 'clash' | 'done';

export type BattleSide = 'left' | 'right';

export interface BattleRound {
  roundIndex: number;
  totalRounds: number;
  champion: GiveawayEntry;
  challenger: GiveawayEntry;
  leftFighter: GiveawayEntry;
  rightFighter: GiveawayEntry;
  survivor: GiveawayEntry;
  eliminated: GiveawayEntry;
  survivingSide: BattleSide;
  incomingSide: BattleSide;
  survivorStreak: number;
  remainingAfter: number;
  isFinal: boolean;
}

export interface DrawResult {
  winner: GiveawayEntry;
  totalEntries: number;
  drawHash: string;
  winnerIndex: number;
  drawnAtMs: number;
  canonicalPayloadPreview: string;
  excludedUsernames?: string[];
  battleLineup: GiveawayEntry[];
  battleRounds: BattleRound[];
}

export interface SolarSystemCanvasProps {
  entries: GiveawayEntry[];
  stage: CountdownStage;
  secondsRemaining: number;
  localUsername: string | null;
  focusUsername: string | null;
  onFocusHandled?: () => void;
  newestUsername: string | null;
  winnerUsername: string | null;
  rouletteActive: boolean;
  onSelectEntry?: (entry: GiveawayEntry) => void;
  reducedMotion?: boolean;
  battleLineup?: GiveawayEntry[];
  battleRounds?: BattleRound[];
  onBattleRoundChange?: (round: BattleRound | null, phase: BattlePhase) => void;
  onBattleImpact?: (isFinal: boolean) => void;
  onBattleComplete?: () => void;
}

export type UsernameErrorCode =
  | 'EMPTY_INPUT'
  | 'PHONE_LINK_NOT_ALLOWED'
  | 'INVALID_URL'
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'INVALID_START'
  | 'INVALID_CHARS'
  | 'CONSECUTIVE_UNDERSCORES'
  | 'TRAILING_UNDERSCORE';

export type NormalizeUsernameResult =
  | {
      ok: true;
      username: string;
      display: string;
      telegramUrl: string;
    }
  | {
      ok: false;
      code: UsernameErrorCode;
      messageEn: string;
      messageMy: string;
    };

export type SubmitErrorCode =
  | UsernameErrorCode
  | 'ENTRIES_LOCKED'
  | 'DRAW_FINISHED'
  | 'USERNAME_TAKEN'
  | 'DEVICE_ALREADY_ENTERED'
  | 'INVALID_PASSCODE'
  | 'PASSCODE_REQUIRED'
  | 'PREMIUM_NOT_ELIGIBLE'
  | 'PREMIUM_ALREADY_REJECTED'
  | 'MINI_APP_REQUIRED'
  | 'NETWORK_ERROR';

export type SubmitEntryResult =
  | {
      ok: true;
      entry: GiveawayEntry;
      alreadyEntered?: boolean;
    }
  | {
      ok: false;
      code: SubmitErrorCode;
      messageEn: string;
      messageMy: string;
      existingEntry?: GiveawayEntry | null;
    };
