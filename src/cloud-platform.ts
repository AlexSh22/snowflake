import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import * as Linking from 'expo-linking';
import Storage from 'expo-sqlite/kv-store';
import * as WebBrowser from 'expo-web-browser';
import { AppState } from 'react-native';

/** What the shared-trip backend needs from the phone. The browser version is cloud-platform.web.ts. */
export const web = false;
export const storage = {
  getItem: (k: string): Promise<string | null> => Storage.getItem(k),
  setItem: (k: string, v: string): Promise<void> => Storage.setItem(k, v),
  removeItem: (k: string): Promise<void> => Storage.removeItem(k),
};
export const uuid = () => Crypto.randomUUID();
export const redirect = () => Linking.createURL('auth', { scheme: 'snowflake' });

/** Without this the login library would fall back to Math.random and an unhashed challenge. */
export function prepare() {
  const g = globalThis as { crypto?: object };
  const had = g.crypto as Partial<Crypto_> | undefined;
  if (had?.getRandomValues && had.subtle) return;
  const value: Crypto_ = {
    getRandomValues: Crypto.getRandomValues,
    randomUUID: Crypto.randomUUID,
    subtle: { digest: (_name, data) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data) },
  };
  Object.defineProperty(globalThis, 'crypto', { value, configurable: true, writable: true });
}
type Crypto_ = {
  getRandomValues: typeof Crypto.getRandomValues;
  randomUUID: typeof Crypto.randomUUID;
  subtle: { digest(name: string, data: BufferSource): Promise<ArrayBuffer> };
};

/** Opens the login page over the app. Null when the person closes it. */
export async function openLogin(url: string, back: string): Promise<string | null> {
  const r = await WebBrowser.openAuthSessionAsync(url, back);
  return r.type === 'success' ? r.url : null;
}
/** The link that started the app, when Android closed it during the login. */
export const startLink = () => Linking.getInitialURL();

export function onActive(f: (active: boolean) => void) {
  f(AppState.currentState === 'active');
  AppState.addEventListener('change', (s) => f(s === 'active'));
}
export const photoBytes = (uri: string) => new File(uri).arrayBuffer();
