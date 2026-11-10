// Holds back a reload to a newer build while something must not be interrupted:
// a lesson, a test or a review session. The lesson player takes a hold when it
// opens and releases it when it closes (milestone M5). Any element marked
// `data-hold-updates` also holds, so a screen can hold simply by rendering it.

const holds = new Set<symbol>();

/** Take a hold. Call the returned function to release it. Releasing twice is harmless. */
export function holdUpdates(): () => void {
  const token = Symbol('hold');
  holds.add(token);
  return () => {
    holds.delete(token);
  };
}

/** True while any hold is taken or a `data-hold-updates` element is on screen. */
export function updatesHeld(): boolean {
  if (holds.size > 0) return true;
  return typeof document !== 'undefined' && document.querySelector('[data-hold-updates]') !== null;
}
