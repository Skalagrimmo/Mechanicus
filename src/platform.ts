/** Capacitor injects the bridge on Android. Web builds have no native runtime dependency. */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & {Capacitor?: {isNativePlatform?: () => boolean; getPlatform?: () => string}}).Capacitor;
  return cap?.isNativePlatform?.() === true || cap?.getPlatform?.() === 'android';
}

let gamepadBlocked = false;
/** Some embedded WebViews expose the API but throw SecurityError when polled. */
export function getFirstGamepad(): Gamepad | null {
  if (gamepadBlocked || typeof navigator === 'undefined') return null;
  try { return navigator.getGamepads?.()?.[0] || null; }
  catch { gamepadBlocked = true; return null; }
}
