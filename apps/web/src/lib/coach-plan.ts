import type { TrainingGoal, TrainingTags } from '@forja/core';
import { db } from '../db/db';
import { upsertExercise, upsertRoutine } from '../db/repo';
import { syncWrite } from '../db/sync-write';
import { equipmentItems, exerciseRequirements, hasDumbbellPair, inventoryKeys, supportsEquipment } from './equipment';
import { SyncError } from './sync-client';
import { homeMovements, needsDumbbellPair } from './home-exercises';
import { cardioExercises } from './coach-cardio';

export type PlanGoal = TrainingGoal;
export type PlanFocus = 'full' | 'upper' | 'lower';
export type PlanVenue = 'home' | 'gym';
export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';
export const trainingLevelCounts: Record<TrainingLevel, number> = { beginner: 4, intermediate: 6, advanced: 8 };

export interface PlanExercise {
  exerciseId: string;
  sets: number;
  reps?: number;
  seconds?: number;
  restSec: number;
}
export interface CoachPlanResult extends TrainingTags {
  name: string;
  summary: string;
  estimatedMinutes?: number;
  effortNote?: string;
  referenceComparison?: {
    exercisesBefore: number;
    exercisesAfter: number;
    setsBefore: number;
    setsAfter: number;
    unavailableExamples: string[];
  };
  exercises: PlanExercise[];
  cardio?: { exerciseId: string; seconds: number };
  week?: {
    role: string;
    variant: number;
    phase?: 0 | 1 | 2;
    accepted?: number;
    fromModel?: string[];
    variation: 'initial' | 'exercises' | 'prescription' | 'repeat';
    changedExercises: number;
  };
}

// Pure catalog selection is also exercised by the home-coach regression tests.
export { eligiblePlanExercises, planCandidates } from './coach-catalog';

export function usesExternalLoad(exercise: import('@forja/core').Exercise) {
  return exerciseRequirements(exercise).some(k=>['halter','barra ez','barra reta','barra hexagonal','kettlebell','anilha','polia','maquina'].includes(k));
}

export function targetRange(reps:number,max:number){
  const limit=max===8&&reps>=8?12:max;
  return Math.min(reps,limit-1)+'–'+Math.min(limit,reps+2);
}

export async function saveCoachPlan(plan: CoachPlanResult, categoryId: string, useInventory: boolean, note?: string, progress=true, maxReps=20) {
  return syncWrite(['routines', 'categories', 'exercises', 'settings'], async () => {
    const [category, catalog] = await Promise.all([
      db.categories.get(categoryId),
      db.exercises.bulkGet(plan.exercises.map(({ exerciseId }) => exerciseId)),
    ]);
    const settings = await db.settings.get('app');
    const items = useInventory?equipmentItems(settings):[];
    const equipment = inventoryKeys(items.map(({ name }) => name));
    const dumbbellPair = hasDumbbellPair(items);
    if (!category) throw new SyncError('STALE_PROPOSAL');
    for (const [index, { exerciseId, seconds, reps }] of plan.exercises.entries()) {
      const exercise = catalog[index] ?? homeMovements.get(exerciseId);
      const timed=seconds===30&&['home-plank','home-side-plank'].includes(exerciseId);
      if (!exercise || (timed?exercise.mode!=='time':exercise.mode!=='reps'||!reps||seconds!==undefined) || (useInventory && (!supportsEquipment(exerciseRequirements(exercise), equipment)
        || (!dumbbellPair && needsDumbbellPair(exercise, exerciseRequirements(exercise)))))) {
        throw new SyncError('STALE_PROPOSAL');
      }
      if (!catalog[index]) await upsertExercise(exercise);
    }
    const cardio = plan.cardio;
    if (cardio) {
      const available = cardioExercises(settings?.lang ?? 'pt').find(({ id }) => id === cardio.exerciseId);
      if (!available || (useInventory && !supportsEquipment(available.equipment, equipment))) throw new SyncError('STALE_PROPOSAL');
      const saved = await db.exercises.get(available.id);
      if (saved && saved.mode !== 'cardio') throw new SyncError('STALE_PROPOSAL');
      if (!saved) await upsertExercise(available);
    }
    return upsertRoutine({
      name: plan.name, categoryId, note, trainingVenue:plan.trainingVenue, trainingGoal:plan.trainingGoal, trainingRole:plan.trainingRole, trainingPhase:plan.week?.phase, order: ((await db.routines.orderBy('order').last())?.order ?? -1) + 1,
      exercises: [...plan.exercises.map(({ exerciseId, sets, reps=0, restSec, seconds },index) => {
        if(seconds)return {exerciseId,sets,restSec,targetSec:seconds,progression:'off' as const,
          ...(exerciseId==='home-side-plank'?{note:settings?.lang==='en'?'Switch sides at 15 s.':'Troque de lado aos 15 s.'}:{})};
        const exercise=catalog[index]??homeMovements.get(exerciseId)!;
        const loaded=usesExternalLoad(exercise);
        const adaptive=progress&&loaded;
        return {exerciseId,sets,restSec,...(plan.effortNote?{note:plan.effortNote}:{}),
          targetReps:adaptive?targetRange(reps,maxReps):String(reps),
          progression:adaptive?'double' as const:'off' as const,
          ...(loaded&&useInventory?{homeLoad:true}:{})};
      }), ...(cardio ? [{ exerciseId: cardio.exerciseId, sets: 1, targetSec: cardio.seconds,
        restSec: 0, progression: 'off' as const }] : [])],
    });
  });
}
