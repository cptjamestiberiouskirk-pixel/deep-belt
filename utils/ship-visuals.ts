import type {HullId} from '../content/hulls';
import type {ModuleId} from '../content/modules';
import {MODULES} from '../content/modules';
import type {Slots} from '../content/fitting';
import {isWeapon, layoutOf} from '../content/fitting';

export interface ShieldRipple {
  worldAngle: number;
  age: number;
  duration: number;
  strength: number;
}

/** One weapon turret's aim and firing effects. */
export interface TurretFx {
  angle: number;
  initialized: boolean;
  recoil: number;
  flashTimer: number;
  shotCount: number;
}

export interface ShipVisualState {
  /** One per weapon mount, in the hull's weapon-slot order (WEAPON 1, WEAPON 2; 4.6.1). */
  turrets: TurretFx[];
  turnInput: -1 | 0 | 1;
  shieldRipples: ShieldRipple[];
  boosterPhase: number;
}

export interface EngineNozzleDef {
  x: number;
  y: number;
  radius: number;
}

export interface HullMountProfile {
  engines: EngineNozzleDef[];
  /** One per weapon slot, in layout order: the Halberd has two. */
  weaponMounts: Array<{x: number; y: number}>;
  miningMount: {x: number; y: number};
  utilityMounts: Array<{x: number; y: number; side: -1 | 0 | 1}>;
  shieldRadii: {rx: number; ry: number};
}

export const HULL_MOUNT_PROFILES: Record<HullId, HullMountProfile> = {
  ferrier: {
    engines: [
      {x: -0.47, y: -0.35, radius: 2.3},
      {x: -0.47, y: -0.2, radius: 3.4},
      {x: -0.47, y: 0.2, radius: 3.4},
      {x: -0.47, y: 0.35, radius: 2.3},
    ],
    weaponMounts: [{x: -0.09, y: 0}],
    miningMount: {x: 0.06, y: 0},
    utilityMounts: [
      {x: -0.08, y: -0.44, side: -1},
      {x: -0.08, y: 0.44, side: 1},
    ],
    shieldRadii: {rx: 0.64, ry: 0.74},
  },
  tern: {
    engines: [
      {x: -0.47, y: -0.34, radius: 2.8},
      {x: -0.47, y: -0.17, radius: 3.3},
      {x: -0.47, y: 0.17, radius: 3.3},
      {x: -0.47, y: 0.34, radius: 2.8},
    ],
    weaponMounts: [{x: -0.14, y: 0}],
    miningMount: {x: -0.02, y: 0},
    utilityMounts: [
      {x: -0.04, y: -0.46, side: -1},
      {x: -0.04, y: 0.46, side: 1},
    ],
    shieldRadii: {rx: 0.65, ry: 0.76},
  },
  skirmisher: {
    engines: [
      {x: -0.46, y: -0.15, radius: 3.6},
      {x: -0.46, y: 0.15, radius: 3.6},
    ],
    weaponMounts: [{x: -0.06, y: 0}],
    miningMount: {x: 0.09, y: 0},
    utilityMounts: [
      {x: -0.1, y: -0.42, side: -1},
      {x: -0.1, y: 0.42, side: 1},
    ],
    shieldRadii: {rx: 0.64, ry: 0.72},
  },
  lattice: {
    engines: [
      {x: -0.46, y: -0.18, radius: 3.0},
      {x: -0.46, y: -0.06, radius: 3.2},
      {x: -0.46, y: 0.06, radius: 3.2},
      {x: -0.46, y: 0.18, radius: 3.0},
    ],
    weaponMounts: [{x: -0.05, y: 0}],
    miningMount: {x: 0.08, y: 0},
    utilityMounts: [
      {x: -0.05, y: -0.44, side: -1},
      {x: -0.05, y: 0.44, side: 1},
    ],
    shieldRadii: {rx: 0.63, ry: 0.72},
  },
  shade: {
    engines: [
      {x: -0.45, y: -0.13, radius: 3.2},
      {x: -0.45, y: 0.13, radius: 3.2},
    ],
    weaponMounts: [{x: -0.04, y: 0}],
    miningMount: {x: 0.11, y: 0},
    utilityMounts: [
      {x: -0.08, y: -0.4, side: -1},
      {x: -0.08, y: 0.4, side: 1},
    ],
    shieldRadii: {rx: 0.64, ry: 0.72},
  },
  gantry: {
    engines: [
      {x: -0.46, y: -0.28, radius: 3.0},
      {x: -0.46, y: -0.17, radius: 3.2},
      {x: -0.46, y: -0.07, radius: 3.2},
      {x: -0.46, y: 0.07, radius: 3.2},
      {x: -0.46, y: 0.17, radius: 3.2},
      {x: -0.46, y: 0.28, radius: 3.0},
    ],
    weaponMounts: [{x: -0.02, y: 0}],
    miningMount: {x: 0.14, y: 0},
    utilityMounts: [
      {x: -0.04, y: -0.45, side: -1},
      {x: -0.04, y: 0.45, side: 1},
      {x: -0.24, y: 0, side: 0},
    ],
    shieldRadii: {rx: 0.62, ry: 0.72},
  },
  // 4.6.1: the Skirmisher's frame recoloured; its two spine domes are the two weapon mounts.
  halberd: {
    engines: [
      {x: -0.46, y: -0.15, radius: 3.6},
      {x: -0.46, y: 0.15, radius: 3.6},
    ],
    weaponMounts: [
      {x: -0.06, y: 0},
      {x: 0.08, y: 0},
    ],
    miningMount: {x: 0.09, y: 0},
    utilityMounts: [
      {x: -0.1, y: -0.42, side: -1},
      {x: -0.1, y: 0.42, side: 1},
    ],
    shieldRadii: {rx: 0.64, ry: 0.72},
  },
};

/** A hull's drawn width before zoom: the Gantry 96, the Lattice Tender 80, every other hull 56. */
export function shipBaseWidth(hullId: string): number {
  return hullId === 'gantry' ? 96 : hullId === 'lattice' ? 80 : 56;
}

/** Drawn width over height for every hull. */
export const SHIP_ASPECT = 1.75;

/** The layout index of each weapon slot on this hull, in order: WEAPON 1, WEAPON 2. */
export function weaponSlotsOf(hullId: HullId): number[] {
  return layoutOf(hullId).flatMap((t, i) => (t === 'weapon' ? [i] : []));
}

/** Which mount (0 for WEAPON 1, 1 for WEAPON 2) a weapon slot uses. */
export function weaponMountIndex(hullId: HullId, slot: number): number {
  return Math.max(0, weaponSlotsOf(hullId).indexOf(slot));
}

function mountOf(hullId: HullId, index: number): {x: number; y: number} {
  const profile = HULL_MOUNT_PROFILES[hullId] || HULL_MOUNT_PROFILES.ferrier;
  return profile.weaponMounts[index] ?? profile.weaponMounts[0];
}

/** Where each weapon mount sits in the world, in weapon-slot order (one entry on a one-weapon hull). */
export function getWeaponMountWorldPositions(
  hullId: HullId,
  shipX: number,
  shipY: number,
  shipHeading: number,
  shipW: number,
  shipH: number,
): Array<{x: number; y: number}> {
  const cosH = Math.cos(shipHeading);
  const sinH = Math.sin(shipHeading);
  return Array.from({length: Math.max(1, weaponSlotsOf(hullId).length)}, (_, k) => {
    const m = mountOf(hullId, k);
    const lx = m.x * shipW;
    const ly = m.y * shipH;
    return {x: shipX + lx * cosH - ly * sinH, y: shipY + lx * sinH + ly * cosH};
  });
}

export const SPACE_ZOOM_MIN = 0.45;
export const SPACE_ZOOM_MAX = 6.0;
export const SPACE_ZOOM_DEFAULT = 1.0;

export function clampSpaceZoom(z: number): number {
  if (!Number.isFinite(z)) return SPACE_ZOOM_DEFAULT;
  return Math.max(SPACE_ZOOM_MIN, Math.min(SPACE_ZOOM_MAX, z));
}

export function screenToWorldPoint(
  screenX: number,
  screenY: number,
  canvasWidth: number,
  canvasHeight: number,
  camX: number,
  camY: number,
  effectiveZoom: number,
): {x: number; y: number} {
  const z = Math.max(0.05, effectiveZoom);
  return {
    x: (screenX - canvasWidth / 2) / z + camX,
    y: (screenY - canvasHeight / 2) / z + camY,
  };
}

function shortestAngleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createShipVisuals(): ShipVisualState {
  return {
    turrets: [],
    turnInput: 0,
    shieldRipples: [],
    boosterPhase: 0,
  };
}

/** The first fitted weapon, or null. */
export function getFittedWeaponId(fitted: Slots): ModuleId | null {
  return fitted.find(isWeapon) ?? null;
}

/** The weapon in each weapon slot, in order (null for an empty slot): one entry per mount. */
export function getFittedWeaponIds(hullId: HullId, fitted: Slots): Array<ModuleId | null> {
  return weaponSlotsOf(hullId).map((slot) => {
    const id = fitted[slot] ?? null;
    return isWeapon(id) ? id : null;
  });
}

export function getFittedUtilityIds(fitted: Slots): ModuleId[] {
  const out: ModuleId[] = [];
  for (const id of fitted) {
    if (id && MODULES[id]?.slot === 'utility') out.push(id);
  }
  return out;
}

function turretAt(state: ShipVisualState, k: number): TurretFx {
  return (state.turrets[k] ??= {angle: 0, initialized: false, recoil: 0, flashTimer: 0, shotCount: 0});
}

/** Recoil and muzzle flash on the turret of this mount (0 for WEAPON 1). */
export function triggerWeaponFireFx(state: ShipVisualState, mount = 0) {
  const t = turretAt(state, mount);
  t.recoil = 1.0;
  t.flashTimer = 0.16;
  t.shotCount += 1;
}

export function spawnShieldImpactRipple(
  state: ShipVisualState,
  worldHitAngle: number,
  damage = 12,
) {
  if (state.shieldRipples.length >= 8) state.shieldRipples.shift();
  state.shieldRipples.push({
    worldAngle: worldHitAngle,
    age: 0,
    duration: 0.52,
    strength: Math.max(0.45, Math.min(1.25, damage / 22)),
  });
}

export function updateShipVisuals(
  state: ShipVisualState,
  dt: number,
  shipHeading: number,
  hostileTargetPos: {x: number; y: number} | null,
  shipX: number,
  shipY: number,
  turnInput: -1 | 0 | 1,
  shieldBoosterActive: boolean,
  /** Each weapon mount's world position (getWeaponMountWorldPositions); default one at the ship. */
  mounts: Array<{x: number; y: number}> = [{x: shipX, y: shipY}],
) {
  state.turnInput = turnInput;
  // Each turret aims from its own mount, so a Halberd's two turrets converge on the target.
  mounts.forEach((m, k) => {
    const t = turretAt(state, k);
    const desired = hostileTargetPos ? Math.atan2(hostileTargetPos.y - m.y, hostileTargetPos.x - m.x) : shipHeading;
    if (!t.initialized) {
      t.angle = desired;
      t.initialized = true;
    } else {
      const delta = shortestAngleDelta(t.angle, desired);
      const step = 8.2 * dt;
      t.angle += Math.sign(delta) * Math.min(Math.abs(delta), step);
    }
    t.recoil = Math.max(0, t.recoil - dt * 5.5);
    t.flashTimer = Math.max(0, t.flashTimer - dt);
  });
  state.turrets.length = mounts.length;

  if (shieldBoosterActive) {
    state.boosterPhase = (state.boosterPhase + dt * 0.85) % 1;
  }

  for (let i = state.shieldRipples.length - 1; i >= 0; i--) {
    const r = state.shieldRipples[i];
    r.age += dt;
    if (r.age >= r.duration) {
      state.shieldRipples.splice(i, 1);
    }
  }
}

export function getWeaponTurretWorldPos(
  hullId: HullId,
  shipX: number,
  shipY: number,
  shipHeading: number,
  shipW: number,
  shipH: number,
  weaponAngle: number,
  weaponId: ModuleId | null,
  screenFactor: number,
  mount = 0,
): {baseX: number; baseY: number; muzzleX: number; muzzleY: number} {
  const m = mountOf(hullId, mount);
  const localX = m.x * shipW;
  const localY = m.y * shipH;
  const cosH = Math.cos(shipHeading);
  const sinH = Math.sin(shipHeading);
  const baseX = shipX + localX * cosH - localY * sinH;
  const baseY = shipY + localX * sinH + localY * cosH;
  const isLance = weaponId === 'lance_driver' || weaponId === 'lance_driver_ii';
  const barrelLen = (isLance ? 10.2 : 8.2) * screenFactor;
  return {
    baseX,
    baseY,
    muzzleX: baseX + Math.cos(weaponAngle) * barrelLen,
    muzzleY: baseY + Math.sin(weaponAngle) * barrelLen,
  };
}

function getZoomInkScale(screenFactor: number, effectiveZoom: number): number {
  return screenFactor / Math.max(0.75, Math.pow(Math.max(0.45, effectiveZoom), 0.82));
}

/** Draws multi-nozzle main engine flames, bow retro-puffs, and Newtonian A/D RCS yaw jets. */
export function drawShipPropulsion(
  ctx: CanvasRenderingContext2D,
  hullId: HullId,
  shipW: number,
  shipH: number,
  screenFactor: number,
  plumeScale: number,
  thrust: boolean,
  retroThrust: boolean,
  turnInput: -1 | 0 | 1,
  hasThrusterUpgrade: boolean,
  nowMs: number,
  effectiveZoom = 1,
) {
  const profile = HULL_MOUNT_PROFILES[hullId] || HULL_MOUNT_PROFILES.ferrier;
  const upgradeBoost = hasThrusterUpgrade ? 1.22 : 1.0;
  const coreColor = hasThrusterUpgrade ? '#4CC9F0' : '#2EC4B6';
  const inkScale = getZoomInkScale(screenFactor, effectiveZoom);

  // Ambient hot nozzle glow even at idle (looks crisp when zoomed in)
  ctx.save();
  for (const noz of profile.engines) {
    const nx = noz.x * shipW;
    const ny = noz.y * shipH;
    const r = noz.radius * screenFactor;
    ctx.fillStyle = thrust ? '#FFFDF5' : 'rgba(46, 196, 182, 0.42)';
    ctx.beginPath();
    ctx.ellipse(nx, ny, r * 0.48, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (thrust) {
    ctx.save();
    for (let i = 0; i < profile.engines.length; i++) {
      const noz = profile.engines[i];
      const nx = noz.x * shipW;
      const ny = noz.y * shipH;
      const r = noz.radius * screenFactor;
      const flicker = Math.sin(nowMs * 0.042 + i * 1.7) * 3.2;
      const flameLen = (15.5 + flicker) * screenFactor * plumeScale * upgradeBoost;

      // Outer cel-inked plasma cone
      ctx.fillStyle = coreColor;
      ctx.strokeStyle = '#0A0E1A';
      ctx.lineWidth = 1.6 * inkScale;
      ctx.beginPath();
      ctx.moveTo(nx, ny - r * 0.88);
      ctx.quadraticCurveTo(nx - flameLen * 0.55, ny - r * 0.38, nx - flameLen, ny);
      ctx.quadraticCurveTo(nx - flameLen * 0.55, ny + r * 0.38, nx, ny + r * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner white-hot shock diamond core
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.moveTo(nx - 0.8 * screenFactor, ny - r * 0.4);
      ctx.lineTo(nx - flameLen * 0.56, ny);
      ctx.lineTo(nx - 0.8 * screenFactor, ny + r * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (retroThrust) {
    ctx.save();
    ctx.fillStyle = '#4CC9F0';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.4 * inkScale;
    const puffLen = (8.8 + Math.sin(nowMs * 0.05) * 2.0) * screenFactor * plumeScale;
    for (const side of [-1, 1] as const) {
      const ny = side * shipH * 0.28;
      const bx = shipW * 0.37;
      ctx.beginPath();
      ctx.moveTo(bx, ny - 2.0 * screenFactor);
      ctx.lineTo(bx + puffLen, ny + side * 2.2 * screenFactor);
      ctx.lineTo(bx, ny + 2.0 * screenFactor);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Newtonian RCS attitude control puffs when yawing [A] (-1) or [D] (+1)
  if (turnInput !== 0) {
    ctx.save();
    const rcsLen = (5.4 + Math.sin(nowMs * 0.065) * 1.2) * screenFactor;
    ctx.fillStyle = 'rgba(224, 247, 250, 0.88)';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.15 * inkScale;
    // Clockwise (+1): bow port fires UP (-Y) and stern starboard fires DOWN (+Y)
    const bowSide = turnInput > 0 ? -1 : 1;
    const sternSide = -bowSide;
    const jets = [
      {x: shipW * 0.31, y: bowSide * shipH * 0.36, dirY: bowSide},
      {x: -shipW * 0.33, y: sternSide * shipH * 0.38, dirY: sternSide},
    ];
    for (const j of jets) {
      ctx.beginPath();
      ctx.moveTo(j.x - 1.4 * screenFactor, j.y);
      ctx.lineTo(j.x, j.y + j.dirY * rcsLen);
      ctx.lineTo(j.x + 1.4 * screenFactor, j.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Draws hull-integrated utility slot modules (cargo pods, bulk bunkers, composite armor, fire control, booster pods) + crafted hardpoints. */
export function drawShipFittedUtilityModules(
  ctx: CanvasRenderingContext2D,
  hullId: HullId,
  shipW: number,
  shipH: number,
  screenFactor: number,
  fitted: Slots,
  craftedHardpoints: Record<string, boolean>,
  nowMs: number,
  effectiveZoom = 1,
) {
  const profile = HULL_MOUNT_PROFILES[hullId] || HULL_MOUNT_PROFILES.ferrier;
  const utilities = getFittedUtilityIds(fitted);
  const inkScale = getZoomInkScale(screenFactor, effectiveZoom);

  // 1. Composite Armor cheek plates (drawn hugging forward hull shoulders)
  const hasArmor2 = utilities.includes('composite_armor_ii');
  const hasArmor1 = utilities.includes('composite_armor') || Boolean(craftedHardpoints.armor_plate);
  if (hasArmor1 || hasArmor2) {
    ctx.save();
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = hasArmor2 ? '#2B3346' : '#364156';
      ctx.strokeStyle = '#0A0E1A';
      ctx.lineWidth = 1.45 * inkScale;
      ctx.beginPath();
      ctx.moveTo(shipW * 0.3, side * shipH * 0.24);
      ctx.lineTo(shipW * 0.08, side * shipH * 0.42);
      ctx.lineTo(-shipW * 0.04, side * shipH * 0.38);
      ctx.lineTo(shipW * 0.18, side * shipH * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Reactive armor trim stripe
      ctx.strokeStyle = hasArmor2 ? '#FFB547' : '#F4A259';
      ctx.lineWidth = 1.2 * inkScale;
      ctx.beginPath();
      ctx.moveTo(shipW * 0.25, side * shipH * 0.26);
      ctx.lineTo(shipW * 0.09, side * shipH * 0.38);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Flank Cargo Pods (Expanded Hold I/II, Bulk Hold I/II, or crafted cargo_pod)
  const cargoMods = utilities.filter(
    (id) =>
      id === 'expanded_hold' ||
      id === 'expanded_hold_ii' ||
      id === 'bulk_hold' ||
      id === 'bulk_hold_ii',
  );
  if (cargoMods.length > 0 || craftedHardpoints.cargo_pod) {
    const isBulk = cargoMods.some((id) => id === 'bulk_hold' || id === 'bulk_hold_ii');
    const isTier2 = cargoMods.some((id) => id === 'expanded_hold_ii' || id === 'bulk_hold_ii');
    const podLen = (isBulk ? 0.32 : 0.25) * shipW;
    const podThick = (isBulk ? 0.15 : 0.11) * shipH;

    ctx.save();
    const sides: Array<-1 | 1> = cargoMods.length >= 2 || isBulk ? [-1, 1] : [1];
    for (const side of sides) {
      const mount = profile.utilityMounts.find((m) => m.side === side) || {x: -0.08, y: side * 0.44, side};
      const cx = mount.x * shipW;
      const cy = mount.y * shipH + side * podThick * 0.28;

      ctx.fillStyle = isBulk ? '#4A3B22' : '#263248';
      ctx.strokeStyle = '#0A0E1A';
      ctx.lineWidth = 1.5 * inkScale;
      ctx.beginPath();
      ctx.roundRect(cx - podLen / 2, cy - podThick / 2, podLen, podThick, 2.0 * screenFactor);
      ctx.fill();
      ctx.stroke();

      // Accent band (amber hazard stripe for Bulk Hold, teal strip for Expanded Hold)
      ctx.fillStyle = isBulk ? '#FFB547' : isTier2 ? '#4CC9F0' : '#2EC4B6';
      ctx.fillRect(cx - podLen * 0.34, cy - podThick * 0.16, podLen * 0.68, podThick * 0.32);
    }
    ctx.restore();
  }

  // 3. Fire Control Relay I/II or Crafted Sensor Array (prow/dorsal rotating telemetry dish)
  const hasRelay2 = utilities.includes('fire_control_ii');
  const hasRelay1 = utilities.includes('fire_control');
  if (hasRelay1 || hasRelay2 || craftedHardpoints.sensor) {
    ctx.save();
    const sx = craftedHardpoints.sensor && !hasRelay1 && !hasRelay2 ? shipW * 0.38 : -shipW * 0.25;
    const sy = -shipH * 0.24;
    const r = (hasRelay2 ? 2.7 : 2.3) * screenFactor;

    ctx.fillStyle = '#2B354B';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.35 * inkScale;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating cross-dipole antenna
    const spin = nowMs * 0.0028;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(spin);
    ctx.strokeStyle = hasRelay2 ? '#FF5A5F' : '#4CC9F0';
    ctx.lineWidth = 1.2 * inkScale;
    ctx.beginPath();
    ctx.moveTo(-r * 1.25, 0);
    ctx.lineTo(r * 1.25, 0);
    ctx.stroke();
    ctx.restore();

    // Blinking strobe pip
    const blink = 0.55 + 0.45 * Math.sin(nowMs * 0.009);
    ctx.fillStyle = hasRelay2 ? `rgba(255, 90, 95, ${blink})` : `rgba(76, 201, 240, ${blink})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 0.9 * screenFactor, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Shield Booster Emitter Node (dorsal rear flux capacitor ring)
  const hasBooster2 = utilities.includes('shield_booster_ii');
  const hasBooster1 = utilities.includes('shield_booster');
  if (hasBooster1 || hasBooster2) {
    ctx.save();
    const bx = -shipW * 0.26;
    const by = shipH * 0.22;
    const br = (hasBooster2 ? 2.6 : 2.2) * screenFactor;
    ctx.fillStyle = '#22364E';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.35 * inkScale;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hasBooster2 ? '#A8F9FF' : '#4CC9F0';
    ctx.beginPath();
    ctx.arc(bx, by, br * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Draws the dorsal slewing weapon turret (Light Cannon I/II or Lance Driver I/II) in ship-local space. */
export function drawShipWeaponTurret(
  ctx: CanvasRenderingContext2D,
  hullId: HullId,
  shipW: number,
  shipH: number,
  screenFactor: number,
  shipHeading: number,
  state: ShipVisualState,
  fitted: Slots,
  zoom: number,
) {
  getFittedWeaponIds(hullId, fitted).forEach((weaponId, k) => {
    const m = mountOf(hullId, k);
    const turret = state.turrets[k] ?? {angle: shipHeading, initialized: false, recoil: 0, flashTimer: 0, shotCount: 0};
    drawOneWeaponTurret(ctx, m.x * shipW, m.y * shipH, screenFactor, shipHeading, turret, weaponId, zoom);
  });
}

function drawOneWeaponTurret(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  screenFactor: number,
  shipHeading: number,
  turret: TurretFx,
  weaponId: ModuleId | null,
  zoom: number,
) {
  const inkScale = getZoomInkScale(screenFactor, zoom);

  if (!weaponId) {
    // Empty recessed weapon ring collar visible when zoomed in
    if (zoom >= 1.5) {
      ctx.save();
      ctx.translate(mx, my);
      ctx.fillStyle = '#232C40';
      ctx.strokeStyle = '#0A0E1A';
      ctx.lineWidth = 1.25 * inkScale;
      ctx.beginPath();
      ctx.arc(0, 0, 2.5 * screenFactor, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  const localAim = shortestAngleDelta(shipHeading, turret.angle);
  const isLance = weaponId === 'lance_driver' || weaponId === 'lance_driver_ii';
  const isTier2 = weaponId === 'light_cannon_ii' || weaponId === 'lance_driver_ii';
  const recoilPx = -2.2 * turret.recoil * screenFactor;

  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(localAim);

  // Sleek steel-slate gimbal collar sized to sit cleanly inside the dorsal spine
  const baseR = (isLance ? 3.3 : 2.9) * screenFactor;
  ctx.fillStyle = '#2D384F';
  ctx.strokeStyle = '#0A0E1A';
  ctx.lineWidth = 1.45 * inkScale;
  ctx.beginPath();
  ctx.arc(0, 0, baseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isLance) {
    // Twin-rail electromagnetic Lance Driver with glowing plasma coils between rails
    const railLen = (isTier2 ? 10.6 : 9.4) * screenFactor + recoilPx;
    const gapY = 1.3 * screenFactor;
    const railThick = 1.2 * screenFactor;

    // Glowing accelerator core channel
    ctx.fillStyle = isTier2 ? '#C77DFF' : '#4CC9F0';
    ctx.fillRect(0.9 * screenFactor, -gapY * 0.65, railLen * 0.84, gapY * 1.3);

    // Upper & lower armored electromagnetic rails
    ctx.fillStyle = '#435170';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.25 * inkScale;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.rect(0, side > 0 ? gapY * 0.5 : -gapY * 0.5 - railThick, railLen, railThick);
      ctx.fill();
      ctx.stroke();
    }

    // Tier trim & capacitor bands
    ctx.fillStyle = isTier2 ? '#FFB547' : '#2EC4B6';
    const coils = isTier2 ? 3 : 2;
    for (let c = 1; c <= coils; c++) {
      const cx = (railLen * c) / (coils + 1);
      ctx.fillRect(cx - 0.45 * screenFactor, -gapY - railThick * 0.55, 0.9 * screenFactor, (gapY + railThick * 0.55) * 2);
    }

    if (turret.flashTimer > 0) {
      const fAlpha = Math.min(1, turret.flashTimer / 0.16);
      ctx.fillStyle = `rgba(199, 125, 255, ${fAlpha * 0.9})`;
      ctx.beginPath();
      ctx.arc(railLen + 1.5 * screenFactor, 0, 3.0 * screenFactor * fAlpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(railLen + 1.1 * screenFactor, 0, 1.4 * screenFactor, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Dual-autocannon Light Cannon I / II with alternating barrel recoil
    const barrelLen = (isTier2 ? 8.4 : 7.2) * screenFactor;
    const barrelSep = 1.4 * screenFactor;
    const barrelW = 1.25 * screenFactor;
    const oddShot = turret.shotCount % 2 === 0 ? 1 : -1;

    ctx.fillStyle = '#435170';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.25 * inkScale;
    for (const side of [-1, 1] as const) {
      const bRecoil = side === oddShot ? recoilPx : recoilPx * 0.25;
      ctx.beginPath();
      ctx.rect(0.8 * screenFactor, side * barrelSep - barrelW / 2, barrelLen + bRecoil, barrelW);
      ctx.fill();
      ctx.stroke();
    }

    // Gunhouse armored hood
    ctx.fillStyle = isTier2 ? '#5A2E33' : '#36435E';
    ctx.beginPath();
    ctx.roundRect(-baseR * 0.55, -baseR * 0.72, baseR * 1.25, baseR * 1.44, 1.2 * screenFactor);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isTier2 ? '#FF5A5F' : '#FFB547';
    ctx.fillRect(-baseR * 0.2, -0.75 * screenFactor, baseR * 0.72, 1.5 * screenFactor);

    if (turret.flashTimer > 0) {
      const fAlpha = Math.min(1, turret.flashTimer / 0.16);
      const muzzleY = oddShot * barrelSep;
      ctx.fillStyle = `rgba(255, 209, 102, ${fAlpha * 0.95})`;
      ctx.beginPath();
      ctx.arc(barrelLen + 1.8 * screenFactor, muzzleY, 2.6 * screenFactor * fAlpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(barrelLen + 1.2 * screenFactor, muzzleY, 1.2 * screenFactor, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Draws the contoured elliptical Fresnel hex-lattice shield around the ship in ship-local coordinates. */
export function drawShipShieldEnvelope(
  ctx: CanvasRenderingContext2D,
  hullId: HullId,
  shipW: number,
  shipH: number,
  screenFactor: number,
  shipHeading: number,
  shieldPct: number,
  shieldBoosterActive: boolean,
  state: ShipVisualState,
  zoom: number,
  nowMs: number,
) {
  if (shieldPct <= 0 && !shieldBoosterActive && state.shieldRipples.length === 0) return;

  const profile = HULL_MOUNT_PROFILES[hullId] || HULL_MOUNT_PROFILES.ferrier;
  const rx = shipW * profile.shieldRadii.rx;
  const ry = shipH * profile.shieldRadii.ry;
  const shieldStroke = screenFactor / Math.max(0.75, Math.pow(Math.max(0.45, zoom), 0.86));

  const hasRipples = state.shieldRipples.length > 0;
  const showAmbientCloseZoom = zoom >= 2.0 && shieldPct > 0;
  if (!shieldBoosterActive && !hasRipples && !showAmbientCloseZoom) return;

  ctx.save();

  // Base Fresnel elliptical boundary
  const baseAlpha = shieldBoosterActive
    ? 0.34 + 0.10 * Math.sin(nowMs * 0.006)
    : hasRipples
      ? 0.26
      : Math.min(0.14, (zoom - 2.0) * 0.048) * (shieldPct / 100);

  if (baseAlpha > 0.01) {
    const grad = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.45, 0, 0, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(76, 201, 240, 0)');
    grad.addColorStop(0.78, `rgba(76, 201, 240, ${(baseAlpha * 0.22).toFixed(3)})`);
    grad.addColorStop(1, `rgba(76, 201, 240, ${(baseAlpha * 0.62).toFixed(3)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(168, 249, 255, ${Math.min(0.82, baseAlpha * 1.4).toFixed(3)})`;
    ctx.lineWidth = (shieldBoosterActive ? 1.8 : 1.25) * shieldStroke;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Hexagonal energy facets inside clipped shield ellipse when booster active, hit, or close zoom >= 2.6x
  if (shieldBoosterActive || hasRipples || zoom >= 2.6) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    const hexR = 5.2 * screenFactor;
    const stepX = hexR * 1.5;
    const stepY = hexR * Math.sqrt(3);
    const cols = Math.ceil((rx * 2) / stepX) + 1;
    const rows = Math.ceil((ry * 2) / stepY) + 1;

    ctx.lineWidth = 0.85 * shieldStroke;
    for (let cxIdx = -cols; cxIdx <= cols; cxIdx++) {
      for (let cyIdx = -rows; cyIdx <= rows; cyIdx++) {
        const hx = cxIdx * stepX;
        const hy = cyIdx * stepY + (Math.abs(cxIdx) % 2 === 1 ? stepY * 0.5 : 0);
        const normDist = Math.hypot(hx / rx, hy / ry);
        if (normDist > 1.06 || normDist < 0.36) continue;

        let cellAlpha = shieldBoosterActive ? 0.15 * normDist : zoom >= 2.6 ? 0.06 * normDist : 0;

        // Boost hex cell brightness near any active impact ripple!
        const cellAngle = Math.atan2(hy / ry, hx / rx);
        for (const rip of state.shieldRipples) {
          const localRipAng = shortestAngleDelta(shipHeading, rip.worldAngle);
          const angDiff = Math.abs(shortestAngleDelta(cellAngle, localRipAng));
          const u = rip.age / rip.duration;
          const waveFront = u * 1.35;
          const ringMatch = Math.max(0, 1 - Math.abs(angDiff - waveFront) / 0.45);
          cellAlpha += (1 - u) * rip.strength * ringMatch * 0.72 * normDist;
        }

        if (cellAlpha <= 0.025) continue;
        ctx.strokeStyle = `rgba(168, 249, 255, ${Math.min(0.9, cellAlpha).toFixed(3)})`;
        ctx.beginPath();
        for (let v = 0; v < 6; v++) {
          const va = (v * Math.PI) / 3;
          const vx = hx + Math.cos(va) * (hexR * 0.88);
          const vy = hy + Math.sin(va) * (hexR * 0.88);
          if (v === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Active Shield Booster sweeping recharge ring
  if (shieldBoosterActive) {
    const p = state.boosterPhase;
    const sweepRx = rx * (0.35 + 0.65 * p);
    const sweepRy = ry * (0.35 + 0.65 * p);
    ctx.strokeStyle = `rgba(255, 253, 245, ${((1 - p) * 0.62).toFixed(3)})`;
    ctx.lineWidth = 1.5 * shieldStroke;
    ctx.beginPath();
    ctx.ellipse(0, 0, sweepRx, sweepRy, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Directional bright impact arc on rim for each active hit ripple
  for (const rip of state.shieldRipples) {
    const u = rip.age / rip.duration;
    const fade = Math.pow(1 - u, 1.5);
    const localAng = shortestAngleDelta(shipHeading, rip.worldAngle);
    const spread = 0.28 + u * 0.65;

    ctx.strokeStyle = `rgba(255, 253, 245, ${(fade * 0.92).toFixed(3)})`;
    ctx.lineWidth = 2.2 * shieldStroke * fade;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, localAng - spread, localAng + spread);
    ctx.stroke();
  }

  ctx.restore();
}

/** Crisp counter-scaled tactical ship chevron when zoomed out (< 0.68x) so ships stay legible across wide space. */
export function drawTacticalZoomPip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  effectiveZoom: number,
  screenFactor: number,
  color: string,
) {
  if (effectiveZoom >= 0.68) return;
  const inv = screenFactor / Math.max(0.2, effectiveZoom);
  const alpha = Math.min(0.92, (0.68 - effectiveZoom) / 0.23);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = '#0A0E1A';
  ctx.lineWidth = 2.0 * inv;
  ctx.beginPath();
  ctx.moveTo(9 * inv, 0);
  ctx.lineTo(-6 * inv, -5.5 * inv);
  ctx.lineTo(-3.5 * inv, 0);
  ctx.lineTo(-6 * inv, 5.5 * inv);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
