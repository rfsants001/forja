import { trainingStats, sharedStats, type Stats } from './training-memory';
import { matchesPlanRole } from './coach-catalog';
import { movementFamily } from './coach-movements';
import { addDays, type Settings, type TrainingRole, type TrainingGoal } from '@forja/core';
import type { Exercise, Routine, WorkoutLog } from '@forja/core';
import { db } from '../db/db';
import { syncWrite } from '../db/sync-write';
import { computeSummary } from './stats';
import { sameValue } from './sync-protocol';
import { equipmentItems, exerciseRequirements, inventoryKeys, supportsEquipment } from './equipment';
import { needsDumbbellPair } from './home-exercises';
import { hasDumbbellPair } from './equipment';
import type { EquipmentItem } from '@forja/core';
import { SyncError } from './sync-client';

export interface Candidate {
  goal?:TrainingGoal;
  role?:TrainingRole;
  routineId: string;
  index: number;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
}
export interface Suggestion extends Candidate {
  kind: 'replaceExercise';
  reason: string;
}
export interface ReviewResult {
  summary: string;
  suggestions: Suggestion[];
}

function compatible(from: Exercise, to: Exercise, equipment: ReadonlySet<string>, pair:boolean,gym=false) {
  return from.id !== to.id && from.mode === to.mode && from.primaryMuscle === to.primaryMuscle
    && (gym ? !to.id.startsWith('home-') : supportsEquipment(exerciseRequirements(to), equipment)
      && (pair || !needsDumbbellPair(to,exerciseRequirements(to))));
}

function fitsPlan(routine:Routine,from:Exercise,to:Exercise,settings?:Settings){
  if(settings?.pinnedExercises?.includes(from.id)||settings?.avoidedExercises?.includes(to.id))return false;
  if(!routine.trainingRole)return true;
  return matchesPlanRole(to,routine.trainingRole)&&movementFamily(from)===movementFamily(to);
}

export function weeklyReview(end: string, workouts: WorkoutLog[], routines: Routine[], catalog: Exercise[], equipment: EquipmentItem[], settings?:Settings) {
  const start = addDays(end, -6);
  const logs = workouts.filter((log) => log.dateISO >= start && log.dateISO <= end);
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const trainedRoutines = new Set(logs.map((log) => log.routineId));
  const available = inventoryKeys(equipment.map(e=>e.name));
  const pair=hasDumbbellPair(equipment);
  const candidates: Candidate[] = [];
  const performance=new Map<string,Stats>();
  for (const routine of routines.filter((item) => trainedRoutines.has(item.id))) {
    const tags=routine.trainingGoal&&routine.trainingRole?{goal:routine.trainingGoal,role:routine.trainingRole}:undefined;
    if(tags&&settings?.shareTrainingSummary){
      const comparable=workouts.filter(log=>log.trainingVenue===routine.trainingVenue);
      const counters=sharedStats(trainingStats(comparable,settings,tags.goal,tags.role,end),settings);
      if(counters)performance.set(tags.goal+'/'+tags.role,counters);
    }
    for (const [index, entry] of routine.exercises.entries()) {
      const from = byId.get(entry.exerciseId);
      if (!from || entry.progression === '531') continue;
      for (const to of catalog.filter((item) => compatible(from, item, available,pair,routine.trainingVenue==='gym')&&fitsPlan(routine,from,item,settings)&&!routine.exercises.some(e=>e.exerciseId===item.id)).slice(0, 3)) {
        candidates.push({ ...tags,routineId: routine.id, index, fromId: from.id, toId: to.id, fromName: from.name, toName: to.name });
      }
    }
  }
  const sets = logs.reduce((count, log) => count + log.entries.reduce(
    (subtotal, entry) => subtotal + entry.sets.filter((set) => set.done).length, 0), 0);
  return { ...(performance.size?{performance:[...performance.values()]}:{}),start, end, workouts: logs.length, sets, volume: computeSummary(logs, null).totalVolume, candidates: candidates.slice(0, 48) };
}

export async function applySuggestion(suggestion: Suggestion, baseline: Routine) {
  return syncWrite(['routines', 'exercises', 'coachEdits', 'settings'], async () => {
    const current = await db.routines.get(suggestion.routineId);
    const entry = current?.exercises[suggestion.index];
    if (!current || !sameValue(current, baseline) || entry?.exerciseId !== suggestion.fromId
      || entry.progression === '531') throw new SyncError('STALE_PROPOSAL');
    const [from, to] = await db.exercises.bulkGet([suggestion.fromId, suggestion.toId]);
    const settings = await db.settings.get('app');
    const available = inventoryKeys(equipmentItems(settings).map(({ name }) => name));
    if (!from || !to || !fitsPlan(current,from,to,settings) || !compatible(from, to, available,hasDumbbellPair(equipmentItems(settings)),current.trainingVenue==='gym')||current.exercises.some(e=>e.exerciseId===to.id)) throw new SyncError('STALE_PROPOSAL');
    const exercises = current.exercises.map((item, index) => index === suggestion.index
      ? { ...item, exerciseId: to.id, targetWeightKg: undefined, trainingMaxKg: undefined, trainingMaxIncrementKg: undefined }
      : item);
    const after = { ...current, exercises, updatedAt: Math.max(Date.now(), current.updatedAt + 1) };
    const id = crypto.randomUUID();
    await db.routines.put(after);
    await db.coachEdits.put({ id, before: current, after });
    return id;
  });
}

export async function undoSuggestion(id: string) {
  await syncWrite(['routines', 'coachEdits'], async () => {
    const edit = await db.coachEdits.get(id);
    if (!edit) throw new SyncError('STALE_PROPOSAL');
    const current = await db.routines.get(edit.after.id);
    if (!current || !sameValue(current, edit.after)) throw new SyncError('STALE_PROPOSAL');
    await db.routines.put({ ...edit.before, updatedAt: Math.max(Date.now(), current.updatedAt + 1) });
    await db.coachEdits.delete(id);
  });
}
