import { isCounterweight, nextPrescription, parseRepsRange, type Exercise, type Routine, type RoutineExercise, type Settings, type WorkoutLog } from '@forja/core';
import { coachName } from './coach-names';
import { guidedLoad } from './home-load';
import { effortNote, type CycleStage } from './training-cycle';
import { equipmentItems } from './equipment';
import type { ActiveExercise } from '../store/session';

export function progressionHistory(workouts: WorkoutLog[]) {
  return workouts.map(w=>({...w,entries:w.entries.filter(e=>!e.target.recovery)}));
}

export function completedPlan(log: WorkoutLog) {
  return log.entries.length>0 && log.entries.every(e=>!e.target.unknown && e.target.sets>0 &&
    e.sets.filter(s=>s.done).length>=e.target.sets && e.sets.every(s=>s.done));
}

export function buildActiveExercise(config: RoutineExercise, exercise: Exercise, workouts: WorkoutLog[], routineId: string, settings: Settings,
  phase:Routine['trainingPhase'],stage:CycleStage|undefined,strained:boolean): ActiveExercise {
  const adaptive=phase!==undefined && exercise.mode!=='cardio' && (!config.progression||['double','off'].includes(config.progression));
  const recovery=adaptive&&(stage==='recovery'||stage==='early');
  const calibration=adaptive&&stage==='base';
  let prescription = nextPrescription({ workouts, config, routineId });
  if((config.homeLoad||adaptive||isCounterweight(exercise.id))&&config.progression==='double'&&config.targetReps){
    const {min,max}=parseRepsRange(config.targetReps);
    prescription=guidedLoad({config,exercise,logs:workouts,routineId,inventory:config.homeLoad?equipmentItems(settings):[],min,max,
      prescription,en:settings.lang==='en',phase,recovery,calibration,strained});
  }else if(recovery){
    prescription={...prescription,weightKg:undefined,reason:undefined,
      why:settings.lang==='en'?'Use an easy effort.':'Mantenha o esforço leve.'};
  }
  const mainSets = prescription.mainSets;
  const isReps = exercise.mode === 'reps';
  const reps = isReps ? prescription.reps ?? (config.targetReps ? parseRepsRange(config.targetReps).min : undefined) : undefined;
  const sec = isReps ? undefined : prescription.sec ?? config.targetSec;
  const distanceM = exercise.mode === 'cardio' ? config.targetDistanceM : undefined;
  const speedKmh = exercise.mode === 'cardio' ? config.targetSpeedKmh : undefined;
  const weightKg = isReps && mainSets === undefined ? (recovery || isCounterweight(exercise.id) ? prescription.weightKg : config.targetWeightKg ?? prescription.weightKg) : undefined;
  const count = recovery?1:mainSets?.length ?? config.sets;
  return {
    exerciseId: exercise.id,
    name: coachName(exercise,settings.lang==='en'),
    mode: exercise.mode,
    restSec: config.restSec,
    targetSecMax: config.targetSecMax,
    note: (recovery||calibration||(adaptive&&!config.note))&&isReps?effortNote(phase,recovery,settings.lang==='en',calibration):config.note,
    supersetGroup: config.supersetGroup,
    prescription,
    target: {
      sets: count,
      ...(recovery?{recovery:true as const}:{}),
      policy: config.progression ?? 'off',
      reps: mainSets === undefined && reps !== undefined ? String(reps) : undefined,
      sec, distanceM, speedKmh, weightKg, mainSets,
      cycleWeek: prescription.cycleWeek,
      baseTrainingMaxKg: config.trainingMaxKg,
      trainingMaxKg: prescription.trainingMaxKg,
    },
    sets: Array.from({ length: count }, (_, index) => ({
      reps: mainSets?.[index]?.reps ?? reps,
      weightKg: mainSets?.[index]?.weightKg ?? weightKg,
      sec, distanceM, speedKmh, done: false,
    })),
  };
}
