import type { Exercise, MuscleGroup, Routine, Settings, WorkoutLog } from '@forja/core';
import { addDays, daysBetween } from '../../../../packages/core/src/date.ts';

type Catalog = ReadonlyMap<string, Pick<Exercise,'primaryMuscle'|'secondaryMuscles'>>;
type Strain = { last?:string; direct:number; indirect:number; difficult:Set<string> };
export type CycleStage = 'base' | 'build' | 'recovery' | 'early' | 'complete';
const bucket=(group:MuscleGroup)=>group==='lats'?'back':group;

// Transparent monitoring signals, not a medical score. Ignore warmups, work that
// wasn't completed and previous recovery targets. Count different training dates.
export function recentWork(logs:readonly WorkoutLog[],catalog:Catalog,through:string) {
  const start=addDays(through,-6);
  const result=new Map<MuscleGroup,Strain>();
  function muscle(group:MuscleGroup){
    const key=bucket(group);
    let current=result.get(key);
    if(!current){ current={direct:0,indirect:0,difficult:new Set()};result.set(key,current); }
    return current;
  }
  for(const log of logs){
    if(log.dateISO<start||log.dateISO>through)continue;
    for(const entry of log.entries){
      const movement=catalog.get(entry.exerciseId);
      if(!movement||movement.primaryMuscle==='cardio')continue;
      const done=entry.sets.filter(s=>s.done);
      if(!done.length)continue;
      const primary=muscle(movement.primaryMuscle);
      primary.direct+=done.length;
      if(!primary.last||primary.last<log.dateISO)primary.last=log.dateISO;
      for(const other of new Set((movement.secondaryMuscles??[]).map(bucket)))
        if(other!==bucket(movement.primaryMuscle))muscle(other).indirect+=done.length;
      if(entry.target?.recovery)continue;
      const goal=Number(entry.target?.reps?.split(/[–-]/)[0]);
      const missed=!entry.target?.unknown && goal>0 && done.some(s=>s.reps!==undefined&&s.reps<goal);
      if(missed||done.some(s=>s.effort?.rir===0||s.effort?.rpe===10))primary.difficult.add(log.dateISO);
    }
  }
  return result;
}

// Keep a stable stage for the entire seven-day window, based on the prior
// complete window only. No exercise, agenda, or workout log is rewritten.
export function cycleStatus(settings:Partial<Settings>|undefined,today:string,logs:readonly WorkoutLog[],catalog:Catalog) {
  const start=settings?.cycleStart;
  const weeks=settings?.cycleWeeks;
  if(!start||!weeks||today<start)return;
  const week=1+Math.floor(daysBetween(start,today)/7);
  const prior=addDays(start,(week-1)*7-1);
  const adaptive=!!settings?.cycleRoutineIds?.length;
  const difficult=week>1&&week<weeks&&adaptive
    ? [...recentWork(logs,catalog,prior)].filter(([,s])=>s.difficult.size>=2).map(([m])=>m):[];
  const stage:CycleStage=week>weeks?'complete':week===1?'base':week===weeks?'recovery':difficult.length>=2?'early':'build';
  return {week,weeks,stage,difficult,adaptive};
}

export function stageText(stage:CycleStage,en:boolean){
  return (en?{
    base:'Calibration · Confirm starting loads and leave reps in reserve.',
    build:'Progression · Reach the top of the range across all sets before increasing weight.',
    early:'Early recovery · Repeated misses or maximum effort in multiple groups. One set, no increases.',
    recovery:'Recovery · One set per movement. Keep more reps in reserve.',
    complete:'Cycle complete · Review the next block. Regular targets are active.',
  }:{
    base:'Calibração · Confira as cargas iniciais e deixe repetições em reserva.',
    build:'Progressão · Alcance o topo da faixa em todas as séries antes de subir a carga.',
    early:'Recuperação antecipada · Metas perdidas ou esforço máximo em vários grupos. Uma série, sem aumentos.',
    recovery:'Recuperação · Uma série por movimento e mais repetições em reserva.',
    complete:'Ciclo concluído · Revise o próximo bloco. As metas normais voltaram a valer.',
  })[stage];
}

export function sessionStage(routine:Routine,settings:Settings,today:string,logs:readonly WorkoutLog[],catalog:Catalog) {
  if(routine.trainingPhase===undefined||!settings.cycleRoutineIds?.includes(routine.id))return;
  return cycleStatus(settings,today,logs,catalog)?.stage;
}

export function effortNote(phase:number|undefined,light:boolean,en:boolean,base=false) {
  const effort=light?'4+':base?String((phase??0)+2):['1–2','2–3','3–4'][phase??0]??'1–2';
  return 'RIR '+effort+(en?' · Reps in reserve.':' · Repetições em reserva.');
}
