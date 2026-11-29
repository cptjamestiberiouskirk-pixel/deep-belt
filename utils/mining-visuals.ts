export const MINING_PULSE_HZ = 1.25;

export interface OreTractorChunk {
  x: number;
  y: number;
  startX: number;
  startY: number;
  ctrlOffsetX: number;
  ctrlOffsetY: number;
  age: number;
  duration: number;
  size: number;
  rotation: number;
  spin: number;
  primaryColor: string;
  accentColor: string;
  facets: number;
}

export interface MiningVaporPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  radius: number;
  color: string;
}

export interface MiningVisualState {
  turretAngle: number;
  turretInitialized: boolean;
  lastPulseIndex: number;
  lastPulseSurge: number;
  lastCycleProgress: number;
  lastMismatch: boolean;
  activeBeam: boolean;
  activeAstId: string | null;
  vaporSpawnAccMs: number;
  collectionFlashUntilMs: number;
  chunks: OreTractorChunk[];
  vapors: MiningVaporPuff[];
}

export function createMiningVisuals(): MiningVisualState {
  return {
    turretAngle: 0,
    turretInitialized: false,
    lastPulseIndex: -1,
    lastPulseSurge: 0,
    lastCycleProgress: 0,
    lastMismatch: false,
    activeBeam: false,
    activeAstId: null,
    vaporSpawnAccMs: 0,
    collectionFlashUntilMs: 0,
    chunks: [],
    vapors: [],
  };
}

export function getOrePalette(astType: string): {primary: string; accent: string; vapor: string} {
  switch (astType) {
    case 'aurite':
      return {primary: '#F59E0B', accent: '#FDE68A', vapor: 'rgba(251, 191, 36, 0.34)'};
    case 'chromite':
      return {primary: '#4ADE80', accent: '#BBF7D0', vapor: 'rgba(134, 239, 172, 0.30)'};
    case 'pyrox':
      return {primary: '#F97316', accent: '#FED7AA', vapor: 'rgba(249, 115, 22, 0.36)'};
    case 'ore':
      return {primary: '#9B6BFF', accent: '#4FE3E8', vapor: 'rgba(155, 107, 255, 0.34)'};
    case 'prismite':
      return {primary: '#F72585', accent: '#4CC9F0', vapor: 'rgba(247, 37, 133, 0.36)'};
    case 'nimbus':
      return {primary: '#4CC9F0', accent: '#E0F7FA', vapor: 'rgba(76, 201, 240, 0.36)'};
    case 'radflux':
      return {primary: '#FFD166', accent: '#FFFDF5', vapor: 'rgba(255, 209, 102, 0.36)'};
    default:
      return {primary: '#2EC4B6', accent: '#A8F9FF', vapor: 'rgba(148, 163, 184, 0.30)'};
  }
}

/** Shared rhythmic industrial pulse clock used by both mining visuals and audio. */
export function getMiningPulse(nowMs: number, startMs: number, cycleSec = 10) {
  const rateScale = Math.max(1.0, Math.min(1.32, 10 / Math.max(5, cycleSec)));
  const pulseHz = MINING_PULSE_HZ * rateScale;
  const elapsedSec = Math.max(0, (nowMs - startMs) / 1000);
  const totalCycles = elapsedSec * pulseHz;
  const pulseIndex = Math.floor(totalCycles);
  const phase = totalCycles - pulseIndex;
  // Asymmetric industrial surge: brisk rise (0 -> 0.28), resonant power sustain, warm decay
  const rise = phase < 0.28 ? phase / 0.28 : Math.max(0, 1 - (phase - 0.28) / 0.72);
  const surge = Math.pow(Math.max(0, Math.min(1, rise)), 1.45);
  return {phase, surge, pulseIndex, pulseHz};
}

function shortestAngleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function getMiningTurretWorldPos(
  shipX: number,
  shipY: number,
  shipHeading: number,
  shipW: number,
  turretAngle: number,
  screenFactor: number,
  miningMountX = 0.06,
) {
  const mountOffset = shipW * miningMountX;
  const baseX = shipX + Math.cos(shipHeading) * mountOffset;
  const baseY = shipY + Math.sin(shipHeading) * mountOffset;
  const barrelLen = 8.4 * screenFactor;
  return {
    baseX,
    baseY,
    muzzleX: baseX + Math.cos(turretAngle) * barrelLen,
    muzzleY: baseY + Math.sin(turretAngle) * barrelLen,
  };
}

export function spawnYieldOreChunks(
  state: MiningVisualState,
  contactX: number,
  contactY: number,
  shipX: number,
  shipY: number,
  astType: string,
  count = 6,
) {
  const palette = getOrePalette(astType);
  const toShipAngle = Math.atan2(shipY - contactY, shipX - contactX);
  const perpAngle = toShipAngle + Math.PI / 2;

  for (let i = 0; i < count; i++) {
    if (state.chunks.length >= 28) break;
    const lane = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
    const lateral = (lane * 46 + (((i * 37) % 19) - 9) * 2.2);
    const popBack = -18 - ((i * 23) % 24);
    const ctrlOffsetX = Math.cos(perpAngle) * lateral + Math.cos(toShipAngle) * popBack;
    const ctrlOffsetY = Math.sin(perpAngle) * lateral + Math.sin(toShipAngle) * popBack;

    state.chunks.push({
      x: contactX,
      y: contactY,
      startX: contactX,
      startY: contactY,
      ctrlOffsetX,
      ctrlOffsetY,
      age: 0,
      duration: 0.68 + (i % 4) * 0.08,
      size: 5.2 + (i % 3) * 1.4,
      rotation: (i * 1.1) % (Math.PI * 2),
      spin: (i % 2 === 0 ? 1 : -1) * (2.6 + (i % 3) * 0.9),
      primaryColor: palette.primary,
      accentColor: palette.accent,
      facets: 5 + (i % 2),
    });
  }
}

export function spawnPulseOreChip(
  state: MiningVisualState,
  contactX: number,
  contactY: number,
  shipX: number,
  shipY: number,
  astType: string,
  seed: number,
) {
  if (state.chunks.length >= 28) return;
  const palette = getOrePalette(astType);
  const toShipAngle = Math.atan2(shipY - contactY, shipX - contactX);
  const perpAngle = toShipAngle + Math.PI / 2;
  const sign = seed % 2 === 0 ? 1 : -1;
  const lateral = sign * (22 + ((seed * 17) % 26));

  state.chunks.push({
    x: contactX,
    y: contactY,
    startX: contactX,
    startY: contactY,
    ctrlOffsetX: Math.cos(perpAngle) * lateral - Math.cos(toShipAngle) * 14,
    ctrlOffsetY: Math.sin(perpAngle) * lateral - Math.sin(toShipAngle) * 14,
    age: 0,
    duration: 0.76,
    size: 3.8 + (seed % 2) * 0.9,
    rotation: (seed * 0.85) % (Math.PI * 2),
    spin: sign * 3.4,
    primaryColor: palette.primary,
    accentColor: palette.accent,
    facets: 5,
  });
}

export function updateMiningVisuals(
  state: MiningVisualState,
  dt: number,
  shipX: number,
  shipY: number,
  shipHeading: number,
  targetWorldPos: {x: number; y: number} | null,
) {
  const desiredAngle = targetWorldPos
    ? Math.atan2(targetWorldPos.y - shipY, targetWorldPos.x - shipX)
    : shipHeading;

  if (!state.turretInitialized) {
    state.turretAngle = desiredAngle;
    state.turretInitialized = true;
  } else {
    const delta = shortestAngleDelta(state.turretAngle, desiredAngle);
    const maxStep = 6.5 * dt;
    state.turretAngle += Math.sign(delta) * Math.min(Math.abs(delta), maxStep);
  }

  // Advance tractoring ore fragments along quadratic Bezier curve into ship's cargo scoop
  for (let i = state.chunks.length - 1; i >= 0; i--) {
    const c = state.chunks[i];
    c.age += dt;
    const u = Math.min(1, c.age / c.duration);
    if (u >= 1) {
      state.chunks.splice(i, 1);
      state.collectionFlashUntilMs = performance.now() + 140;
      continue;
    }
    const ease = u * u * (3 - 2 * u);
    const midX = (c.startX + shipX) * 0.5 + c.ctrlOffsetX;
    const midY = (c.startY + shipY) * 0.5 + c.ctrlOffsetY;
    const inv = 1 - ease;
    c.x = inv * inv * c.startX + 2 * inv * ease * midX + ease * ease * shipX;
    c.y = inv * inv * c.startY + 2 * inv * ease * midY + ease * ease * shipY;
    c.rotation += c.spin * dt;
  }

  // Advance mineral vapor puffs
  for (let i = state.vapors.length - 1; i >= 0; i--) {
    const v = state.vapors[i];
    v.age += dt;
    if (v.age >= v.maxAge) {
      state.vapors.splice(i, 1);
      continue;
    }
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.vx *= 0.96;
    v.vy *= 0.96;
    v.radius += 9 * dt;
  }
}

/** Progressive cel-ink excavation scars, glowing exposed mineral seams, and fracture rubble as an asteroid depletes. */
export function drawAsteroidMiningWear(
  ctx: CanvasRenderingContext2D,
  currentRadius: number,
  reserveFrac: number,
  strainPct: number,
  astType: string,
  screenFactor: number,
) {
  const clampedReserve = Math.max(0, Math.min(1, reserveFrac));
  const wear = 1 - clampedReserve;
  if (wear < 0.10 && strainPct < 10) return;

  const palette = getOrePalette(astType);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Stage 1 (< 90% reserve): Cel-ink laser kerf scars & exposed inner mineral seam
  if (wear >= 0.10) {
    const stage1Alpha = Math.min(1, (wear - 0.10) / 0.25);
    ctx.globalAlpha = 0.85 * stage1Alpha;
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 3.2 * screenFactor;
    ctx.beginPath();
    ctx.moveTo(-currentRadius * 0.46, -currentRadius * 0.18);
    ctx.lineTo(-currentRadius * 0.08, -currentRadius * 0.04);
    ctx.lineTo(currentRadius * 0.34, -currentRadius * 0.24);
    ctx.stroke();

    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 1.6 * screenFactor;
    ctx.beginPath();
    ctx.moveTo(-currentRadius * 0.40, -currentRadius * 0.16);
    ctx.lineTo(-currentRadius * 0.08, -currentRadius * 0.04);
    ctx.lineTo(currentRadius * 0.28, -currentRadius * 0.21);
    ctx.stroke();
  }

  // Stage 2 (< 58% reserve): Deep branching fracture fissures + excavated pit crater
  if (wear >= 0.42) {
    const stage2Alpha = Math.min(1, (wear - 0.42) / 0.22);
    ctx.globalAlpha = 0.92 * stage2Alpha;

    // Dark excavated pit pocket
    ctx.fillStyle = '#0A0E1A';
    ctx.beginPath();
    ctx.ellipse(currentRadius * 0.14, currentRadius * 0.16, currentRadius * 0.20, currentRadius * 0.13, 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.primary;
    ctx.globalAlpha = 0.55 * stage2Alpha;
    ctx.beginPath();
    ctx.ellipse(currentRadius * 0.14, currentRadius * 0.16, currentRadius * 0.11, currentRadius * 0.06, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Branching cel-ink fissure network
    ctx.globalAlpha = 0.92 * stage2Alpha;
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 3.4 * screenFactor;
    ctx.beginPath();
    ctx.moveTo(-currentRadius * 0.08, -currentRadius * 0.04);
    ctx.lineTo(currentRadius * 0.14, currentRadius * 0.16);
    ctx.lineTo(currentRadius * 0.48, currentRadius * 0.30);
    ctx.moveTo(currentRadius * 0.14, currentRadius * 0.16);
    ctx.lineTo(-currentRadius * 0.24, currentRadius * 0.44);
    ctx.stroke();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.5 * screenFactor;
    ctx.beginPath();
    ctx.moveTo(-currentRadius * 0.06, -currentRadius * 0.02);
    ctx.lineTo(currentRadius * 0.14, currentRadius * 0.16);
    ctx.lineTo(currentRadius * 0.42, currentRadius * 0.27);
    ctx.stroke();
  }

  // Stage 3 (< 30% reserve): Split-plate core glow + orbiting fracture rubble
  if (wear >= 0.70) {
    const stage3Alpha = Math.min(1, (wear - 0.70) / 0.20);
    ctx.globalAlpha = 0.85 * stage3Alpha;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.2 * screenFactor;
    ctx.beginPath();
    ctx.moveTo(-currentRadius * 0.54, currentRadius * 0.12);
    ctx.lineTo(-currentRadius * 0.08, -currentRadius * 0.04);
    ctx.lineTo(currentRadius * 0.06, -currentRadius * 0.52);
    ctx.stroke();

    // Detached micro-rubble chunks hovering near rim
    for (let k = 0; k < 4; k++) {
      const ang = k * 1.57 + 0.4;
      const dist = currentRadius * (1.08 + (k % 2) * 0.06);
      const rx = Math.cos(ang) * dist;
      const ry = Math.sin(ang) * dist;
      const rr = (3.4 + (k % 2) * 1.4) * screenFactor;
      ctx.fillStyle = '#2A2F3D';
      ctx.strokeStyle = '#0A0E1A';
      ctx.lineWidth = 1.8 * screenFactor;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Thermal resonance strain cracks when mistuned laser heats the rock
  if (strainPct >= 10) {
    const strainAlpha = Math.min(0.95, strainPct / 95);
    ctx.globalAlpha = strainAlpha;
    ctx.strokeStyle = strainPct > 65 ? '#FF5A5F' : '#FFB547';
    ctx.lineWidth = (1.8 + (strainPct / 100) * 2.2) * screenFactor;
    ctx.beginPath();
    ctx.moveTo(-currentRadius * 0.38, -currentRadius * 0.32);
    ctx.lineTo(0, 0);
    ctx.lineTo(currentRadius * 0.42, -currentRadius * 0.12);
    ctx.moveTo(0, 0);
    ctx.lineTo(-currentRadius * 0.16, currentRadius * 0.44);
    ctx.stroke();
  }

  ctx.restore();
}

export interface DrawMiningBeamParams {
  nowMs: number;
  startMs: number;
  cycleProgress: number;
  cycleSec: number;
  fadeOpacity: number;
  growthProgress: number;
  muzzleX: number;
  muzzleY: number;
  fullTargetX: number;
  fullTargetY: number;
  rockCenterX: number;
  rockCenterY: number;
  rockRadius: number;
  astType: string;
  laserFreq: 1 | 2 | 3;
  rockFreq: 1 | 2 | 3;
  strainPct: number;
  screenFactor: number;
  effectiveZoom?: number;
  glowCanvas: HTMLCanvasElement;
  state: MiningVisualState;
  shipX: number;
  shipY: number;
}

/** Draws the rhythmic pulsing industrial mining beam, traveling pulse rings, mistuned plasma arcs, and molten surface cut. */
export function drawMiningBeamAndCut(ctx: CanvasRenderingContext2D, params: DrawMiningBeamParams) {
  const {
    nowMs,
    startMs,
    cycleProgress,
    cycleSec,
    fadeOpacity,
    growthProgress,
    muzzleX,
    muzzleY,
    fullTargetX,
    fullTargetY,
    rockCenterX,
    rockCenterY,
    rockRadius,
    astType,
    laserFreq,
    rockFreq,
    strainPct,
    screenFactor,
    effectiveZoom = 1,
    glowCanvas,
    state,
    shipX,
    shipY,
  } = params;

  const inkScale = screenFactor / Math.max(0.75, Math.pow(Math.max(0.45, effectiveZoom), 0.82));

  const pulse = getMiningPulse(nowMs, startMs, cycleSec);
  const isMismatched = laserFreq !== rockFreq;
  state.lastPulseSurge = pulse.surge;
  state.lastCycleProgress = cycleProgress;
  state.lastMismatch = isMismatched;
  state.activeBeam = fadeOpacity > 0.05;

  // Spawn an ore chip tractoring back to ship on every other pulse crest while tuned & cutting
  if (
    fadeOpacity > 0.8 &&
    growthProgress >= 0.98 &&
    pulse.pulseIndex > state.lastPulseIndex &&
    pulse.pulseIndex > 0
  ) {
    state.lastPulseIndex = pulse.pulseIndex;
    if (!isMismatched || pulse.pulseIndex % 2 === 0) {
      spawnPulseOreChip(state, fullTargetX, fullTargetY, shipX, shipY, astType, pulse.pulseIndex);
    }
    // Emit a soft mineral vapor puff from the molten kerf on each pulse
    if (state.vapors.length < 18) {
      const palette = getOrePalette(astType);
      const normalAngle = Math.atan2(fullTargetY - rockCenterY, fullTargetX - rockCenterX);
      const spread = normalAngle + (((pulse.pulseIndex * 29) % 13) - 6) * 0.12;
      const spd = 18 + (pulse.pulseIndex % 4) * 6;
      state.vapors.push({
        x: fullTargetX,
        y: fullTargetY,
        vx: Math.cos(spread) * spd,
        vy: Math.sin(spread) * spd,
        age: 0,
        maxAge: 0.95,
        radius: 5 * screenFactor,
        color: palette.vapor,
      });
    }
  }

  const endX = muzzleX + (fullTargetX - muzzleX) * growthProgress;
  const endY = muzzleY + (fullTargetY - muzzleY) * growthProgress;
  const beamDx = endX - muzzleX;
  const beamDy = endY - muzzleY;
  const beamLen = Math.hypot(beamDx, beamDy);
  const beamAngle = Math.atan2(beamDy, beamDx);
  const perpAngle = beamAngle + Math.PI / 2;

  const beamColor = laserFreq === 1 ? '#FFB547' : laserFreq === 3 ? '#B48CFF' : '#2EC4B6';

  // 1. Mineral vapor plume drifting off the cut (drawn before additive beam)
  if (state.vapors.length > 0) {
    ctx.save();
    for (const v of state.vapors) {
      const lifeFrac = 1 - v.age / v.maxAge;
      ctx.globalAlpha = Math.max(0, lifeFrac * 0.65);
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // 2. Outer electromagnetic sheath swelling rhythmically on each 1.25 Hz pulse
  const sheathWidth = (13 + 7.5 * pulse.surge + 2.5 * cycleProgress) * screenFactor;
  const sheathAlpha = (0.30 + 0.28 * pulse.surge) * fadeOpacity;
  ctx.strokeStyle = isMismatched ? '#FF7A45' : beamColor;
  ctx.globalAlpha = Math.max(0, Math.min(1, sheathAlpha));
  ctx.lineWidth = sheathWidth;
  ctx.beginPath();
  ctx.moveTo(muzzleX, muzzleY);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // 3. Secondary harmonic carrier ribbon
  ctx.strokeStyle = beamColor;
  ctx.globalAlpha = Math.max(0, Math.min(1, (0.52 + 0.32 * pulse.surge) * fadeOpacity));
  ctx.lineWidth = (5.5 + 3.0 * pulse.surge) * screenFactor;
  ctx.setLineDash([22 * screenFactor, 26 * screenFactor]);
  ctx.lineDashOffset = -((nowMs * 0.42) % (48 * screenFactor));
  ctx.beginPath();
  ctx.moveTo(muzzleX, muzzleY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 4. White-hot collimated laser core
  const jitterAmp = (isMismatched ? 2.4 : 0.75) * screenFactor;
  const jitter = Math.sin(nowMs * 0.055) * jitterAmp;
  ctx.strokeStyle = '#FFFDF5';
  ctx.globalAlpha = Math.max(0, Math.min(1, (0.78 + 0.22 * pulse.surge) * fadeOpacity));
  ctx.lineWidth = (2.4 + 1.8 * pulse.surge) * screenFactor;
  ctx.beginPath();
  ctx.moveTo(muzzleX, muzzleY);
  ctx.lineTo(endX + Math.cos(perpAngle) * jitter, endY + Math.sin(perpAngle) * jitter);
  ctx.stroke();

  // 5. Rhythmic energy pulse rings traveling down the beam from emitter to rock
  if (beamLen > 24 * screenFactor && growthProgress > 0.5) {
    const packetCount = 3;
    for (let k = 0; k < packetCount; k++) {
      const t = (pulse.phase + k / packetCount) % 1;
      const px = muzzleX + beamDx * t;
      const py = muzzleY + beamDy * t;
      const env = Math.sin(t * Math.PI);
      const ringRx = (3.5 + 3.0 * pulse.surge) * screenFactor;
      const ringRy = (8.5 + 5.0 * env + 3.5 * pulse.surge) * screenFactor;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(beamAngle);
      ctx.globalAlpha = Math.max(0, Math.min(1, (0.45 + 0.45 * env) * fadeOpacity));
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 1.6 * inkScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, ringRx, ringRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = beamColor;
      ctx.globalAlpha = Math.max(0, Math.min(1, 0.55 * env * fadeOpacity));
      ctx.beginPath();
      ctx.ellipse(0, 0, ringRx * 1.8, ringRy * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 6. Mistuned erratic plasma arcing & surface deflection sparks when laserFreq !== rockFreq
  if (isMismatched && beamLen > 16 * screenFactor) {
    const segments = 7;
    ctx.strokeStyle = strainPct > 55 ? '#FF5A5F' : '#FFB547';
    ctx.lineWidth = 2.0 * screenFactor;
    ctx.globalAlpha = Math.max(0, Math.min(1, 0.85 * fadeOpacity));
    ctx.beginPath();
    ctx.moveTo(muzzleX, muzzleY);
    for (let s = 1; s < segments; s++) {
      const f = s / segments;
      const wave = Math.sin(nowMs * 0.038 + s * 2.3) * (7.5 + 4.5 * Math.cos(nowMs * 0.021 + s)) * screenFactor;
      ctx.lineTo(
        muzzleX + beamDx * f + Math.cos(perpAngle) * wave,
        muzzleY + beamDy * f + Math.sin(perpAngle) * wave,
      );
    }
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Deflected plasma whiskers splashing off rock face
    if (growthProgress > 0.85) {
      const normalAngle = Math.atan2(fullTargetY - rockCenterY, fullTargetX - rockCenterX);
      for (const side of [-1, 1]) {
        const deflectAng = normalAngle + side * (0.75 + 0.25 * Math.sin(nowMs * 0.03 + side));
        const whipLen = (16 + 10 * pulse.surge) * screenFactor;
        ctx.strokeStyle = '#FF5A5F';
        ctx.lineWidth = 1.8 * screenFactor;
        ctx.beginPath();
        ctx.moveTo(fullTargetX, fullTargetY);
        ctx.lineTo(
          fullTargetX + Math.cos(deflectAng) * whipLen,
          fullTargetY + Math.sin(deflectAng) * whipLen,
        );
        ctx.stroke();
      }
    }
  }

  // 7. Muzzle flare + glowing molten slag cavity & branching thermal cracks on the asteroid face
  const muzzleFlareSize = (24 + 10 * pulse.surge) * screenFactor;
  ctx.globalAlpha = Math.max(0, Math.min(1, 0.9 * fadeOpacity));
  ctx.drawImage(glowCanvas, muzzleX - muzzleFlareSize / 2, muzzleY - muzzleFlareSize / 2, muzzleFlareSize, muzzleFlareSize);

  if (growthProgress > 0.8) {
    const heatScale = 0.75 + 0.55 * cycleProgress + 0.28 * pulse.surge;
    const impactSize = 42 * heatScale * screenFactor;
    ctx.globalAlpha = Math.max(0, Math.min(1, 0.92 * fadeOpacity));
    ctx.drawImage(glowCanvas, fullTargetX - impactSize / 2, fullTargetY - impactSize / 2, impactSize, impactSize);

    // Branching glowing thermal cracks creeping inward from the laser cut across the asteroid surface
    const inwardAngle = Math.atan2(rockCenterY - fullTargetY, rockCenterX - fullTargetX);
    const crackReach = Math.min(rockRadius * 0.58, (12 + 22 * cycleProgress + 6 * pulse.surge) * screenFactor);
    const crackColor = isMismatched ? '#FF5A5F' : cycleProgress > 0.65 ? '#FFB547' : beamColor;

    ctx.strokeStyle = crackColor;
    ctx.lineWidth = (2.2 + 1.2 * pulse.surge) * screenFactor;
    ctx.globalAlpha = Math.max(0, Math.min(1, (0.65 + 0.30 * cycleProgress) * fadeOpacity));
    for (let b = -1; b <= 1; b++) {
      const branchAng = inwardAngle + b * 0.52 + Math.sin(b * 1.9 + 0.4) * 0.12;
      const midDist = crackReach * (b === 0 ? 0.58 : 0.45);
      const endDist = crackReach * (b === 0 ? 1.0 : 0.78);
      const bend = b === 0 ? 0.18 : -b * 0.24;
      const mx = fullTargetX + Math.cos(branchAng) * midDist;
      const my = fullTargetY + Math.sin(branchAng) * midDist;
      ctx.beginPath();
      ctx.moveTo(fullTargetX, fullTargetY);
      ctx.lineTo(mx, my);
      ctx.lineTo(
        mx + Math.cos(branchAng + bend) * (endDist - midDist),
        my + Math.sin(branchAng + bend) * (endDist - midDist),
      );
      ctx.stroke();
    }

    // Molten white-gold slag core at exact cut point
    const tangentAngle = inwardAngle + Math.PI / 2;
    const kerfRadius = (4.5 + 3.5 * cycleProgress + 2.0 * pulse.surge) * screenFactor;
    ctx.fillStyle = '#FF7A45';
    ctx.globalAlpha = Math.max(0, Math.min(1, 0.88 * fadeOpacity));
    ctx.beginPath();
    ctx.ellipse(fullTargetX, fullTargetY, kerfRadius * 1.45, kerfRadius * 0.85, tangentAngle, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFDF5';
    ctx.globalAlpha = Math.max(0, Math.min(1, 0.96 * fadeOpacity));
    ctx.beginPath();
    ctx.ellipse(fullTargetX, fullTargetY, kerfRadius * 0.75, kerfRadius * 0.45, tangentAngle, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Draws tractor-beam tether threads and cel-shaded crystalline ore fragments curving into the ship's hold. */
export function drawTractorOreChunks(
  ctx: CanvasRenderingContext2D,
  state: MiningVisualState,
  shipX: number,
  shipY: number,
  screenFactor: number,
  effectiveZoom = 1,
) {
  const nowMs = performance.now();
  if (state.chunks.length === 0 && nowMs >= state.collectionFlashUntilMs) return;
  const inkScale = screenFactor / Math.max(0.75, Math.pow(Math.max(0.45, effectiveZoom), 0.82));

  ctx.save();

  // Soft cyan tractor tether threads pulling ore chunks toward cargo scoop
  if (state.chunks.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const c of state.chunks) {
      const u = Math.min(1, c.age / c.duration);
      ctx.strokeStyle = '#2EC4B6';
      ctx.globalAlpha = 0.24 * Math.sin(u * Math.PI);
      ctx.lineWidth = 1.4 * inkScale;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(shipX, shipY);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Cel-shaded polygonal ore crystals
  for (const c of state.chunks) {
    const u = Math.min(1, c.age / c.duration);
    const scale = (u > 0.82 ? 1 - (u - 0.82) / 0.18 * 0.45 : 1) * screenFactor;
    const r = c.size * scale;

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rotation);

    ctx.fillStyle = c.primaryColor;
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.65 * inkScale;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let v = 0; v < c.facets; v++) {
      const ang = (v / c.facets) * Math.PI * 2;
      const rad = r * (v % 2 === 0 ? 1.0 : 0.76);
      const vx = Math.cos(ang) * rad;
      const vy = Math.sin(ang) * rad;
      if (v === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular crystal facet glint
    ctx.fillStyle = c.accentColor;
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.22, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Subtle cargo-scoop capture ring when chunks arrive
  if (nowMs < state.collectionFlashUntilMs) {
    const rem = (state.collectionFlashUntilMs - nowMs) / 140;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#4CC9F0';
    ctx.globalAlpha = rem * 0.65;
    ctx.lineWidth = 1.8 * inkScale;
    ctx.beginPath();
    ctx.arc(shipX, shipY, (10 + (1 - rem) * 12) * screenFactor, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/** Draws the hull-mounted rotating industrial mining turret (MK1/MK2/MK3 + socketed Lens crystal core) in ship-local coordinates. */
export function drawShipMiningTurret(
  ctx: CanvasRenderingContext2D,
  shipW: number,
  screenFactor: number,
  shipHeading: number,
  state: MiningVisualState,
  minerTier: number,
  laserFreq: 1 | 2 | 3,
  isMining: boolean,
  fittedLens: 'silicateLens' | 'metallicLens' | 'exoticLens' | null = null,
  effectiveZoom = 1,
  miningMountX = 0.06,
) {
  const localAim = shortestAngleDelta(shipHeading, state.turretAngle);
  const freqColor = laserFreq === 1 ? '#FFB547' : laserFreq === 3 ? '#B48CFF' : '#2EC4B6';
  const trimColor = minerTier >= 3 ? '#B48CFF' : minerTier === 2 ? '#FFB547' : '#2EC4B6';
  const inkScale = screenFactor / Math.max(0.75, Math.pow(Math.max(0.45, effectiveZoom), 0.82));
  const socketedCrystalColor =
    fittedLens === 'silicateLens'
      ? '#38BDF8'
      : fittedLens === 'metallicLens'
        ? '#F59E0B'
        : fittedLens === 'exoticLens'
          ? '#F72585'
          : null;

  ctx.save();
  ctx.translate(shipW * miningMountX, 0);
  ctx.rotate(localAim);

  // Sleek steel-slate gimbal collar matching hull bevels
  const baseR = (minerTier >= 3 ? 3.5 : minerTier === 2 ? 3.2 : 2.9) * screenFactor;
  ctx.fillStyle = '#2D384F';
  ctx.strokeStyle = '#0A0E1A';
  ctx.lineWidth = 1.45 * inkScale;
  ctx.beginPath();
  ctx.arc(0, 0, baseR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const recoil = isMining ? -1.1 * state.lastPulseSurge * screenFactor : 0;
  const barrelLen = (minerTier >= 3 ? 8.8 : minerTier === 2 ? 7.8 : 6.8) * screenFactor + recoil;

  if (minerTier >= 3) {
    // MK3 Heavy Tri-Aperture Resonance Rig (outer stabilizer prongs + central prism barrel)
    ctx.fillStyle = '#36435E';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.25 * inkScale;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.rect(0.6 * screenFactor, side * 2.2 * screenFactor - 0.8 * screenFactor, barrelLen * 0.92, 1.6 * screenFactor);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#435170';
    ctx.beginPath();
    ctx.rect(0, -1.45 * screenFactor, barrelLen, 2.9 * screenFactor);
    ctx.fill();
    ctx.stroke();
  } else if (minerTier === 2) {
    // MK2 Twin-Emitter Industrial Yoke
    ctx.fillStyle = '#435170';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.25 * inkScale;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.rect(0, side * 1.3 * screenFactor - 0.95 * screenFactor, barrelLen, 1.9 * screenFactor);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // MK1 Standard Single Industrial Cutter
    ctx.fillStyle = '#435170';
    ctx.strokeStyle = '#0A0E1A';
    ctx.lineWidth = 1.3 * inkScale;
    ctx.beginPath();
    ctx.rect(0, -1.65 * screenFactor, barrelLen, 3.3 * screenFactor);
    ctx.fill();
    ctx.stroke();
  }

  // Tier accent stripe along turret housing
  ctx.fillStyle = trimColor;
  ctx.fillRect(1.2 * screenFactor, -0.75 * screenFactor, barrelLen * 0.56, 1.5 * screenFactor);

  // Visible Socketed Lens Crystal Chamber on top of turret housing!
  ctx.save();
  const crystalR = 1.8 * screenFactor;
  ctx.fillStyle = socketedCrystalColor || '#151E30';
  ctx.strokeStyle = '#0A0E1A';
  ctx.lineWidth = 1.05 * inkScale;
  ctx.beginPath();
  ctx.moveTo(crystalR * 1.15, 0);
  ctx.lineTo(0, -crystalR * 0.85);
  ctx.lineTo(-crystalR * 1.15, 0);
  ctx.lineTo(0, crystalR * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (socketedCrystalColor) {
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.arc(0.25 * screenFactor, -0.25 * screenFactor, 0.55 * screenFactor, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Glowing focusing lens aperture at muzzle
  const lensR = (isMining ? 1.8 + 0.65 * state.lastPulseSurge : 1.35) * screenFactor;
  ctx.fillStyle = isMining ? '#FFFDF5' : socketedCrystalColor || freqColor;
  ctx.beginPath();
  ctx.arc(barrelLen, 0, lensR, 0, Math.PI * 2);
  ctx.fill();

  if (isMining) {
    ctx.strokeStyle = freqColor;
    ctx.lineWidth = 1.3 * inkScale;
    ctx.beginPath();
    ctx.arc(barrelLen, 0, lensR + 0.9 * screenFactor, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
