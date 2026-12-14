// Phone-app extras. Everything here is a no-op in a normal web browser.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar } from '@capacitor/status-bar';
import { App as CapApp } from '@capacitor/app';
import { InAppReview } from '@capacitor-community/in-app-review';

export const isNative = Capacitor.isNativePlatform();

// Our own tiny iOS plugin (ios/App/App/CapacitorView.swift): iCloud key-value backup.
interface CloudSavePlugin {
  get(o: { key: string }): Promise<{ value: string | null }>;
  set(o: { key: string; value: string }): Promise<void>;
}
const CloudSave = registerPlugin<CloudSavePlugin>('CloudSave');

const stamp = (raw: string | null | undefined) => {
  if (!raw) return -1;
  try { return Number(JSON.parse(raw).t) || 0; } catch { return -1; }
};
const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T) =>
  Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

/**
 * Before the game reads its save: on a phone, look at the copy in the app's own storage and the
 * iCloud copy, and put the newest one into localStorage. This is what lets progress survive
 * iOS clearing web storage, a reinstall, or a new iPhone (iCloud).
 */
export async function restoreSave(key: string) {
  if (!isNative) return;
  let local: string | null = null;
  try { local = localStorage.getItem(key); } catch { /* ignore */ }
  const [pref, cloud] = await Promise.all([
    withTimeout(Preferences.get({ key }).then((r) => r.value), 1500, null),
    Capacitor.isPluginAvailable('CloudSave') ? withTimeout(CloudSave.get({ key }).then((r) => r.value), 1500, null) : Promise.resolve(null),
  ]);
  let best = local;
  for (const c of [pref, cloud]) if (stamp(c) > stamp(best)) best = c;
  if (best && best !== local) { try { localStorage.setItem(key, best); } catch { /* ignore */ } }
}

let backupTimer = 0;
/** Copy the save to app storage and iCloud (batched so we don't write on every tap). */
export function backupSave(key: string, value: string) {
  if (!isNative) return;
  clearTimeout(backupTimer);
  backupTimer = window.setTimeout(() => {
    Preferences.set({ key, value }).catch(() => {});
    if (Capacitor.isPluginAvailable('CloudSave')) CloudSave.set({ key, value }).catch(() => {});
  }, 800);
}

/** Phone set-up: full screen, and pause the game when the app goes to the background. */
export function initNative(onBackground: () => void, onForeground: () => void) {
  if (!isNative) return;
  document.documentElement.classList.add('native');
  StatusBar.hide().catch(() => {});
  CapApp.addListener('pause', onBackground).catch(() => {});
  CapApp.addListener('resume', onForeground).catch(() => {});
}

type Buzz = 'tap' | 'build' | 'hurt' | 'boss' | 'win' | 'lose';
let lastBuzz = 0;
/** Small phone vibrations for big moments. */
export function buzz(kind: Buzz, enabled: boolean) {
  if (!isNative || !enabled) return;
  const now = performance.now();
  if (now - lastBuzz < 60) return;
  lastBuzz = now;
  const p =
    kind === 'tap' ? Haptics.impact({ style: ImpactStyle.Light }) :
    kind === 'build' ? Haptics.impact({ style: ImpactStyle.Medium }) :
    kind === 'hurt' ? Haptics.impact({ style: ImpactStyle.Heavy }) :
    kind === 'boss' ? Haptics.notification({ type: NotificationType.Warning }) :
    kind === 'win' ? Haptics.notification({ type: NotificationType.Success }) :
    Haptics.notification({ type: NotificationType.Error });
  p.catch(() => {});
}

/** Ask for an App Store rating. iOS decides whether to show it (at most 3 times a year). */
export function askForRating() {
  if (!isNative) return;
  InAppReview.requestReview().catch(() => {});
}
