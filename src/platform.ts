/** Capacitor injects the bridge on Android. Web builds have no native runtime dependency. */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  return cap?.isNativePlatform?.() === true;
}
