// Per-weapon fire (design/content-tree.md 4.6.1, step 1). Each fitted weapon keeps
// its own timer, range and Cap a shot, so a hull with two weapon slots fires both.
// Pure: App.tsx runs it once a frame on the locked target and applies each shot.

/** What the fire loop needs of one fitted weapon: its cycle (after Charge Control), range and Cap a shot. */
export interface WeaponCycle {
  cycleSec: number;
  rangeKm: number;
  capPerShot: number;
}

/** The fire state the loop changes: one timer per fitted weapon, and the ship's Cap. */
export interface FireState {
  weaponTimers: number[];
  capacitor: number;
}

/**
 * The fitted weapons as one key, slot and id each ("2:light_cannon,3:lance_driver"). Timers
 * are kept by position in the weapon list, so the fire loop starts them over when this changes
 * (a refit), and no timer carries over to another weapon (4.6.1 step 1 review).
 */
export function weaponFitKey(weapons: ReadonlyArray<{slot: number; def: {id: string}}>): string {
  return weapons.map((w) => `${w.slot}:${w.def.id}`).join(',');
}

export interface FireResult {
  /** Per weapon: whether the target was within its range this frame, so its timer ran. */
  inRange: boolean[];
  /** The Cap a ready weapon is waiting for when the Cap could not pay its shot, else null. */
  capNeeded: number | null;
}

/**
 * One frame of fire from every fitted weapon at one target `distanceKm` away.
 *
 * - A weapon with the target in range adds `dt` to its own timer; out of range its timer waits.
 * - A weapon in range whose timer has reached its cycle is ready. Ready weapons shoot in the
 *   order they became ready, the longest wait first, then slot order.
 * - A shot pays that weapon's Cap and restarts its timer, then `shoot(i)` applies it; it
 *   returns false when the target is gone (that shot killed it), and no weapon shoots after.
 * - A ready weapon the Cap cannot pay for holds the Cap: no weapon after it shoots this
 *   frame, so a Lance Driver fitted beside a Light Cannon still gets its shot (question 5).
 */
export function fireWeapons(state: FireState, weapons: readonly WeaponCycle[], distanceKm: number, dt: number, shoot: (i: number) => boolean): FireResult {
  // One timer per fitted weapon, in slot order; one the list doesn't have yet starts at 0.
  const timers = state.weaponTimers;
  timers.length = weapons.length;
  for (let i = 0; i < weapons.length; i++) timers[i] = timers[i] ?? 0;
  const inRange = weapons.map((w) => distanceKm <= w.rangeKm);
  weapons.forEach((_, i) => {
    if (inRange[i]) timers[i] += dt;
  });
  // How long past its cycle each ready weapon has waited: the longest wait shoots first.
  const overdue = (i: number) => timers[i] - weapons[i].cycleSec;
  const ready = weapons
    .map((_, i) => i)
    .filter((i) => inRange[i] && timers[i] >= weapons[i].cycleSec)
    .sort((a, b) => overdue(b) - overdue(a) || a - b);
  for (const i of ready) {
    const cap = weapons[i].capPerShot;
    if (state.capacitor < cap) return {inRange, capNeeded: cap};
    state.capacitor = Math.max(0, state.capacitor - cap);
    timers[i] = 0;
    if (!shoot(i)) break;
  }
  return {inRange, capNeeded: null};
}
