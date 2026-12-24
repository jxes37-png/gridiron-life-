import { clamp } from './rng.js';
import { playerPositions } from '../data/positions.js';

export const STAT_KEYS = ['strength', 'speed', 'agility', 'endurance', 'footballIQ', 'composure', 'charisma', 'reputation'];
export const PHYSICAL_STATS = ['strength', 'speed', 'agility', 'endurance'];

export const STAT_LABELS = {
  strength: 'Force', speed: 'Vitesse', agility: 'Agilité', endurance: 'Endurance',
  footballIQ: 'QI Foot', composure: 'Sang-froid', charisma: 'Charisme', reputation: 'Réputation',
};

const GROWTH = [0.30, 0.38, 0.45, 0.50, 0.55, 0.60, 0.64, 0.68, 0.71, 0.74, 0.77, 0.80, 0.84, 0.88, 0.92, 0.95, 0.97, 0.985, 0.995];

export function heightForAge(targetCm, age) {
  const a = clamp(Math.floor(age), 0, 25);
  const fraction = a < GROWTH.length ? GROWTH[a] : 1;
  return Math.round(targetCm * fraction * 10) / 10;
}

export const bmi = (player) => player.weightKg / ((player.heightCm / 100) ** 2);
export const healthyWeight = (heightCm, bmiValue) => Math.round(bmiValue * ((heightCm / 100) ** 2) * 10) / 10;
export const round1 = (v) => Math.round(v * 10) / 10;

export function idealBMIRange(player) {
  const positions = playerPositions(player);
  if (positions.length) return [Math.min(...positions.map((pos) => pos.idealBMI[0])), Math.max(...positions.map((pos) => pos.idealBMI[1]))];
  return player.age >= 18 ? [20, 25] : [16, 21];
}

export function physicalModifiers(player) {
  const [idealMin, idealMax] = idealBMIRange(player);
  const b = bmi(player);
  let strength = 1, speed = 1, agility = 1, endurance = 1, injuryRisk = 0;
  if (b > idealMax) {
    const over = b - idealMax;
    speed -= over * 0.02;
    agility -= over * 0.025;
    endurance -= over * 0.015;
    strength += Math.min(over * 0.01, 0.08);
    injuryRisk += over * 0.008;
  } else if (b < idealMin) {
    const under = idealMin - b;
    strength -= under * 0.02;
    endurance -= under * 0.01;
    injuryRisk += under * 0.006;
  }
  if (b > 32) injuryRisk += (b - 32) * 0.02;
  if (b < 17) injuryRisk += (17 - b) * 0.02;
  return {
    strength: clamp(strength, 0.6, 1.15),
    speed: clamp(speed, 0.55, 1.1),
    agility: clamp(agility, 0.55, 1.1),
    endurance: clamp(endurance, 0.6, 1.1),
    injuryRisk: clamp(injuryRisk, 0, 0.25),
  };
}

export function effectiveStat(player, key) {
  const base = player.stats[key] ?? 0;
  if (!PHYSICAL_STATS.includes(key)) return base;
  return clamp(base * physicalModifiers(player)[key], 1, 99);
}

export function overall(player) {
  const positions = playerPositions(player);
  const keys = positions.length ? [...new Set(positions.flatMap((pos) => pos.key))] : ['strength', 'speed', 'agility', 'footballIQ'];
  const avg = keys.reduce((acc, k) => acc + effectiveStat(player, k), 0) / keys.length;
  return clamp(Math.round(avg * 0.85 + player.stats.reputation * 0.15), 1, 99);
}

export function bmiLabel(player) {
  const b = bmi(player);
  const [min, max] = idealBMIRange(player);
  if (b < min) return { label: 'Trop léger pour son poste', tone: 'bad' };
  if (b > max) return { label: 'Au-dessus du poids idéal', tone: 'bad' };
  return { label: 'Poids idéal pour son poste', tone: 'good' };
}
