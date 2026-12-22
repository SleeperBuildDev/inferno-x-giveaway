import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type {
  GiveawayConfig,
  GiveawayEntry,
  SubmitEntryResult,
  SubmitErrorCode,
} from '../types/giveaway';
import { computeSha256Hex, deterministicOrbitSeed, sortEntriesCanonically } from './fairness';
import {
  clearLocalEntry,
  getDeviceIdentity,
  getSavedLocalEntry,
  saveLocalEntry,
} from './fingerprint';
import { getTelegramWebAppUser } from './telegramWebApp';
import { normalizeTelegramInput } from './username';

// Dec 23 2026 00:00:00 MMT (UTC+06:30) === 2026-12-22T17:30:00.000Z
export const DEFAULT_TARGET_DRAW_AT_MS = Date.parse('2026-12-23T00:00:00+06:30');
export const DEFAULT_CUTOFF_SECONDS = 15;

// SHA-256 of default organizer PIN ("inferno2026") — avoids plaintext PIN in production bundle
const DEFAULT_ADMIN_PIN_SHA256 =
  '8057b1245bb60a9e7f829ea2146b9aeb3644200397902ce982893d354e246679';

const ADMIN_EMAIL =
  (import.meta.env.VITE_ADMIN_EMAIL as string | undefined)?.trim() ||
  'admin@inferno-x.giveaway';

const COL_ENTRIES = 'inferno_x_entries';
const COL_DEVICES = 'inferno_x_devices';
const COL_CONFIG = 'inferno_x_config';
const DOC_CONFIG = 'giveaway';

const DEMO_ENTRIES_LS_KEY = 'inferno_x_demo_entries_v1';
const DEMO_CONFIG_LS_KEY = 'inferno_x_demo_config_v1';
const DEMO_CHANNEL_NAME = 'inferno_x_demo_sync_v1';

// --- Firebase Initialization ---
const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() || '',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || '',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() || '',
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() || '',
  messagingSenderId:
    (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() || '',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() || '',
};

const customDatabaseId =
  (import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim() || '';

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export const DEFAULT_CONFIG: GiveawayConfig = {
  targetDrawAtMs: DEFAULT_TARGET_DRAW_AT_MS,
  cutoffSeconds: DEFAULT_CUTOFF_SECONDS,
  passcodeEnabled: false,
  passcodeHash: null,
  prizeTitleEn: '12 Months Telegram Premium',
  prizeTitleMy: 'Telegram Premium ၁၂ လစာ',
  groupName: 'INFERNO X',
  isDemoMode: !isFirebaseConfigured(),
  disqualifiedUsernames: [],
  rejectedPremiumUsernames: [],
  requireMiniApp: false,
};

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

function ensureFirebase(): { app: FirebaseApp; db: Firestore; auth: Auth } | null {
  if (!isFirebaseConfigured()) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    try {
      dbInstance = customDatabaseId
        ? initializeFirestore(
            appInstance,
            { experimentalAutoDetectLongPolling: true },
            customDatabaseId,
          )
        : initializeFirestore(appInstance, { experimentalAutoDetectLongPolling: true });
    } catch {
      // Fallback if Firestore was already initialized (e.g. Vite HMR)
      dbInstance = customDatabaseId
        ? getFirestore(appInstance, customDatabaseId)
        : getFirestore(appInstance);
    }
    authInstance = getAuth(appInstance);
  }
  return { app: appInstance, db: dbInstance!, auth: authInstance! };
}

// --- Server Time Synchronization ---
let cachedServerTimeOffsetMs = 0;

export function getCachedServerTimeOffsetMs(): number {
  return cachedServerTimeOffsetMs;
}

export function getSyncedNowMs(): number {
  return Date.now() + cachedServerTimeOffsetMs;
}

async function fetchJsonTimeMs(url: string, extractor: (data: Record<string, unknown>) => number | null): Promise<number | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const t0 = Date.now();
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    const t1 = Date.now();
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    const serverMs = extractor(data);
    if (serverMs === null || Number.isNaN(serverMs)) return null;
    const halfRtt = Math.round((t1 - t0) / 2);
    return serverMs + halfRtt - t1;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchOriginHeaderOffsetMs(): Promise<number | null> {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const t0 = Date.now();
    const res = await fetch(`${window.location.origin}${import.meta.env.BASE_URL}`, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    const t1 = Date.now();
    const dateHeader = res.headers.get('date');
    if (!dateHeader) return null;
    const serverMs = Date.parse(dateHeader);
    if (Number.isNaN(serverMs)) return null;
    const halfRtt = Math.round((t1 - t0) / 2);
    return serverMs + halfRtt - t1;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Syncs authoritative UTC time offset (serverMs - Date.now()) across multiple redundant
 * sources (timeapi.io, worldtimeapi.org, and edge HTTP Date header) so the countdown
 * never trusts a manipulated local device clock.
 */
export async function syncServerTimeOffsetMs(): Promise<number> {
  const attempts: Array<Promise<number | null>> = [
    fetchJsonTimeMs('https://timeapi.io/api/time/current/zone?timeZone=UTC', (d) => {
      if (typeof d.dateTime === 'string') {
        const iso = d.dateTime.endsWith('Z') ? d.dateTime : `${d.dateTime}Z`;
        return Date.parse(iso);
      }
      return null;
    }),
    fetchJsonTimeMs('https://worldtimeapi.org/api/timezone/Etc/UTC', (d) => {
      if (typeof d.unixtime === 'number') return d.unixtime * 1000;
      if (typeof d.utc_datetime === 'string') return Date.parse(d.utc_datetime);
      return null;
    }),
    fetchOriginHeaderOffsetMs(),
  ];

  const results = await Promise.all(attempts);
  const validOffsets = results.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (validOffsets.length > 0) {
    // Use median if multiple responded, otherwise first valid response
    validOffsets.sort((a, b) => a - b);
    const mid = Math.floor(validOffsets.length / 2);
    cachedServerTimeOffsetMs = validOffsets[mid];
  }
  return cachedServerTimeOffsetMs;
}

// --- Demo Mode In-Browser Store (Graceful Fallback when Firebase is unconfigured) ---
const demoEntryListeners = new Set<(entries: GiveawayEntry[]) => void>();
const demoConfigListeners = new Set<(config: GiveawayConfig) => void>();
let demoChannel: BroadcastChannel | null = null;
let demoAdminUnlocked = false;
let latestConfigCache: GiveawayConfig = {
  ...DEFAULT_CONFIG,
  isDemoMode: !isFirebaseConfigured(),
};

function getDemoChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!demoChannel) {
    try {
      demoChannel = new BroadcastChannel(DEMO_CHANNEL_NAME);
      demoChannel.onmessage = (event) => {
        if (event.data === 'entries') notifyDemoEntries();
        if (event.data === 'config') notifyDemoConfig();
      };
    } catch {
      return null;
    }
  }
  return demoChannel;
}

function readDemoEntries(): GiveawayEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEMO_ENTRIES_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortEntriesCanonically(parsed as GiveawayEntry[]);
  } catch {
    return [];
  }
}

function writeDemoEntries(entries: GiveawayEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_ENTRIES_LS_KEY, JSON.stringify(sortEntriesCanonically(entries)));
  } catch {
    // Ignore storage errors
  }
  notifyDemoEntries();
  getDemoChannel()?.postMessage('entries');
}

function readDemoConfig(): GiveawayConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_CONFIG, isDemoMode: true };
  try {
    const raw = window.localStorage.getItem(DEMO_CONFIG_LS_KEY);
    if (!raw) return { ...DEFAULT_CONFIG, isDemoMode: true };
    const parsed = JSON.parse(raw) as Partial<GiveawayConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      disqualifiedUsernames: Array.isArray(parsed.disqualifiedUsernames)
        ? parsed.disqualifiedUsernames
        : [],
      rejectedPremiumUsernames: Array.isArray(parsed.rejectedPremiumUsernames)
        ? parsed.rejectedPremiumUsernames
        : [],
      requireMiniApp: Boolean(parsed.requireMiniApp),
      isDemoMode: true,
    };
  } catch {
    return { ...DEFAULT_CONFIG, isDemoMode: true };
  }
}

function writeDemoConfig(config: GiveawayConfig): void {
  latestConfigCache = { ...config, isDemoMode: true };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEMO_CONFIG_LS_KEY, JSON.stringify(latestConfigCache));
    } catch {
      // Ignore storage errors
    }
  }
  notifyDemoConfig();
  getDemoChannel()?.postMessage('config');
}

function notifyDemoEntries(): void {
  const entries = readDemoEntries();
  for (const cb of demoEntryListeners) {
    cb(entries);
  }
}

function notifyDemoConfig(): void {
  const cfg = readDemoConfig();
  latestConfigCache = cfg;
  for (const cb of demoConfigListeners) {
    cb(cfg);
  }
}

// --- Firestore Document Converters ---
function docToEntry(id: string, data: Record<string, unknown>): GiveawayEntry {
  const username = typeof data.username === 'string' ? data.username : id;
  let createdAtMs = Date.now();
  if (data.createdAt instanceof Timestamp) {
    createdAtMs = data.createdAt.toMillis();
  } else if (typeof data.createdAtMs === 'number') {
    createdAtMs = data.createdAtMs;
  }
  return {
    username,
    display: typeof data.display === 'string' ? data.display : `@${username}`,
    telegramUrl: typeof data.telegramUrl === 'string' ? data.telegramUrl : `https://t.me/${username}`,
    createdAtMs,
    deviceHash: typeof data.deviceHash === 'string' ? data.deviceHash : '',
    orbitSeed:
      typeof data.orbitSeed === 'number' ? data.orbitSeed : deterministicOrbitSeed(username),
  };
}

function docToConfig(data: Record<string, unknown> | undefined): GiveawayConfig {
  if (!data) {
    return { ...DEFAULT_CONFIG, isDemoMode: false };
  }
  return {
    targetDrawAtMs:
      typeof data.targetDrawAtMs === 'number' ? data.targetDrawAtMs : DEFAULT_TARGET_DRAW_AT_MS,
    cutoffSeconds:
      typeof data.cutoffSeconds === 'number' ? data.cutoffSeconds : DEFAULT_CUTOFF_SECONDS,
    passcodeEnabled: Boolean(data.passcodeEnabled),
    passcodeHash: typeof data.passcodeHash === 'string' ? data.passcodeHash : null,
    prizeTitleEn:
      typeof data.prizeTitleEn === 'string' ? data.prizeTitleEn : DEFAULT_CONFIG.prizeTitleEn,
    prizeTitleMy:
      typeof data.prizeTitleMy === 'string' ? data.prizeTitleMy : DEFAULT_CONFIG.prizeTitleMy,
    groupName: typeof data.groupName === 'string' ? data.groupName : DEFAULT_CONFIG.groupName,
    isDemoMode: false,
    disqualifiedUsernames: Array.isArray(data.disqualifiedUsernames)
      ? data.disqualifiedUsernames.filter((u): u is string => typeof u === 'string')
      : [],
    rejectedPremiumUsernames: Array.isArray(data.rejectedPremiumUsernames)
      ? data.rejectedPremiumUsernames.filter((u): u is string => typeof u === 'string')
      : [],
    requireMiniApp: Boolean(data.requireMiniApp),
  };
}

// --- Real-Time Subscriptions ---
export function subscribeEntries(
  cb: (entries: GiveawayEntry[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const fb = ensureFirebase();
  if (!fb) {
    getDemoChannel();
    demoEntryListeners.add(cb);
    cb(readDemoEntries());
    const onStorage = (e: StorageEvent) => {
      if (e.key === DEMO_ENTRIES_LS_KEY) cb(readDemoEntries());
    };
    if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
    return () => {
      demoEntryListeners.delete(cb);
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    };
  }

  const q = query(collection(fb.db, COL_ENTRIES), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: GiveawayEntry[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docToEntry(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      cb(sortEntriesCanonically(list));
    },
    (err) => {
      onError?.(err);
    },
  );
}

export function subscribeConfig(
  cb: (config: GiveawayConfig) => void,
  onError?: (err: Error) => void,
): () => void {
  const fb = ensureFirebase();
  if (!fb) {
    getDemoChannel();
    demoConfigListeners.add(cb);
    const cfg = readDemoConfig();
    latestConfigCache = cfg;
    cb(cfg);
    const onStorage = (e: StorageEvent) => {
      if (e.key === DEMO_CONFIG_LS_KEY) {
        const next = readDemoConfig();
        latestConfigCache = next;
        cb(next);
      }
    };
    if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
    return () => {
      demoConfigListeners.delete(cb);
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    };
  }

  const cfgRef = doc(fb.db, COL_CONFIG, DOC_CONFIG);
  return onSnapshot(
    cfgRef,
    (docSnap) => {
      const cfg = docToConfig(
        docSnap.exists() ? (docSnap.data() as Record<string, unknown>) : undefined,
      );
      latestConfigCache = cfg;
      cb(cfg);
    },
    (err) => {
      onError?.(err);
    },
  );
}

// --- Error Message Factory ---
const SUBMIT_ERRORS: Record<
  Exclude<SubmitErrorCode, ReturnType<typeof normalizeTelegramInput> extends infer R ? (R extends { ok: false; code: infer C } ? C : never) : never>,
  { en: string; my: string }
> = {
  ENTRIES_LOCKED: {
    en: 'Entries are now locked! Watch the live draw countdown.',
    my: 'စာရင်းသွင်းချိန် ပိတ်သွားပါပြီ။ တိုက်ရိုက် မဲနှိုက်မှုကို စောင့်ကြည့်ပါ။',
  },
  DRAW_FINISHED: {
    en: 'The giveaway draw has already completed.',
    my: 'Giveaway မဲနှိုက်မှု ပြီးဆုံးသွားပါပြီ။',
  },
  USERNAME_TAKEN: {
    en: 'This Telegram @username is already in orbit!',
    my: 'ဤ Telegram @username သည် စာရင်းသွင်းပြီးသား ဖြစ်နေပါသည်။',
  },
  DEVICE_ALREADY_ENTERED: {
    en: 'This device has already locked in an entry for this giveaway.',
    my: 'ဤဖုန်း/စက်ဖြင့် ပါဝင်စာရင်းသွင်းပြီးသား ဖြစ်ပါသည်။',
  },
  INVALID_PASSCODE: {
    en: 'Incorrect group passcode. Check the INFERNO X Telegram group.',
    my: 'Group Passcode မှားယွင်းနေပါသည်။ INFERNO X Telegram Group တွင် ပြန်စစ်ပါ။',
  },
  PASSCODE_REQUIRED: {
    en: 'Please enter the INFERNO X group passcode to join.',
    my: 'ပါဝင်ရန် INFERNO X Group Passcode ကို ထည့်သွင်းပါ။',
  },
  PREMIUM_NOT_ELIGIBLE: {
    en: 'Already Telegram Premium — this giveaway is reserved for non-Premium members.',
    my: 'Telegram Premium ရှိပြီးသားဖြစ်ပါသည်။ ဤ Giveaway သည် Premium မရှိသေးသူများအတွက်သာ ဖြစ်ပါသည်။',
  },
  PREMIUM_ALREADY_REJECTED: {
    en: 'This Telegram account already has Telegram Premium and cannot enter. Please use a non-Premium Telegram account.',
    my: 'ဤ Telegram အကောင့်တွင် Telegram Premium ရှိပြီးသားဖြစ်၍ ပါဝင်၍မရပါ။ Premium မရှိသေးသော Telegram အကောင့်တစ်ခု ထည့်သွင်းပါ။',
  },
  MINI_APP_REQUIRED: {
    en: 'Please open this giveaway inside the official Telegram Mini App to verify eligibility.',
    my: 'ပါဝင်ခွင့် စစ်ဆေးနိုင်ရန် တရားဝင် Telegram Mini App အတွင်းမှ ဖွင့်၍ ပါဝင်ပါ။',
  },
  NETWORK_ERROR: {
    en: 'Connection hiccup — please check your internet and try again.',
    my: 'အင်တာနက် ချိတ်ဆက်မှု အဆင်မပြေပါ။ ခဏနေမှ ပြန်လည်ကြိုးစားပါ။',
  },
};

function submitErr(
  code: keyof typeof SUBMIT_ERRORS,
  existingEntry?: GiveawayEntry | null,
): SubmitEntryResult {
  const m = SUBMIT_ERRORS[code];
  return {
    ok: false,
    code,
    messageEn: m.en,
    messageMy: m.my,
    existingEntry,
  };
}

export interface DeviceEntryStatus {
  entry: GiveawayEntry | null;
  wasRemoved: boolean;
  wasRejectedPremium: boolean;
  removedUsername: string | null;
}

/**
 * Checks whether this device already entered, AND detects if a previously saved local ticket
 * was removed/rejected from Firestore (e.g. existing Telegram Premium account).
 * When rejected, clears saved local ticket (keeping same deviceHash) so the device is unlocked!
 */
export async function checkDeviceEntryStatus(): Promise<DeviceEntryStatus> {
  const [identity, localSaved] = await Promise.all([
    getDeviceIdentity(),
    getSavedLocalEntry(),
  ]);

  const fb = ensureFirebase();
  if (!fb) {
    const demoEntries = readDemoEntries();
    const demoCfg = readDemoConfig();
    const rejectedSet = new Set(
      (demoCfg.rejectedPremiumUsernames ?? []).map((u) => u.toLowerCase()),
    );
    const byDevice = demoEntries.find((e) => e.deviceHash === identity.deviceHash);
    if (byDevice) {
      await saveLocalEntry(byDevice);
      return {
        entry: { ...byDevice, isLocalUser: true },
        wasRemoved: false,
        wasRejectedPremium: false,
        removedUsername: null,
      };
    }
    if (localSaved) {
      const stillPresent = demoEntries.find((e) => e.username === localSaved.username);
      if (stillPresent) {
        return {
          entry: { ...stillPresent, isLocalUser: true },
          wasRemoved: false,
          wasRejectedPremium: false,
          removedUsername: null,
        };
      }
      await clearLocalEntry({ rotateToken: false });
      return {
        entry: null,
        wasRemoved: true,
        wasRejectedPremium: rejectedSet.has(localSaved.username.toLowerCase()),
        removedUsername: localSaved.username,
      };
    }
    return { entry: null, wasRemoved: false, wasRejectedPremium: false, removedUsername: null };
  }

  try {
    const [devSnap, cfgSnap] = await Promise.all([
      getDoc(doc(fb.db, COL_DEVICES, identity.deviceHash)),
      getDoc(doc(fb.db, COL_CONFIG, DOC_CONFIG)),
    ]);
    const liveCfg = cfgSnap.exists()
      ? docToConfig(cfgSnap.data() as Record<string, unknown>)
      : latestConfigCache;
    latestConfigCache = liveCfg;
    const rejectedSet = new Set(
      (liveCfg.rejectedPremiumUsernames ?? []).map((u) => u.toLowerCase()),
    );

    if (devSnap.exists()) {
      const devData = devSnap.data() as Record<string, unknown>;
      const uname = typeof devData.username === 'string' ? devData.username : null;
      if (uname) {
        const entrySnap = await getDoc(doc(fb.db, COL_ENTRIES, uname));
        if (entrySnap.exists()) {
          const entry = docToEntry(entrySnap.id, entrySnap.data() as Record<string, unknown>);
          await saveLocalEntry(entry);
          return {
            entry: { ...entry, isLocalUser: true },
            wasRemoved: false,
            wasRejectedPremium: false,
            removedUsername: null,
          };
        }
        if (localSaved) await clearLocalEntry({ rotateToken: false });
        return {
          entry: null,
          wasRemoved: true,
          wasRejectedPremium: rejectedSet.has(uname.toLowerCase()),
          removedUsername: uname,
        };
      }
    } else if (localSaved) {
      const entrySnap = await getDoc(doc(fb.db, COL_ENTRIES, localSaved.username));
      if (entrySnap.exists()) {
        const entry = docToEntry(entrySnap.id, entrySnap.data() as Record<string, unknown>);
        return {
          entry: { ...entry, isLocalUser: true },
          wasRemoved: false,
          wasRejectedPremium: false,
          removedUsername: null,
        };
      }
      await clearLocalEntry({ rotateToken: false });
      return {
        entry: null,
        wasRemoved: true,
        wasRejectedPremium: rejectedSet.has(localSaved.username.toLowerCase()),
        removedUsername: localSaved.username,
      };
    }
  } catch {
    // Offline fallback to locally mirrored entry vault
    if (localSaved) {
      return {
        entry: localSaved,
        wasRemoved: false,
        wasRejectedPremium: false,
        removedUsername: null,
      };
    }
  }

  return { entry: null, wasRemoved: false, wasRejectedPremium: false, removedUsername: null };
}

// --- Device Entry Check ---
export async function checkDeviceAlreadyEntered(): Promise<GiveawayEntry | null> {
  const status = await checkDeviceEntryStatus();
  return status.entry;
}

// --- Submit Entry (Atomic Cross-Doc Anti-Cheat) ---
export async function submitEntry(params: {
  rawInput: string;
  passcode?: string;
}): Promise<SubmitEntryResult> {
  const tgUser = getTelegramWebAppUser();

  // 1. Auto-block existing Telegram Premium users inside Mini App
  if (tgUser.isMiniApp && tgUser.isPremium) {
    return submitErr('PREMIUM_NOT_ELIGIBLE');
  }

  // 2. Enforce Telegram Mini App requirement if toggled on by organizer
  const cfg = latestConfigCache;
  if (cfg.requireMiniApp && !tgUser.isMiniApp) {
    return submitErr('MINI_APP_REQUIRED');
  }

  // 3. Normalize & validate Telegram username
  const norm = normalizeTelegramInput(params.rawInput);
  if (!norm.ok) {
    return norm;
  }

  // 3b. Block usernames previously rejected as already having Telegram Premium
  const rejectedList = (cfg.rejectedPremiumUsernames ?? []).map((u) => u.toLowerCase());
  if (rejectedList.includes(norm.username)) {
    return submitErr('PREMIUM_ALREADY_REJECTED');
  }

  // 4. Server-clock cutoff check
  const nowMs = getSyncedNowMs();
  if (nowMs >= cfg.targetDrawAtMs) {
    return submitErr('DRAW_FINISHED');
  }
  const cutoffMs = cfg.targetDrawAtMs - cfg.cutoffSeconds * 1000;
  if (nowMs >= cutoffMs) {
    return submitErr('ENTRIES_LOCKED');
  }

  // 5. Optional passcode verification
  let passcodeHash: string | undefined;
  if (cfg.passcodeEnabled && cfg.passcodeHash) {
    const trimmedPass = (params.passcode ?? '').trim();
    if (!trimmedPass) {
      return submitErr('PASSCODE_REQUIRED');
    }
    passcodeHash = await computeSha256Hex(trimmedPass);
    if (passcodeHash !== cfg.passcodeHash) {
      return submitErr('INVALID_PASSCODE');
    }
  }

  // 6. Device identity & multi-layer local lock
  const identity = await getDeviceIdentity();
  const existingLocal = await checkDeviceAlreadyEntered();
  if (existingLocal) {
    return submitErr('DEVICE_ALREADY_ENTERED', existingLocal);
  }

  const orbitSeed = deterministicOrbitSeed(norm.username);
  const fb = ensureFirebase();

  // --- Demo Mode Path ---
  if (!fb) {
    const current = readDemoEntries();
    const byDevice = current.find((e) => e.deviceHash === identity.deviceHash);
    if (byDevice) {
      await saveLocalEntry(byDevice);
      return submitErr('DEVICE_ALREADY_ENTERED', byDevice);
    }
    if (current.some((e) => e.username === norm.username)) {
      return submitErr('USERNAME_TAKEN');
    }

    const newEntry: GiveawayEntry = {
      username: norm.username,
      display: norm.display,
      telegramUrl: norm.telegramUrl,
      createdAtMs: getSyncedNowMs(),
      deviceHash: identity.deviceHash,
      orbitSeed,
      isLocalUser: true,
    };

    writeDemoEntries([...current, newEntry]);
    await saveLocalEntry(newEntry);
    return { ok: true, entry: newEntry };
  }

  // --- Live Firestore Atomic WriteBatch Path ---
  try {
    // Fast pre-flight existence check for friendly UX errors before batch write
    const [existingEntrySnap, existingDeviceSnap] = await Promise.all([
      getDoc(doc(fb.db, COL_ENTRIES, norm.username)),
      getDoc(doc(fb.db, COL_DEVICES, identity.deviceHash)),
    ]);

    if (existingDeviceSnap.exists()) {
      const devUsername = String(existingDeviceSnap.data().username ?? '');
      let existingEntry: GiveawayEntry | null = null;
      if (devUsername) {
        const snap = await getDoc(doc(fb.db, COL_ENTRIES, devUsername));
        if (snap.exists()) {
          existingEntry = docToEntry(snap.id, snap.data() as Record<string, unknown>);
          await saveLocalEntry(existingEntry);
        }
      }
      return submitErr('DEVICE_ALREADY_ENTERED', existingEntry);
    }

    if (existingEntrySnap.exists()) {
      return submitErr('USERNAME_TAKEN');
    }

    const batch = writeBatch(fb.db);
    const entryRef = doc(fb.db, COL_ENTRIES, norm.username);
    const deviceRef = doc(fb.db, COL_DEVICES, identity.deviceHash);

    const entryPayload: Record<string, unknown> = {
      username: norm.username,
      display: norm.display,
      telegramUrl: norm.telegramUrl,
      createdAt: serverTimestamp(),
      deviceHash: identity.deviceHash,
      orbitSeed,
    };
    if (passcodeHash) {
      entryPayload.passcodeHash = passcodeHash;
    }

    batch.set(entryRef, entryPayload);
    batch.set(deviceRef, {
      deviceHash: identity.deviceHash,
      username: norm.username,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    // Read back server-committed timestamp so local ticket matches authoritative createdAtMs
    const committedSnap = await getDoc(entryRef);
    const committedEntry: GiveawayEntry = committedSnap.exists()
      ? {
          ...docToEntry(committedSnap.id, committedSnap.data() as Record<string, unknown>),
          isLocalUser: true,
        }
      : {
          username: norm.username,
          display: norm.display,
          telegramUrl: norm.telegramUrl,
          createdAtMs: getSyncedNowMs(),
          deviceHash: identity.deviceHash,
          orbitSeed,
          isLocalUser: true,
        };

    await saveLocalEntry(committedEntry);
    return { ok: true, entry: committedEntry };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied') {
      // Diagnose exact rule denial reason cleanly
      try {
        const [entrySnap, deviceSnap, cfgSnap] = await Promise.all([
          getDoc(doc(fb.db, COL_ENTRIES, norm.username)),
          getDoc(doc(fb.db, COL_DEVICES, identity.deviceHash)),
          getDoc(doc(fb.db, COL_CONFIG, DOC_CONFIG)),
        ]);
        if (deviceSnap.exists()) return submitErr('DEVICE_ALREADY_ENTERED');
        if (entrySnap.exists()) return submitErr('USERNAME_TAKEN');
        if (cfgSnap.exists()) {
          const liveCfg = docToConfig(cfgSnap.data() as Record<string, unknown>);
          latestConfigCache = liveCfg;
          const liveNow = getSyncedNowMs();
          if (liveNow >= liveCfg.targetDrawAtMs) return submitErr('DRAW_FINISHED');
          if (liveNow >= liveCfg.targetDrawAtMs - liveCfg.cutoffSeconds * 1000) {
            return submitErr('ENTRIES_LOCKED');
          }
          if (liveCfg.rejectedPremiumUsernames?.map((u) => u.toLowerCase()).includes(norm.username)) {
            return submitErr('PREMIUM_ALREADY_REJECTED');
          }
          if (liveCfg.passcodeEnabled) return submitErr('INVALID_PASSCODE');
        }
      } catch {
        // Fall through
      }
      return submitErr('ENTRIES_LOCKED');
    }
    return submitErr('NETWORK_ERROR');
  }
}

// --- Admin Authentication & Organizer Controls ---
async function verifyLocalPin(pin: string): Promise<boolean> {
  const trimmed = pin.trim();
  if (!trimmed) return false;
  const envPin = (import.meta.env.VITE_ADMIN_PIN as string | undefined)?.trim();
  if (envPin) {
    return trimmed === envPin;
  }
  const hash = await computeSha256Hex(trimmed);
  return hash === DEFAULT_ADMIN_PIN_SHA256;
}

export async function verifyAdminPin(pin: string): Promise<boolean> {
  const trimmed = pin.trim();
  if (!trimmed) return false;

  const fb = ensureFirebase();
  if (!fb) {
    const ok = await verifyLocalPin(trimmed);
    if (ok) demoAdminUnlocked = true;
    return ok;
  }

  try {
    if (fb.auth.currentUser?.email === ADMIN_EMAIL) {
      await fb.auth.currentUser.getIdToken();
      return true;
    }
    const cred = await signInWithEmailAndPassword(fb.auth, ADMIN_EMAIL, trimmed);
    await cred.user.getIdToken(true);
    return true;
  } catch {
    return false;
  }
}

export function isAdminAuthenticated(): boolean {
  const fb = ensureFirebase();
  if (!fb) return demoAdminUnlocked;
  return Boolean(fb.auth.currentUser && fb.auth.currentUser.email === ADMIN_EMAIL);
}

export async function signOutAdmin(): Promise<void> {
  demoAdminUnlocked = false;
  const fb = ensureFirebase();
  if (fb && fb.auth.currentUser) {
    try {
      await signOut(fb.auth);
    } catch {
      // Ignore signout error
    }
  }
}

async function ensureAdminAccess(pin: string): Promise<boolean> {
  if (isAdminAuthenticated()) return true;
  return verifyAdminPin(pin);
}

export async function adminUpdateConfig(
  pin: string,
  patch: Partial<GiveawayConfig> & { newPasscode?: string | null },
): Promise<{ ok: boolean; error?: string }> {
  const authorized = await ensureAdminAccess(pin);
  if (!authorized) {
    return { ok: false, error: 'Invalid organizer PIN.' };
  }

  const current = { ...latestConfigCache };
  const next: GiveawayConfig = {
    ...current,
    ...patch,
    disqualifiedUsernames: patch.disqualifiedUsernames ?? current.disqualifiedUsernames ?? [],
    rejectedPremiumUsernames:
      patch.rejectedPremiumUsernames ?? current.rejectedPremiumUsernames ?? [],
    requireMiniApp:
      typeof patch.requireMiniApp === 'boolean'
        ? patch.requireMiniApp
        : Boolean(current.requireMiniApp),
  };

  if (patch.newPasscode !== undefined) {
    const cleanPass = (patch.newPasscode ?? '').trim();
    if (cleanPass.length > 0) {
      next.passcodeHash = await computeSha256Hex(cleanPass);
      next.passcodeEnabled = true;
    } else {
      next.passcodeHash = null;
      next.passcodeEnabled = false;
    }
  }

  if (patch.passcodeEnabled === false) {
    next.passcodeEnabled = false;
  }

  const fb = ensureFirebase();
  if (!fb) {
    writeDemoConfig(next);
    return { ok: true };
  }

  try {
    const cutoffAtMs = next.targetDrawAtMs - next.cutoffSeconds * 1000;
    await setDoc(
      doc(fb.db, COL_CONFIG, DOC_CONFIG),
      {
        targetDrawAtMs: next.targetDrawAtMs,
        cutoffSeconds: next.cutoffSeconds,
        cutoffAt: Timestamp.fromMillis(cutoffAtMs),
        passcodeEnabled: next.passcodeEnabled,
        passcodeHash: next.passcodeHash,
        prizeTitleEn: next.prizeTitleEn,
        prizeTitleMy: next.prizeTitleMy,
        groupName: next.groupName,
        isDemoMode: false,
        disqualifiedUsernames: next.disqualifiedUsernames ?? [],
        rejectedPremiumUsernames: next.rejectedPremiumUsernames ?? [],
        requireMiniApp: Boolean(next.requireMiniApp),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to update Firestore config.',
    };
  }
}

/**
 * Adds a username (e.g. a drawn winner who already has Telegram Premium) to
 * config.disqualifiedUsernames so every client immediately recomputes the next deterministic fair winner.
 */
export async function adminDisqualifyUsername(
  pin: string,
  username: string,
): Promise<{ ok: boolean; disqualifiedUsernames?: string[]; error?: string }> {
  const clean = username.trim().toLowerCase().replace(/^@/, '');
  if (!clean) return { ok: false, error: 'Username is required.' };

  const currentList = latestConfigCache.disqualifiedUsernames ?? [];
  const nextList = Array.from(new Set([...currentList, clean])).sort();
  const res = await adminUpdateConfig(pin, { disqualifiedUsernames: nextList });
  if (!res.ok) return res;
  return { ok: true, disqualifiedUsernames: nextList };
}

/**
 * Rejects an entered username discovered to already have Telegram Premium:
 * Atomically (a) deletes inferno_x_entries/{username}, (b) deletes inferno_x_devices/{deviceHash}
 * so that device is UNLOCKED to enter a non-Premium account, and (c) adds username to
 * inferno_x_config/giveaway.rejectedPremiumUsernames so that Premium username can never re-enter.
 */
export async function adminRejectPremiumEntry(
  pin: string,
  username: string,
): Promise<{ ok: boolean; rejectedPremiumUsernames?: string[]; error?: string }> {
  const authorized = await ensureAdminAccess(pin);
  if (!authorized) {
    return { ok: false, error: 'Invalid organizer PIN.' };
  }

  const canonical = username.trim().toLowerCase().replace(/^@/, '');
  if (!canonical) return { ok: false, error: 'Username is required.' };

  const fb = ensureFirebase();
  if (!fb) {
    const currentEntries = readDemoEntries();
    const target = currentEntries.find((e) => e.username === canonical);
    writeDemoEntries(currentEntries.filter((e) => e.username !== canonical));

    const cfg = readDemoConfig();
    const nextRejected = Array.from(
      new Set([...(cfg.rejectedPremiumUsernames ?? []), canonical]),
    ).sort();
    writeDemoConfig({ ...cfg, rejectedPremiumUsernames: nextRejected });

    const localSaved = await getSavedLocalEntry();
    const id = await getDeviceIdentity();
    if (
      (localSaved && localSaved.username === canonical) ||
      (target && target.deviceHash === id.deviceHash)
    ) {
      await clearLocalEntry({ rotateToken: false });
    }
    return { ok: true, rejectedPremiumUsernames: nextRejected };
  }

  try {
    const entryRef = doc(fb.db, COL_ENTRIES, canonical);
    const cfgRef = doc(fb.db, COL_CONFIG, DOC_CONFIG);
    const [entrySnap, cfgSnap] = await Promise.all([getDoc(entryRef), getDoc(cfgRef)]);
    const liveCfg = cfgSnap.exists()
      ? docToConfig(cfgSnap.data() as Record<string, unknown>)
      : latestConfigCache;
    const nextRejected = Array.from(
      new Set([...(liveCfg.rejectedPremiumUsernames ?? []), canonical]),
    ).sort();

    const batch = writeBatch(fb.db);
    batch.delete(entryRef);
    if (entrySnap.exists()) {
      const devHash = entrySnap.data().deviceHash;
      if (typeof devHash === 'string' && devHash.length === 64) {
        batch.delete(doc(fb.db, COL_DEVICES, devHash));
      }
    }
    batch.set(
      cfgRef,
      {
        rejectedPremiumUsernames: nextRejected,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    await batch.commit();

    const localSaved = await getSavedLocalEntry();
    if (localSaved && localSaved.username === canonical) {
      await clearLocalEntry({ rotateToken: false });
    }
    return { ok: true, rejectedPremiumUsernames: nextRejected };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to reject Premium entry.',
    };
  }
}

export async function adminDeleteEntry(
  pin: string,
  username: string,
): Promise<{ ok: boolean; error?: string }> {
  const authorized = await ensureAdminAccess(pin);
  if (!authorized) {
    return { ok: false, error: 'Invalid organizer PIN.' };
  }

  const canonical = username.trim().toLowerCase().replace(/^@/, '');
  const fb = ensureFirebase();

  if (!fb) {
    const current = readDemoEntries();
    const target = current.find((e) => e.username === canonical);
    writeDemoEntries(current.filter((e) => e.username !== canonical));
    const localSaved = await getSavedLocalEntry();
    if (localSaved && localSaved.username === canonical) {
      await clearLocalEntry();
    } else if (target) {
      const id = await getDeviceIdentity();
      if (target.deviceHash === id.deviceHash) await clearLocalEntry();
    }
    return { ok: true };
  }

  try {
    const entryRef = doc(fb.db, COL_ENTRIES, canonical);
    const snap = await getDoc(entryRef);
    const batch = writeBatch(fb.db);
    batch.delete(entryRef);
    if (snap.exists()) {
      const devHash = snap.data().deviceHash;
      if (typeof devHash === 'string' && devHash.length === 64) {
        batch.delete(doc(fb.db, COL_DEVICES, devHash));
      }
    }
    await batch.commit();

    const localSaved = await getSavedLocalEntry();
    if (localSaved && localSaved.username === canonical) {
      await clearLocalEntry();
    }
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to delete entry.',
    };
  }
}

export async function adminClearAllEntries(
  pin: string,
): Promise<{ ok: boolean; deletedCount?: number; error?: string }> {
  const authorized = await ensureAdminAccess(pin);
  if (!authorized) {
    return { ok: false, error: 'Invalid organizer PIN.' };
  }

  const fb = ensureFirebase();
  if (!fb) {
    const count = readDemoEntries().length;
    writeDemoEntries([]);
    await clearLocalEntry();
    return { ok: true, deletedCount: count };
  }

  try {
    const [entriesSnap, devicesSnap] = await Promise.all([
      getDocs(collection(fb.db, COL_ENTRIES)),
      getDocs(collection(fb.db, COL_DEVICES)),
    ]);

    const refs = [
      ...entriesSnap.docs.map((d) => d.ref),
      ...devicesSnap.docs.map((d) => d.ref),
    ];

    // Commit in safe chunks of 400 (Firestore batch limit is 500)
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(fb.db);
      for (const ref of refs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    await clearLocalEntry();
    return { ok: true, deletedCount: entriesSnap.size };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to clear entries.',
    };
  }
}

// --- Local Simulation Helper (NEVER touches Firestore) ---
const MOCK_HANDLES = [
  'aung_myat_mm',
  'inferno_viper',
  'kyaw_zin_htet',
  'su_myat_noe',
  'yangon_blaze',
  'thura_gaming',
  'may_thazin_x',
  'min_khant_dev',
  'golden_pagoda',
  'htet_aung_kyaw',
  'nandar_lin',
  'shwe_phoenix',
  'zaw_myo_win',
  'khin_yadanar',
  'nova_mandalay',
  'pyae_sone_mm',
  'eaindra_star',
  'kaung_myat_x',
  'ye_yint_inferno',
  'hnin_wai_lwin',
  'sai_khant_mm',
  'thar_htet_99',
  'lin_lat_crown',
  'moe_set_solar',
  'zin_mar_oo',
  'wai_yan_pro',
  'phyo_thiha_x',
  'chaw_su_mm',
  'nay_chi_nova',
  'bago_striker',
];

/**
 * Generates realistic deterministic mock entrants purely in memory for Admin's
 * "Simulate Final 15s (Local Preview)" rehearsal — NEVER modifies Firestore.
 */
export function adminSeedDemoEntries(count = 18): GiveawayEntry[] {
  const safeCount = Math.max(1, Math.min(count, 100));
  const baseMs = DEFAULT_TARGET_DRAW_AT_MS - 3600 * 1000;
  const list: GiveawayEntry[] = [];

  for (let i = 0; i < safeCount; i++) {
    const handle =
      i < MOCK_HANDLES.length ? MOCK_HANDLES[i] : `inferno_challenger_${i + 1}`;
    list.push({
      username: handle,
      display: `@${handle}`,
      telegramUrl: `https://t.me/${handle}`,
      createdAtMs: baseMs + i * 47_500,
      deviceHash: `sim_${i.toString(16).padStart(8, '0')}${'0'.repeat(52)}`,
      orbitSeed: deterministicOrbitSeed(handle),
    });
  }
  return sortEntriesCanonically(list);
}

/**
 * Exports entries as RFC-4180 CSV string for AdminDrawer CSV download.
 */
export function exportEntriesToCsv(entries: GiveawayEntry[]): string {
  const header = 'rank,username,display,telegram_url,entered_at_iso,entered_at_mmt';
  const sorted = sortEntriesCanonically(entries);
  const rows = sorted.map((e, idx) => {
    const iso = new Date(e.createdAtMs).toISOString();
    const mmt = new Date(e.createdAtMs + 6.5 * 3600 * 1000)
      .toISOString()
      .replace('T', ' ')
      .replace('Z', ' MMT');
    return `${idx + 1},"${e.username}","${e.display}","${e.telegramUrl}","${iso}","${mmt}"`;
  });
  return [header, ...rows].join('\n');
}
