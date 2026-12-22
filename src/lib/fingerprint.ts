import type { GiveawayEntry } from '../types/giveaway';
import { computeSha256Hex } from './fairness';

const LS_TOKEN_KEY = 'inferno_x_client_token_v1';
const LS_ENTRY_KEY = 'inferno_x_saved_entry_v1';
const COOKIE_TOKEN_NAME = 'ix_ctok_v1';
const COOKIE_ENTRY_NAME = 'ix_entry_v1';
const IDB_NAME = 'inferno_x_giveaway_vault';
const IDB_STORE = 'kv';
const IDB_TOKEN_KEY = 'client_token_v1';
const IDB_ENTRY_KEY = 'saved_entry_v1';

export interface DeviceIdentity {
  deviceHash: string;
  hardwareHash: string;
  clientToken: string;
}

let cachedIdentity: DeviceIdentity | null = null;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function generateRandomToken(): string {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}_${Math.random().toString(16).slice(2)}_${Math.random().toString(16).slice(2)}`;
}

// --- Cookie helpers ---
function readCookie(name: string): string | null {
  if (!isBrowser()) return null;
  try {
    const encoded = `${encodeURIComponent(name)}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(encoded)) {
        return decodeURIComponent(trimmed.slice(encoded.length));
      }
    }
  } catch {
    // Ignore cookie access errors in restricted WebViews
  }
  return null;
}

function writeCookie(name: string, value: string, maxAgeSeconds = 60 * 60 * 24 * 365): void {
  if (!isBrowser()) return;
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; max-age=${maxAgeSeconds}; path=/; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie write errors
  }
}

function deleteCookie(name: string): void {
  if (!isBrowser()) return;
  try {
    document.cookie = `${encodeURIComponent(name)}=; max-age=0; path=/; SameSite=Lax`;
  } catch {
    // Ignore
  }
}

// --- localStorage helpers ---
function readLocalStorage(key: string): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocalStorage(key: string, value: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota/privacy mode errors
  }
}

function removeLocalStorage(key: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

// --- IndexedDB helpers ---
function openVaultDb(): Promise<IDBDatabase | null> {
  if (!isBrowser() || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdb(key: string): Promise<string | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve(typeof req.result === 'string' ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeIdb(key: string, value: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function deleteIdb(key: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

// --- Hardware / browser signal collectors ---
function getCanvasSignal(): string {
  if (!isBrowser()) return 'ssr';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-2d';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, 240, 48);
    ctx.fillStyle = '#FFE11A';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('INFERNO-X-2026-MMT', 8, 8);
    ctx.strokeStyle = '#FF6B00';
    ctx.beginPath();
    ctx.arc(200, 24, 14, 0, Math.PI * 1.5);
    ctx.stroke();
    return canvas.toDataURL('image/png').slice(-96);
  } catch {
    return 'canvas-err';
  }
}

function getWebGLSignal(): string {
  if (!isBrowser()) return 'ssr';
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'no-webgl';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) ?? '')
      : String(gl.getParameter(gl.VENDOR) ?? '');
    const renderer = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    return `${vendor}|${renderer}`;
  } catch {
    return 'webgl-err';
  }
}

function collectHardwareSignals(): string {
  if (!isBrowser()) return 'non-browser';
  const nav = window.navigator as Navigator & { deviceMemory?: number };
  const scr = window.screen;
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    tz = '';
  }
  const tzOffset = new Date().getTimezoneOffset();
  const langs = Array.isArray(nav.languages) ? nav.languages.join(',') : nav.language ?? '';
  const platform = nav.platform ?? '';
  const cores = String(nav.hardwareConcurrency ?? '');
  const mem = String(nav.deviceMemory ?? '');
  const touch = String(nav.maxTouchPoints ?? '');
  const sw = scr?.width ?? 0;
  const sh = scr?.height ?? 0;
  const screenSig = `${Math.min(sw, sh)}x${Math.max(sw, sh)}x${scr?.colorDepth ?? 0}`;
  const canvasSig = getCanvasSignal();
  const webglSig = getWebGLSignal();

  return [
    'INFERNO_X_HW_V1',
    screenSig,
    `${tz}:${tzOffset}`,
    cores,
    mem,
    langs,
    platform,
    touch,
    webglSig,
    canvasSig,
  ].join('||');
}

/**
 * Retrieves or creates the persistent client token mirrored across
 * localStorage, IndexedDB, and document.cookie so casual clears/reloads still recover it.
 */
async function resolveClientToken(): Promise<string> {
  const fromLs = readLocalStorage(LS_TOKEN_KEY);
  const fromCookie = readCookie(COOKIE_TOKEN_NAME);
  const fromIdb = await readIdb(IDB_TOKEN_KEY);

  const token = fromLs || fromIdb || fromCookie || generateRandomToken();

  // Re-mirror across all three persistence layers
  if (fromLs !== token) writeLocalStorage(LS_TOKEN_KEY, token);
  if (fromCookie !== token) writeCookie(COOKIE_TOKEN_NAME, token);
  if (fromIdb !== token) await writeIdb(IDB_TOKEN_KEY, token);

  return token;
}

/**
 * Returns the composite device identity:
 * - hardwareHash: SHA-256 of canvas + WebGL + screen + tz + hardwareConcurrency + deviceMemory + languages + platform
 * - clientToken: persistent UUID mirrored across localStorage + IndexedDB + cookie
 * - deviceHash: SHA-256 combining hardwareHash + clientToken (uniquely locks this device without colliding identical iPhones)
 */
export async function getDeviceIdentity(): Promise<DeviceIdentity> {
  if (cachedIdentity) return cachedIdentity;

  const [hardwareHash, clientToken] = await Promise.all([
    computeSha256Hex(collectHardwareSignals()),
    resolveClientToken(),
  ]);

  const deviceHash = await computeSha256Hex(`INFERNO_X_DEV_V1|${hardwareHash}|${clientToken}`);
  cachedIdentity = { deviceHash, hardwareHash, clientToken };
  return cachedIdentity;
}

function parseSavedEntry(raw: string | null): GiveawayEntry | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as Partial<GiveawayEntry>;
    if (
      typeof obj.username === 'string' &&
      obj.username.length >= 5 &&
      typeof obj.display === 'string' &&
      typeof obj.telegramUrl === 'string' &&
      typeof obj.createdAtMs === 'number' &&
      typeof obj.deviceHash === 'string' &&
      typeof obj.orbitSeed === 'number'
    ) {
      return {
        username: obj.username,
        display: obj.display,
        telegramUrl: obj.telegramUrl,
        createdAtMs: obj.createdAtMs,
        deviceHash: obj.deviceHash,
        orbitSeed: obj.orbitSeed,
        isLocalUser: true,
      };
    }
  } catch {
    // Corrupted JSON
  }
  return null;
}

/**
 * Reads the locally saved GiveawayEntry from localStorage, IndexedDB, or cookie,
 * and re-mirrors it across all three layers if found.
 */
export async function getSavedLocalEntry(): Promise<GiveawayEntry | null> {
  const fromLs = parseSavedEntry(readLocalStorage(LS_ENTRY_KEY));
  const fromCookie = parseSavedEntry(readCookie(COOKIE_ENTRY_NAME));
  const fromIdb = parseSavedEntry(await readIdb(IDB_ENTRY_KEY));

  const found = fromLs || fromIdb || fromCookie;
  if (found) {
    const serialized = JSON.stringify(found);
    if (!fromLs) writeLocalStorage(LS_ENTRY_KEY, serialized);
    if (!fromCookie) writeCookie(COOKIE_ENTRY_NAME, serialized);
    if (!fromIdb) await writeIdb(IDB_ENTRY_KEY, serialized);
  }
  return found;
}

/**
 * Saves the locked-in GiveawayEntry across localStorage, IndexedDB, and cookie.
 */
export async function saveLocalEntry(entry: GiveawayEntry): Promise<void> {
  const payload: GiveawayEntry = { ...entry, isLocalUser: true };
  const serialized = JSON.stringify(payload);
  writeLocalStorage(LS_ENTRY_KEY, serialized);
  writeCookie(COOKIE_ENTRY_NAME, serialized);
  await writeIdb(IDB_ENTRY_KEY, serialized);
}

/**
 * Clears saved entry across all 3 persistence layers (used by admin reset / local cleanup).
 * Pass { rotateToken: true } to also rotate the device token (e.g. admin re-entry testing).
 */
export async function clearLocalEntry(options?: { rotateToken?: boolean }): Promise<void> {
  removeLocalStorage(LS_ENTRY_KEY);
  deleteCookie(COOKIE_ENTRY_NAME);
  await deleteIdb(IDB_ENTRY_KEY);

  if (options?.rotateToken) {
    removeLocalStorage(LS_TOKEN_KEY);
    deleteCookie(COOKIE_TOKEN_NAME);
    await deleteIdb(IDB_TOKEN_KEY);
    cachedIdentity = null;
  }
}
