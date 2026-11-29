export interface SpriteActionConfig {
  imageUrl: string;
  totalFrames: number;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  loop?: boolean;
}

export interface SpriteAnimationState {
  currentAction: string;
  currentFrame: number;
  timer: number;
}

export type CorridorActorId = 'captain' | 'vance' | 'osk' | 'lin';

export interface CorridorCharacterOptions {
  actorId?: CorridorActorId;
  isSpeaking?: boolean;
  forcedFrame?: number;
}

export class SpriteRenderer {
  private configs: Record<string, SpriteActionConfig>;

  constructor(configs: Record<string, SpriteActionConfig>) {
    this.configs = configs;
  }

  /**
   * Advances the animation state based on delta time.
   * Delta time is clamped to at most 0.05s to prevent load hitches from causing frame jumps.
   */
  getNextState(
    currentState: SpriteAnimationState,
    deltaTime: number,
  ): SpriteAnimationState {
    const config = this.configs[currentState.currentAction];
    if (!config) return currentState;

    const clampedDt = Math.max(0, Math.min(deltaTime, 0.05));
    const nextState = {...currentState};
    nextState.timer += clampedDt;
    const frameDuration = 1 / Math.max(1, config.fps);

    if (nextState.timer >= frameDuration) {
      const framesToAdvance = Math.floor(nextState.timer / frameDuration);
      nextState.timer %= frameDuration;
      nextState.currentFrame =
        (nextState.currentFrame + framesToAdvance) % Math.max(1, config.totalFrames);

      if (
        config.loop === false &&
        nextState.currentFrame < currentState.currentFrame
      ) {
        nextState.currentFrame = config.totalFrames - 1;
      }
    }
    return nextState;
  }

  /**
   * Draws the sprite to the canvas using preloaded images.
   * Uses fixed source cell (512x512) with no dynamic offsets.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    state: SpriteAnimationState,
    x: number,
    y: number,
    width: number,
    height: number,
    loadedImages: Record<string, HTMLImageElement | null>,
  ) {
    const config = this.configs[state.currentAction];
    if (!config) return;

    const img = loadedImages[config.imageUrl];

    if (!img || !img.complete || img.naturalWidth === 0) {
      return;
    }

    const framesPerRow = Math.max(1, Math.floor(img.width / config.frameWidth));
    const sourceX = (state.currentFrame % framesPerRow) * config.frameWidth;
    const sourceY =
      Math.floor(state.currentFrame / framesPerRow) * config.frameHeight;

    ctx.drawImage(
      img,
      sourceX,
      sourceY,
      config.frameWidth,
      config.frameHeight,
      x,
      y,
      width,
      height,
    );
  }
}

const sheetGroundCache = new WeakMap<HTMLImageElement, number>();

function measureSheetGroundY(
  img: HTMLImageElement,
  sw: number,
  sh: number,
  scanFrames: number,
): number {
  const cached = sheetGroundCache.get(img);
  if (cached !== undefined) return cached;

  let maxBottomY = sh - 2;
  if (typeof document !== 'undefined') {
    try {
      const off = document.createElement('canvas');
      const totalW = sw * Math.max(1, scanFrames);
      off.width = totalW;
      off.height = sh;
      const oCtx = off.getContext('2d');
      if (oCtx) {
        oCtx.drawImage(img, 0, 0, totalW, sh, 0, 0, totalW, sh);
        const data = oCtx.getImageData(0, 0, totalW, sh).data;
        let found = -1;
        for (let y = sh - 1; y >= 0 && found < 0; y--) {
          const rowOffset = y * totalW * 4;
          for (let x = 0; x < totalW; x++) {
            if (data[rowOffset + x * 4 + 3] > 40) {
              found = y;
              break;
            }
          }
        }
        if (found > 0) maxBottomY = found;
      }
    } catch {
      // Fallback to sh - 2 if canvas readback is unavailable.
    }
  }
  sheetGroundCache.set(img, maxBottomY);
  return maxBottomY;
}

const ACTOR_BREATH_PHASE: Record<CorridorActorId, number> = {
  captain: 0.0,
  vance: 2.15,
  osk: 4.1,
  lin: 1.35,
};

const ACTOR_BREATH_OMEGA: Record<CorridorActorId, number> = {
  captain: 1.52, // ~14.5 breaths/min
  vance: 1.38,   // ~13.2 breaths/min (calm deadpan)
  osk: 1.24,     // ~11.8 breaths/min (slow tired sighs)
  lin: 1.44,
};

function isInWindows(t: number, windows: ReadonlyArray<readonly [number, number]>): boolean {
  for (const [start, end] of windows) {
    if (t >= start && t < end) return true;
  }
  return false;
}

/**
 * Deterministic, natural idle frame & gesture scheduler per station corridor actor.
 * Keeps characters mostly in relaxed neutral/glance poses, punctuating with blinks
 * and character-specific gestures on staggered cycles so actors never move in lockstep.
 */
export function selectCorridorIdleFrame(
  actorId: CorridorActorId,
  idleTime: number,
  totalFrames: number,
  isSpeaking = false,
): number {
  if (totalFrames <= 1) return 0;
  const t = Math.max(0, idleTime);

  if (actorId === 'vance' && totalFrames >= 10) {
    // 0: neutral, 1: glance right, 2: smirk+glance, 3: relaxed smirk, 4: datapad,
    // 5: folded arms, 6: blink, 7: tired yawn, 8: thirsty drink, 9: hungry snack
    const c = t % 34.0;
    if (
      isInWindows(c, [
        [1.85, 1.98],
        [4.38, 4.50],
        [7.80, 7.92],
        [9.80, 9.92],
        [10.06, 10.18],
        [14.08, 14.20],
        [17.80, 17.92],
        [20.90, 21.03],
        [25.10, 25.23],
        [29.40, 29.53],
        [32.80, 32.93],
      ])
    ) {
      return 6;
    }
    if (c >= 4.50 && c < 7.80) return 4; // Check station manifest datapad
    if (c >= 14.20 && c < 17.80) return 5; // Fold arms with raised eyebrow
    if (c >= 21.20 && c < 24.40) return 8; // Take a drink from station thermos
    if (c >= 25.50 && c < 28.80) return 9; // Bite of frontier ration bar
    if (c >= 29.70 && c < 32.60) return 7; // Tired shift yawn & back stretch
    if (isSpeaking) {
      const talkSlot = Math.floor(t * 1.15) % 4;
      return talkSlot === 1 ? 2 : talkSlot === 3 ? 3 : 0;
    }
    if (c >= 2.20 && c < 3.70) return 1;
    if (c >= 10.60 && c < 12.30) return 2;
    if (c >= 12.30 && c < 13.80) return 3;
    if (c >= 18.40 && c < 20.10) return 1;
    return 0;
  }

  if (actorId === 'vance' && totalFrames >= 7) {
    // 0: neutral, 1: glance right, 2: smirk+glance, 3: relaxed smirk, 4: datapad, 5: folded arms, 6: blink
    const c = t % 22.0;
    // Brief blink bridging into/out of gestures + natural periodic & double blinks
    if (
      isInWindows(c, [
        [1.85, 1.98],
        [4.38, 4.50],
        [7.80, 7.92],
        [9.80, 9.92],
        [10.06, 10.18],
        [14.08, 14.20],
        [17.80, 17.92],
        [19.90, 20.03],
      ])
    ) {
      return 6;
    }
    if (c >= 4.50 && c < 7.80) return 4; // Check station manifest datapad
    if (c >= 14.20 && c < 17.80) return 5; // Fold arms with raised eyebrow
    if (isSpeaking) {
      const talkSlot = Math.floor(t * 1.15) % 4;
      return talkSlot === 1 ? 2 : talkSlot === 3 ? 3 : 0;
    }
    if (c >= 2.20 && c < 3.70) return 1;
    if (c >= 10.60 && c < 12.30) return 2;
    if (c >= 12.30 && c < 13.80) return 3;
    if (c >= 20.30 && c < 21.50) return 1;
    return 0;
  }

  if (actorId === 'captain' && totalFrames >= 4) {
    // 0: neutral standing, 1: wrist holo-comm check, 2: hand-on-hip corridor stance, 3: blink
    const c = t % 19.0;
    if (
      isInWindows(c, [
        [1.75, 1.88],
        [3.68, 3.80],
        [6.70, 6.82],
        [8.55, 8.68],
        [11.48, 11.60],
        [15.10, 15.22],
        [16.85, 16.97],
        [17.12, 17.24],
      ])
    ) {
      return 3;
    }
    if (c >= 3.80 && c < 6.70) return 1; // Check wrist holo-display
    if (c >= 11.60 && c < 15.10) return 2; // Relaxed hand-on-hip stance
    return 0;
  }

  if (actorId === 'osk' && totalFrames >= 3) {
    // 0: holding coffee mug, 1: coffee sip with eyes closed & steam, 2: slow tired blink
    const c = t % 12.0;
    if (c >= 4.20 && c < 6.90) return 1; // Take a slow tired sip of coffee
    if (
      isInWindows(c, [
        [1.65, 1.83],
        [8.75, 8.93],
        [10.55, 10.73],
      ])
    ) {
      return 2;
    }
    return 0;
  }

  if (actorId === 'lin' && totalFrames >= 3) {
    // 0: standing deadpan, 1: air-filter gauge check, 2: blink
    const c = t % 14.5;
    if (
      isInWindows(c, [
        [2.00, 2.14],
        [4.68, 4.80],
        [8.00, 8.12],
        [10.40, 10.54],
        [12.80, 12.94],
      ])
    ) {
      return 2;
    }
    if (c >= 4.80 && c < 8.00) return 1; // Check Vael air-filter handheld gauge
    return 0;
  }

  return frameIndexClamp(0, totalFrames);
}

function frameIndexClamp(frame: number, totalFrames: number): number {
  return ((frame % totalFrames) + totalFrames) % totalFrames;
}

/**
 * Unified corridor character drawer for Player Captain, Vance, Osk, and Vael Officer Lin.
 * - Measures exact boot-sole pixel baseline so feet rest firmly on floorY = 688 inside the floor shadow.
 * - Eliminates full-body vertical bobbing: lower body (hips, legs, boots) stays 100% stationary on the deck.
 * - Applies natural desynchronized human breathing and subtle posture balance strictly above the waistline.
 * - Schedules natural blinks, glances, and cel-shaded character gestures when idle.
 */
export function drawCorridorCharacter(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  centerX: number,
  floorY: number,
  frameIndex: number,
  isWalking: boolean,
  facing: 'left' | 'right',
  idleTime: number,
  options?: CorridorCharacterOptions,
): number {
  if (!img || !img.complete || img.naturalWidth === 0) return 0;

  const is512Cell = img.naturalWidth >= 512 && img.naturalHeight === 512;
  const totalFrames = is512Cell ? Math.max(1, Math.floor(img.naturalWidth / 512)) : 1;
  const actorId = options?.actorId;
  const activeFrame =
    options?.forcedFrame !== undefined
      ? frameIndexClamp(options.forcedFrame, totalFrames)
      : !isWalking && actorId
        ? selectCorridorIdleFrame(actorId, idleTime, totalFrames, Boolean(options?.isSpeaking))
        : frameIndexClamp(frameIndex, totalFrames);

  const sx = is512Cell ? activeFrame * 512 : 0;
  const sy = 0;
  const sw = is512Cell ? 512 : img.naturalWidth;
  const sh = is512Cell ? 512 : img.naturalHeight;

  const groundSrcY = measureSheetGroundY(img, sw, sh, isWalking ? Math.min(8, totalFrames) : 1);
  const destH = 200;
  const destW = Math.round(destH * (sw / sh));
  const destX = Math.round(centerX - destW / 2);
  // Sink 2px into the shadow ellipse (centered at floorY - 2) so 3/4-perspective boots sit solidly on the deck.
  const destY = Math.round(floorY + 2 - destH * (groundSrcY / sh));

  ctx.save();

  if (facing === 'left') {
    ctx.translate(centerX, 0);
    ctx.scale(-1, 1);
    ctx.translate(-centerX, 0);
  }

  if (isWalking) {
    ctx.drawImage(img, sx, sy, sw, sh, destX, destY, destW, destH);
  } else {
    // Split at upper-hip / below belt (60% down cell): legs & boots stay 100% locked on floorY.
    const splitFrac = 0.60;
    const splitSrcY = Math.round(sh * splitFrac);
    const splitDestY = destY + (splitSrcY / sh) * destH;
    const overlapSrc = 4;
    const overlapDest = (overlapSrc / sh) * destH;

    // 1. Stationary lower body (hips, legs, boots): zero bob, zero scale.
    ctx.drawImage(
      img,
      sx,
      splitSrcY,
      sw,
      sh - splitSrcY,
      destX,
      splitDestY,
      destW,
      destY + destH - splitDestY,
    );

    // 2. Grounded upper-body breathing & subtle living posture anchored at the stationary waistline.
    const phase = actorId ? ACTOR_BREATH_PHASE[actorId] : 0;
    const omega = actorId ? ACTOR_BREATH_OMEGA[actorId] : 1.45;
    const rawWave = 0.5 + 0.5 * Math.sin(idleTime * omega + phase);
    const breath = Math.pow(rawWave, 1.35);
    const torsoScaleY = 1.0 + breath * 0.015;
    const torsoScaleX = 1.0 + breath * 0.009;
    const swayRad =
      Math.sin(idleTime * 0.37 + phase * 1.9) * 0.0055 +
      (options?.isSpeaking ? Math.sin(idleTime * 6.8) * 0.006 : 0);

    ctx.save();
    ctx.beginPath();
    ctx.rect(destX - 24, destY - 16, destW + 48, splitDestY - destY + overlapDest + 16);
    ctx.clip();

    ctx.translate(centerX, splitDestY);
    ctx.rotate(swayRad);
    ctx.scale(torsoScaleX, torsoScaleY);
    ctx.translate(-centerX, -splitDestY);

    ctx.drawImage(
      img,
      sx,
      0,
      sw,
      splitSrcY + overlapSrc,
      destX,
      destY,
      destW,
      splitDestY - destY + overlapDest,
    );

    // Subtle rising cel-shaded steam wisps above Osk's coffee mug while holding it at chest height
    if (actorId === 'osk' && activeFrame !== 1) {
      const mugX = centerX + 5;
      const mugTopY = destY + destH * 0.41;
      for (let w = 0; w < 2; w++) {
        const p = (idleTime * 0.55 + w * 0.5) % 1;
        const wy = mugTopY - p * 14;
        const wx = mugX + Math.sin(p * Math.PI * 2 + w * 2.1) * 2.2 + (w === 0 ? -2 : 2);
        const alpha = Math.sin(p * Math.PI) * 0.42;
        ctx.strokeStyle = `rgba(246, 238, 216, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(wx, wy + 3);
        ctx.quadraticCurveTo(wx + (w === 0 ? -2 : 2), wy, wx, wy - 3);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  ctx.restore();
  return activeFrame;
}
