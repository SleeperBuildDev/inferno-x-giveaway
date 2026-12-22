export interface TelegramWebAppUser {
  id: number | null;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  isPremium: boolean;
  isMiniApp: boolean;
}

interface RawTelegramWebAppUser {
  id?: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  is_premium?: boolean;
}

interface RawTelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: RawTelegramWebAppUser;
  };
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: RawTelegramWebApp;
    };
  }
}

let initializedMiniApp = false;

/**
 * Safely reads Telegram Mini App context (window.Telegram?.WebApp?.initDataUnsafe?.user)
 * and calls ready() + expand() once when genuinely running inside Telegram Mini App.
 * Zero external requests / zero server cost.
 */
export function getTelegramWebAppUser(): TelegramWebAppUser {
  if (typeof window === 'undefined') {
    return {
      id: null,
      username: null,
      firstName: null,
      lastName: null,
      isPremium: false,
      isMiniApp: false,
    };
  }

  const tg = window.Telegram?.WebApp;
  const rawUser = tg?.initDataUnsafe?.user;
  const hasInitData = typeof tg?.initData === 'string' && tg.initData.trim().length > 0;
  const isMiniApp = Boolean(tg && (hasInitData || rawUser));

  if (isMiniApp && !initializedMiniApp) {
    initializedMiniApp = true;
    try {
      tg?.ready?.();
      tg?.expand?.();
      tg?.setHeaderColor?.('#050507');
      tg?.setBackgroundColor?.('#050507');
    } catch {
      // Ignore WebView method restrictions
    }
  }

  return {
    id: typeof rawUser?.id === 'number' ? rawUser.id : null,
    username:
      typeof rawUser?.username === 'string' && rawUser.username.trim().length > 0
        ? rawUser.username.trim().toLowerCase()
        : null,
    firstName: typeof rawUser?.first_name === 'string' ? rawUser.first_name : null,
    lastName: typeof rawUser?.last_name === 'string' ? rawUser.last_name : null,
    isPremium: rawUser?.is_premium === true,
    isMiniApp,
  };
}
