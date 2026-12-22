import type { NormalizeUsernameResult, UsernameErrorCode } from '../types/giveaway';

export const TELEGRAM_USERNAME_REGEX = /^[a-z][a-z0-9_]{4,31}$/;

const TELEGRAM_HOSTS = new Set([
  't.me',
  'www.t.me',
  'telegram.me',
  'www.telegram.me',
  'telegram.dog',
  'www.telegram.dog',
]);

const RESERVED_PATH_PREFIXES = new Set([
  'joinchat',
  'addstickers',
  'addemoji',
  'addlist',
  'addtheme',
  'bg',
  'c',
  'iv',
  'login',
  'proxy',
  's',
  'setlanguage',
  'share',
  'socks',
  'boost',
  'giftcode',
  'invoice',
]);

const ERROR_MESSAGES: Record<UsernameErrorCode, { en: string; my: string }> = {
  EMPTY_INPUT: {
    en: 'Please enter your Telegram @username or t.me link.',
    my: 'ကျေးဇူးပြု၍ သင့် Telegram @username သို့မဟုတ် t.me လင့်ခ်ကို ထည့်ပါ။',
  },
  PHONE_LINK_NOT_ALLOWED: {
    en: 'Phone number links (t.me/+...) are not allowed. Please enter your public @username instead.',
    my: 'ဖုန်းနံပါတ်လင့်ခ် (t.me/+...) ဖြင့် ပါဝင်၍မရပါ။ သင့် Telegram @username ကို ထည့်သွင်းပါ။',
  },
  INVALID_URL: {
    en: 'Please enter a valid Telegram username or personal t.me/username link.',
    my: 'မှန်ကန်သော Telegram @username သို့မဟုတ် ကိုယ်ပိုင် t.me/username လင့်ခ်ကိုသာ ထည့်ပါ။',
  },
  TOO_SHORT: {
    en: 'Telegram usernames must be at least 5 characters long.',
    my: 'Telegram username သည် အနည်းဆုံး စာလုံး ၅ လုံး ရှိရပါမည်။',
  },
  TOO_LONG: {
    en: 'Telegram usernames cannot exceed 32 characters.',
    my: 'Telegram username သည် စာလုံး ၃၂ လုံးထက် မပိုရပါ။',
  },
  INVALID_START: {
    en: 'Telegram usernames must start with a letter (a–z).',
    my: 'Telegram username သည် အင်္ဂလိပ်အက္ခရာ (a–z) ဖြင့် စတင်ရပါမည်။',
  },
  INVALID_CHARS: {
    en: 'Only letters (a–z), numbers (0–9), and underscores (_) are allowed.',
    my: 'အင်္ဂလိပ်အက္ခရာ (a–z)၊ ဂဏန်း (0–9) နှင့် အောက်မျဉ်း (_) တို့သာ ပါဝင်နိုင်ပါသည်။',
  },
  CONSECUTIVE_UNDERSCORES: {
    en: 'Telegram usernames cannot contain consecutive underscores (__).',
    my: 'Telegram username တွင် အောက်မျဉ်းနှစ်ခုဆက် (__) မပါဝင်ရပါ။',
  },
  TRAILING_UNDERSCORE: {
    en: 'Telegram usernames cannot end with an underscore (_).',
    my: 'Telegram username သည် အောက်မျဉ်း (_) ဖြင့် အဆုံးမသတ်ရပါ။',
  },
};

function makeError(code: UsernameErrorCode): NormalizeUsernameResult {
  const msg = ERROR_MESSAGES[code];
  return {
    ok: false,
    code,
    messageEn: msg.en,
    messageMy: msg.my,
  };
}

export function isValidCanonicalUsername(username: string): boolean {
  if (!TELEGRAM_USERNAME_REGEX.test(username)) return false;
  if (username.includes('__')) return false;
  if (username.endsWith('_')) return false;
  return true;
}

/**
 * Normalizes any Telegram handle or link (@user, user, USER, https://t.me/user/,
 * http://telegram.me/user?start=1, telegram.dog/user) into a canonical lowercase username.
 * Rejects phone links (t.me/+...) and invalid Telegram handles with typed EN/MY errors.
 */
export function normalizeTelegramInput(raw: string): NormalizeUsernameResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return makeError('EMPTY_INPUT');
  }

  // Reject raw phone numbers starting with '+' immediately
  if (trimmed.startsWith('+')) {
    return makeError('PHONE_LINK_NOT_ALLOWED');
  }

  let candidate = trimmed;

  // Detect URLs with protocol or bare Telegram domain prefixes
  const looksLikeProtocolUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const looksLikeTelegramDomain = /^(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)(?:\/|$|\?|#)/i.test(
    trimmed,
  );

  if (looksLikeProtocolUrl || looksLikeTelegramDomain) {
    let parsed: URL;
    try {
      const urlString = looksLikeProtocolUrl ? trimmed : `https://${trimmed}`;
      parsed = new URL(urlString);
    } catch {
      return makeError('INVALID_URL');
    }

    const host = parsed.hostname.toLowerCase();
    if (!TELEGRAM_HOSTS.has(host)) {
      return makeError('INVALID_URL');
    }

    // Strip leading/trailing slashes from pathname
    const rawPath = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!rawPath) {
      return makeError('INVALID_URL');
    }

    // Reject phone links like t.me/+959123456789 (or URL-encoded %2B)
    let decodedPath = rawPath;
    try {
      decodedPath = decodeURIComponent(rawPath);
    } catch {
      return makeError('INVALID_URL');
    }

    if (decodedPath.startsWith('+')) {
      return makeError('PHONE_LINK_NOT_ALLOWED');
    }

    // Reject multi-segment paths (e.g. t.me/joinchat/xxx, t.me/c/123/45, t.me/s/channel)
    if (decodedPath.includes('/')) {
      return makeError('INVALID_URL');
    }

    if (RESERVED_PATH_PREFIXES.has(decodedPath.toLowerCase())) {
      return makeError('INVALID_URL');
    }

    candidate = decodedPath;
  } else if (trimmed.includes('/') || trimmed.includes('?') || trimmed.includes('#')) {
    return makeError('INVALID_URL');
  }

  // Strip a single leading '@' if present (reject multiple leading '@@' via INVALID_CHARS)
  if (candidate.startsWith('@')) {
    candidate = candidate.slice(1);
  }

  const normalized = candidate.trim().toLowerCase();

  if (!normalized) {
    return makeError('EMPTY_INPUT');
  }

  if (normalized.startsWith('+')) {
    return makeError('PHONE_LINK_NOT_ALLOWED');
  }

  if (/[^a-z0-9_]/.test(normalized)) {
    return makeError('INVALID_CHARS');
  }

  if (!/^[a-z]/.test(normalized)) {
    return makeError('INVALID_START');
  }

  if (normalized.length < 5) {
    return makeError('TOO_SHORT');
  }

  if (normalized.length > 32) {
    return makeError('TOO_LONG');
  }

  if (normalized.includes('__')) {
    return makeError('CONSECUTIVE_UNDERSCORES');
  }

  if (normalized.endsWith('_')) {
    return makeError('TRAILING_UNDERSCORE');
  }

  if (!isValidCanonicalUsername(normalized)) {
    return makeError('INVALID_CHARS');
  }

  return {
    ok: true,
    username: normalized,
    display: `@${normalized}`,
    telegramUrl: `https://t.me/${normalized}`,
  };
}
