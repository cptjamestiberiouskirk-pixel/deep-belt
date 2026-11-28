export interface WarpVisualState {
  heading: number;
  distance: number;
  intensity: number;
  alignProgress: number;
  spoolTotal: number;
  entryAt: number;
  exitAt: number;
  exitIntensity: number;
}

export function createWarpVisuals(spoolTotal = 3.0): WarpVisualState {
  return {
    heading: 0,
    distance: 0,
    intensity: 0,
    alignProgress: 0,
    spoolTotal,
    entryAt: 0,
    exitAt: 0,
    exitIntensity: 0,
  };
}

const stars = Array.from({length: 120}, (_, index) => ({
  phase: ((index * 41) % 113) / 113,
  lane: (((index * 73) % 109) - 54) / 54,
  depth: index % 3,
  tint: index % 5,
}));

/** Screen-space warp tunnel, star ribbons, alignment vector chevrons, and entry/exit flashes. */
export function drawWarpFlow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: WarpVisualState,
) {
  const {heading, distance, intensity, alignProgress, entryAt, exitAt} = state;
  const activeField = Math.max(intensity, alignProgress * 0.42);
  if (activeField < 0.01) return;

  const now = performance.now();
  const span = Math.hypot(width, height);
  const pathLength = span + 280;

  ctx.save();

  // 1. Deep subspace darkening + peripheral cyan/indigo warp tunnel sheath
  ctx.fillStyle = '#060B1A';
  ctx.globalAlpha = Math.min(0.72, 0.56 * intensity + 0.16 * alignProgress * alignProgress);
  ctx.fillRect(0, 0, width, height);

  ctx.translate(width / 2, height / 2);
  ctx.rotate(heading);

  if (intensity > 0.04) {
    const sheathHalfH = height * 0.56;
    const topGrad = ctx.createLinearGradient(0, -sheathHalfH, 0, -height * 0.16);
    topGrad.addColorStop(0, `rgba(76, 201, 240, ${(0.22 * intensity).toFixed(3)})`);
    topGrad.addColorStop(0.45, `rgba(46, 196, 182, ${(0.09 * intensity).toFixed(3)})`);
    topGrad.addColorStop(1, 'rgba(10, 14, 26, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = topGrad;
    ctx.fillRect(-span * 0.6, -sheathHalfH, span * 1.2, sheathHalfH);

    const botGrad = ctx.createLinearGradient(0, sheathHalfH, 0, height * 0.16);
    botGrad.addColorStop(0, `rgba(76, 201, 240, ${(0.22 * intensity).toFixed(3)})`);
    botGrad.addColorStop(0.45, `rgba(180, 140, 255, ${(0.08 * intensity).toFixed(3)})`);
    botGrad.addColorStop(1, 'rgba(10, 14, 26, 0)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(-span * 0.6, 0, span * 1.2, sheathHalfH);
  }

  // 2. Multi-layer relativistic star ribbons fanning around the hull corridor
  const streakScale = Math.max(intensity, alignProgress * alignProgress * 0.36);
  ctx.lineCap = 'round';
  for (const {phase, lane, depth, tint} of stars) {
    const speedMult = 0.52 + depth * 0.28;
    const progress = (phase + (distance * speedMult) / pathLength) % 1;
    const x = pathLength * (0.52 - progress);
    const sign = lane < 0 ? -1 : 1;
    const clearance = 36 + Math.abs(lane) * span * 0.48;
    const y = sign * clearance * (0.78 + 0.36 * progress);
    const length = (16 + depth * 44 + (tint === 0 ? 28 : 0)) * streakScale;
    const yEnd = y - (sign * clearance * 0.34 * length) / pathLength;

    ctx.lineWidth = 0.9 + depth * 0.55 + intensity * 0.45;
    ctx.globalAlpha = Math.min(0.95, streakScale * (0.24 + depth * 0.22));
    ctx.strokeStyle =
      depth === 2
        ? tint === 0
          ? '#FFFDF5'
          : '#D6F3FF'
        : depth === 1
          ? tint === 1
            ? '#2EC4B6'
            : '#4CC9F0'
          : '#6E8FB8';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, yEnd);
    ctx.stroke();

    if (depth === 2 && intensity > 0.35 && tint < 2) {
      ctx.fillStyle = '#FFFDF5';
      ctx.globalAlpha = Math.min(1, intensity * 0.78);
      ctx.beginPath();
      ctx.arc(x, y, 1.3 + intensity * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Forward warp-vector alignment chevrons during ALIGNING spool
  if (alignProgress > 0.03 && intensity < 0.45) {
    const chevAlpha = Math.min(0.85, alignProgress * 0.9) * (1 - intensity * 1.8);
    if (chevAlpha > 0.02) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 3; i++) {
        const wave = ((alignProgress * 2.4 + i / 3) % 1);
        const cx = 68 + i * 38 + wave * 26;
        const spread = (26 - i * 4) * (1.18 - 0.32 * alignProgress);
        ctx.globalAlpha = chevAlpha * (1 - wave * 0.55);
        ctx.strokeStyle = i === 2 && alignProgress > 0.72 ? '#FFB547' : '#4CC9F0';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx - 10, -spread);
        ctx.lineTo(cx, 0);
        ctx.lineTo(cx - 10, spread);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4. Entry spacefold pulse & exit decompression flash
  const entryElapsed = entryAt > 0 ? now - entryAt : Infinity;
  if (entryElapsed >= 0 && entryElapsed < 300) {
    const t = entryElapsed / 300;
    const ringR = 34 + t * span * 0.42;
    ctx.globalAlpha = (1 - t) * (1 - t) * 0.72;
    ctx.strokeStyle = '#D6F3FF';
    ctx.lineWidth = 4.5 * (1 - t * 0.6);
    ctx.beginPath();
    ctx.ellipse(18, 0, ringR * 1.25, ringR * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const exitElapsed = exitAt > 0 ? now - exitAt : Infinity;
  if (exitElapsed >= 0 && exitElapsed < 340) {
    const t = exitElapsed / 340;
    const ringR = (1 - t * 0.55) * 150 + t * 48;
    ctx.globalAlpha = (1 - t) * 0.65;
    ctx.strokeStyle = '#4CC9F0';
    ctx.lineWidth = 3.5 * (1 - t * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/** Ship-local warp charge glow, bow shock-envelope, and aft plasma wake ribbons. */
export function drawShipWarpEnvelope(
  ctx: CanvasRenderingContext2D,
  shipW: number,
  shipH: number,
  screenFactor: number,
  state: WarpVisualState,
  flareCanvas: HTMLCanvasElement | null,
) {
  const {alignProgress, intensity} = state;
  if (alignProgress < 0.02 && intensity < 0.02) return;

  const now = performance.now();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Stern drive spool glow across full alignment and active warp
  const drivePower = Math.max(alignProgress, intensity);
  if (flareCanvas && drivePower > 0.02) {
    const pulse = 1 + 0.08 * Math.sin(now * 0.024);
    const flareSize = (36 + 52 * drivePower) * screenFactor * pulse;
    ctx.globalAlpha = Math.min(0.92, 0.16 + 0.68 * drivePower);
    ctx.drawImage(
      flareCanvas,
      -shipW * 0.48 - flareSize * 0.52,
      -flareSize / 2,
      flareSize,
      flareSize,
    );
  }

  // Aft warp wake ribbons + forward bow compression wave while in warp or final spool
  const envelopeStrength = Math.max(intensity, Math.max(0, (alignProgress - 0.55) / 0.45) * 0.45);
  if (envelopeStrength > 0.03) {
    const wakeLen = (34 + 135 * intensity + 28 * alignProgress) * screenFactor;
    const halfSpan = shipH * 0.46;

    // Dual aft plasma wake trails
    for (const side of [-1, 1]) {
      const y0 = side * shipH * 0.24;
      const grad = ctx.createLinearGradient(-shipW * 0.42, y0, -shipW * 0.42 - wakeLen, y0 * 1.35);
      grad.addColorStop(0, `rgba(246, 238, 216, ${(0.78 * envelopeStrength).toFixed(3)})`);
      grad.addColorStop(0.35, `rgba(76, 201, 240, ${(0.55 * envelopeStrength).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(46, 196, 182, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = (2.6 + 2.8 * intensity) * screenFactor;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(-shipW * 0.42, y0);
      ctx.lineTo(-shipW * 0.42 - wakeLen, y0 * 1.25);
      ctx.stroke();
    }

    // Forward subspace bow shock arc
    ctx.globalAlpha = Math.min(0.88, envelopeStrength * 0.85);
    ctx.strokeStyle = intensity > 0.5 ? '#D6F3FF' : '#4CC9F0';
    ctx.lineWidth = (2.2 + 1.8 * intensity) * screenFactor;
    ctx.beginPath();
    ctx.ellipse(
      shipW * 0.16,
      0,
      shipW * (0.48 + 0.12 * intensity),
      halfSpan + 8 * screenFactor,
      0,
      -Math.PI * 0.42,
      Math.PI * 0.42,
    );
    ctx.stroke();
  }

  ctx.restore();
}
