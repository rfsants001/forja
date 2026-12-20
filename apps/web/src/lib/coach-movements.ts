import type { Exercise } from '@forja/core';
import { catalogEquipmentKey } from './equipment.ts';
import { movementFamilyFor } from '../../../../packages/core/src/coach-movements.ts';

export const movementFamily = (exercise: Exercise) => movementFamilyFor(exercise);

export function resistance(exercise: Exercise) {
  const keys = exercise.equipment.map(catalogEquipmentKey);
  return keys.find((key) => ['polia', 'maquina', 'smith machine', 'halter', 'barra reta', 'barra ez', 'barra hexagonal', 'anilha', 'elastica', 'kettlebell', 'barra fixa'].includes(key)) ?? keys[0] ?? 'peso corporal';
}

export function planAlternatives(exercise: Exercise, eligible: readonly Exercise[]) {
  const family = movementFamily(exercise);
  if (!family) return [];
  const used = new Set([resistance(exercise)]);
  return eligible.filter((candidate) => {
    if (candidate.id === exercise.id || movementFamily(candidate) !== family) return false;
    const type = resistance(candidate);
    if (used.has(type)) return false;
    used.add(type);
    return true;
  }).slice(0, 2);
}

// Surface the most common equivalents before grip and angle changes.
const benchOrder=['ds-0577','ds-0576','supino-reto-barra','ds-0025','supino-halter','ds-0289','ds-0748','ds-0151'];
export function gymAlternatives(move:Exercise,pool:readonly Exercise[],scheduled:string[]){
  const family=movementFamily(move);
  if(!family)return [];
  const rank=(item:Exercise)=>benchOrder.includes(item.id)?benchOrder.indexOf(item.id):benchOrder.length;
  const variants=pool.filter(e=>e.primaryMuscle===move.primaryMuscle&&movementFamily(e)===family
    &&!scheduled.includes(e.id)&&!e.id.startsWith('home-'))
    .sort((a,b)=>rank(a)-rank(b));
  const implementsUsed=new Set([resistance(move)]);
  const result:Exercise[]=[];
  for(const candidate of variants){
    const kind=resistance(candidate);
    if(implementsUsed.has(kind)||!['maquina','barra reta','halter','smith machine','polia','barra ez','kettlebell'].includes(kind))continue;
    result.push(candidate);implementsUsed.add(kind);
    if(result.length===5)break;
  }
  return result;
}
