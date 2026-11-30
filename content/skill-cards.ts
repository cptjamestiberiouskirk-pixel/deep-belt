// Skill cards (design/content-tree.md 4.5, step 54): each skill's card text and the
// bonus it shows at a level, worked in the fitted miner's and weapon's numbers. The
// catalog (category, rank, prerequisites) and the newer skills' bonus formulas are
// in content/skills.ts; Mining, Gunnery, Shield Operation and Navigation still
// write their 10% a level as a literal, here and in the game code. The cards are a file of their own because they read modules,
// hulls and prices, and content/modules.ts and content/hulls.ts import
// content/skills.ts, so putting them there would make an import cycle.

import {getConfig, STATION_PRICES} from '../constants';
import {formatSpeed, topSpeed} from './flight';
import {baseHoldAt, COMMAND_PILOTING_HOLD_PCT, HAULER_PILOTING_HOLD_PCT, HULL_DEFINITIONS, INDUSTRIAL_PILOTING_HOLD_PCT} from './hulls';
import {DRONE_CYCLE_SEC} from './inventory';
import {MODULES} from './modules';
import {ARMOR_LAYERING_PCT, ARMOR_MENDING_HP_PER_SEC, armorMendRateAt, BASE_REFINE_OUTPUT, BOOSTER_EFFICIENCY_CUT, boosterCapAt, CARGO_TRIM_CUT, CHARGE_CONTROL_CUT, DRONE_OPERATION_CUT, droneCycleAt, effectiveLoad, FERRITE_PER_TRITANIUM, freeFerriteAt, GUNSHIP_PILOTING_CAP_CUT, gunshipCapAt, LASER_TUNING_CUT, LOW_PROFILE_FREE_FERRITE, LOW_PROFILE_MINING_CUT, maxArmorAt, minerCycleAt, miningNoticePerSec, PACKING_SALE_PCT, packedSalePriceAt, REFINING_BONUS_PER_LEVEL, refineOutputAt, SCAN_BANDS, scanLockoutSecAt, scanWindowSec, SIGNAL_ANALYSIS_WIDEN, SIGNAL_RECOVERY_CUT_SEC, SKILLS, type SkillId, weaponCycleAt} from './skills';
import type {ModuleDef} from './types';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  category: string;
  description: string;
  /** The bonus at a level, in numbers for the fitted miner and weapon (MK1 and Light Cannon when none is given). */
  getBonusText: (level: number, fitted?: FittedForSkills) => string;
}

export interface FittedForSkills {
  miner?: ModuleDef;
  weapon?: ModuleDef;
}

/** Thrust and cap from the tuning config, for content/flight.ts topSpeed. */
export function speedBase() {
  return {baseThrust: getConfig('playerThrust') as number, baseMaxSpeed: getConfig('playerMaxSpeed') as number};
}

export const SKILL_DEFINITIONS: SkillDefinition[] = [
  {
    id: 'mining',
    name: 'Mining',
    category: SKILLS.mining.category,
    description: '+10% ore per laser cycle per level',
    // Per cycle in flight: round(yield × (1 + 0.1 × level)), before any lens.
    getBonusText: (level: number, fitted?: FittedForSkills) => {
      const miner = fitted?.miner ?? MODULES.miner_mk1;
      return `+${level * 10}% ore yield (${miner.name}: ${Math.round((miner.stats.oreYield ?? 50) * (1 + 0.1 * level))} ore/cycle)`;
    },
  },
  {
    id: 'laserTuning',
    name: 'Laser Tuning',
    category: SKILLS.laserTuning.category,
    description: `-${Math.round(LASER_TUNING_CUT * 100)}% mining cycle time per level`,
    getBonusText: (level: number, fitted?: FittedForSkills) => {
      const miner = fitted?.miner ?? MODULES.miner_mk1;
      return `-${Math.round(LASER_TUNING_CUT * 100 * level)}% cycle time (${miner.name}: ${minerCycleAt(miner.stats.cycleSec ?? 10, level).toFixed(1)} s)`;
    },
  },
  {
    id: 'lowProfile',
    name: 'Low Profile',
    category: SKILLS.lowProfile.category,
    description: `+${LOW_PROFILE_FREE_FERRITE} Ferrite sold without drawing Notice (a Tritanium counts as ${FERRITE_PER_TRITANIUM}), and -${Math.round(LOW_PROFILE_MINING_CUT * 100)}% Notice from mining, per level`,
    getBonusText: (level: number) =>
      `Sell ${freeFerriteAt(level)} Ferrite unnoticed, -${Math.round(LOW_PROFILE_MINING_CUT * 100 * level)}% mining Notice (${miningNoticePerSec(level).toFixed(2)}/s)`,
  },
  {
    id: 'gunnery',
    name: 'Gunnery',
    category: SKILLS.gunnery.category,
    description: '+10% cannon damage per level',
    getBonusText: (level: number, fitted?: FittedForSkills) => {
      const weapon = fitted?.weapon ?? MODULES.light_cannon;
      return `+${level * 10}% kinetic damage (${weapon.name}: ${Math.round((weapon.stats.damage ?? 30) * (1 + 0.1 * level))} dmg/shot)`;
    },
  },
  {
    id: 'chargeControl',
    name: 'Charge Control',
    category: SKILLS.chargeControl.category,
    description: `-${Math.round(CHARGE_CONTROL_CUT * 100)}% weapon cycle time per level`,
    getBonusText: (level: number, fitted?: FittedForSkills) => {
      const weapon = fitted?.weapon ?? MODULES.light_cannon;
      return `-${Math.round(CHARGE_CONTROL_CUT * 100 * level)}% cycle time (${weapon.name}: ${weaponCycleAt(weapon.stats.cycleSec ?? 3, level).toFixed(1)} s)`;
    },
  },
  {
    // 4.6.1 step 2: the Gunship class skill. Its cut applies only on a Gunship (the Halberd).
    id: 'gunshipPiloting',
    name: 'Gunship Piloting',
    category: SKILLS.gunshipPiloting.category,
    description: `Level I to buy a Gunship (the Halberd); -${Math.round(GUNSHIP_PILOTING_CAP_CUT * 100)}% Cap per shot on a Gunship, per level`,
    getBonusText: (level: number, fitted?: FittedForSkills) => {
      const weapon = fitted?.weapon ?? MODULES.light_cannon;
      return `-${Math.round(GUNSHIP_PILOTING_CAP_CUT * 100 * level)}% Cap a shot on a Gunship (${weapon.name}: ${gunshipCapAt(weapon.stats.capPerCycle ?? 8, level)} Cap)`;
    },
  },
  {
    id: 'shieldOp',
    name: 'Shield Operation',
    category: SKILLS.shieldOp.category,
    description: '+10% shield HP per level',
    getBonusText: (level: number) =>
      `+${level * 10}% shield HP (${Math.round(100 * (1 + 0.1 * level))} max HP)`,
  },
  {
    id: 'boosterEfficiency',
    name: 'Booster Efficiency',
    category: SKILLS.boosterEfficiency.category,
    description: `-${Math.round(BOOSTER_EFFICIENCY_CUT * 100)}% Shield Booster Cap per cycle, per level`,
    getBonusText: (level: number) =>
      `-${Math.round(BOOSTER_EFFICIENCY_CUT * 100 * level)}% booster Cap (${boosterCapAt(MODULES.shield_booster.stats.capPerCycle ?? 25, level)} Cap a cycle)`,
  },
  {
    id: 'armorLayering',
    name: 'Armor Layering',
    category: SKILLS.armorLayering.category,
    description: `+${ARMOR_LAYERING_PCT}% armor HP per level, fitted armor included`,
    getBonusText: (level: number) =>
      `+${level * ARMOR_LAYERING_PCT}% armor HP (${maxArmorAt(HULL_DEFINITIONS[0].baseArmor, 0, level)} max HP)`,
  },
  {
    id: 'armorMending',
    name: 'Armor Mending',
    category: SKILLS.armorMending.category,
    description: `+${ARMOR_MENDING_HP_PER_SEC} armor HP a second in space, per level, after 4s without a hit`,
    getBonusText: (level: number) =>
      `+${armorMendRateAt(level).toFixed(1)} armor HP/s in space (hull only at a station)`,
  },
  {
    id: 'navigation',
    name: 'Navigation',
    category: SKILLS.navigation.category,
    description: '+10% thrust and top speed, and a 10% shorter warp spool, per level',
    getBonusText: (level: number) =>
      `+${level * 10}% top speed (${formatSpeed(topSpeed({...speedBase(), navigation: level, hullMult: 1, moduleMult: 1, load: 0}))}), -${level * 10}% warp spool (${(3.0 * (1 - 0.1 * level)).toFixed(1)}s)`,
  },
  {
    id: 'cargoTrim',
    name: 'Cargo Trim',
    category: SKILLS.cargoTrim.category,
    description: `-${Math.round(CARGO_TRIM_CUT * 100)}% of the slowdown a loaded hold gives, per level`,
    getBonusText: (level: number) =>
      `-${Math.round(CARGO_TRIM_CUT * 100 * level)}% load slowdown (full hold: -${Math.round(100 * (1 - topSpeed({...speedBase(), navigation: 0, hullMult: 1, moduleMult: 1, load: effectiveLoad(1, level)}) / topSpeed({...speedBase(), navigation: 0, hullMult: 1, moduleMult: 1, load: 0})))}% top speed)`,
  },
  {
    id: 'haulerPiloting',
    name: 'Hauler Piloting',
    category: SKILLS.haulerPiloting.category,
    description: `Level I to buy a Hauler (the Tern); +${HAULER_PILOTING_HOLD_PCT}% Hauler base hold per level`,
    getBonusText: (level: number) =>
      `+${level * HAULER_PILOTING_HOLD_PCT}% Hauler hold (Tern ${baseHoldAt(HULL_DEFINITIONS.find((h) => h.id === 'tern')!, {haulerPiloting: level}).toLocaleString()} m³)`,
  },
  {
    id: 'industrialPiloting',
    name: 'Industrial Piloting',
    category: SKILLS.industrialPiloting.category,
    description: `Level I to assemble an Industrial (the Lattice Tender); +${INDUSTRIAL_PILOTING_HOLD_PCT}% Industrial base hold per level`,
    getBonusText: (level: number) =>
      `+${level * INDUSTRIAL_PILOTING_HOLD_PCT}% Industrial hold (Lattice ${baseHoldAt(HULL_DEFINITIONS.find((h) => h.id === 'lattice')!, {industrialPiloting: level}).toLocaleString()} m³)`,
  },
  {
    id: 'commandPiloting',
    name: 'Command Piloting',
    category: SKILLS.commandPiloting.category,
    description: `Level I to assemble a Command hull (the Gantry Command); +${COMMAND_PILOTING_HOLD_PCT}% Command base hold per level`,
    getBonusText: (level: number) =>
      `+${level * COMMAND_PILOTING_HOLD_PCT}% Command hold (Gantry ${baseHoldAt(HULL_DEFINITIONS.find((h) => h.id === 'gantry')!, {commandPiloting: level}).toLocaleString()} m³)`,
  },
  {
    id: 'refining',
    name: 'Refining',
    category: SKILLS.refining.category,
    description: `+${REFINING_BONUS_PER_LEVEL} refined goods from every ${50} ore refined, per level`,
    getBonusText: (level: number) =>
      `50 ore -> ${refineOutputAt(level)} refined (+${Math.round((100 * (refineOutputAt(level) - BASE_REFINE_OUTPUT)) / BASE_REFINE_OUTPUT)}%)`,
  },
  {
    id: 'exoticPacking',
    name: 'Exotic Packing',
    category: SKILLS.exoticPacking.category,
    description: `+${PACKING_SALE_PCT}% sale price for Packed Prismite, Nimbus and Radflux per level`,
    getBonusText: (level: number) =>
      `+${PACKING_SALE_PCT * level}% packed exotic prices (Packed Prismite ${packedSalePriceAt(STATION_PRICES.Harrow.packedPrismite, level).toLocaleString()} MARKS)`,
  },
  {
    id: 'droneOperation',
    name: 'Drone Operation',
    category: SKILLS.droneOperation.category,
    description: `-${Math.round(DRONE_OPERATION_CUT * 100)}% work cycle time per level for extraction, defense and salvage drones`,
    getBonusText: (level: number) =>
      `-${Math.round(DRONE_OPERATION_CUT * 100 * level)}% cycle time (extraction ${droneCycleAt(DRONE_CYCLE_SEC.extractDrone, level).toFixed(1)} s, defense and salvage ${droneCycleAt(DRONE_CYCLE_SEC.defenseDrone, level).toFixed(1)} s)`,
  },
  {
    id: 'signalAnalysis',
    name: 'Signal Analysis',
    category: SKILLS.signalAnalysis.category,
    description: `+${Math.round(SIGNAL_ANALYSIS_WIDEN * 100)}% wider target bands in the probe scan sweep, per level`,
    getBonusText: (level: number) =>
      `+${Math.round(SIGNAL_ANALYSIS_WIDEN * 100 * level)}% scan bands (${scanWindowSec(SCAN_BANDS[0], level).toFixed(2)}s to hit ring 1)`,
  },
  {
    id: 'signalRecovery',
    name: 'Signal Recovery',
    category: SKILLS.signalRecovery.category,
    description: `-${SIGNAL_RECOVERY_CUT_SEC}s on the scanner lockout after a lost signal, per level`,
    getBonusText: (level: number) =>
      `-${SIGNAL_RECOVERY_CUT_SEC * level}s scan lockout (${scanLockoutSecAt(level)}s after a lost signal)`,
  },
];
