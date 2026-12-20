import type { Exercise, MuscleGroup, Weekday } from '@forja/core';
import type { CoachPlanResult, PlanExercise } from './coach-plan';
import { isUnilateralMovement } from '../../../../packages/core/src/coach-movements.ts';
import { movementFamily } from './coach-movements.ts';

export type Day={label:string;weekday?:Weekday;result?:CoachPlanResult;error?:string;savedId?:string;scheduled?:'yes'|'skipped'};
export function groupDays(days:Day[]){
  const blocks=new Map<string,number[]>();
  for(const [i,d] of days.entries()){
    const r=d.result;
    const key=r?.week?.phase===undefined?String(i):JSON.stringify([d.label,r.week.phase,r.exercises,r.cardio,r.estimatedMinutes,r.effortNote]);
    const list=blocks.get(key)??[];
    list.push(i);blocks.set(key,list);
  }
  return [...blocks.values()];
}
export function reviewWeek(days:Day[],catalog:Exercise[],pins:string[],daily:string[],minimum:number,budget:number){
  const ids=new Map(catalog.map(e=>[e.id,e]));
  const direct=new Set<string>(),seen=new Set<string>();
  const invalid=new Set<number>(),overtime=new Set<number>();
  for(const [idx,d] of days.entries()){
    const r=d.result;
    if(!r){invalid.add(idx);continue}
    if(!r.exercises.length){if(!r.cardio)invalid.add(idx);continue}
    const totals=new Map<string,number>(),used=new Set<string>();
    for(const item of r.exercises){
      const meta=ids.get(item.exerciseId);
      if(!meta||used.has(item.exerciseId)||item.sets<1){invalid.add(idx);continue}
      used.add(item.exerciseId);
      seen.add(item.exerciseId);
      const group=meta.primaryMuscle==='lats'?'back':meta.primaryMuscle;
      direct.add(group);
      totals.set(group,(totals.get(group)??0)+item.sets);
    }
    if(daily.some(g=>(totals.get(g)??0)<minimum))invalid.add(idx);
    if(r.estimatedMinutes===undefined||r.estimatedMinutes>budget)overtime.add(idx);
  }
  const missing=pins.filter(id=>!seen.has(id));
  const major:MuscleGroup[]=['chest','back','quads','hamstrings','glutes','shoulders','calves'];
  return {missing,invalid,overtime,gaps:major.filter(g=>!direct.has(g)),valid:!invalid.size&&!overtime.size&&!missing.length};
}
export function workingTime(items:PlanExercise[],catalog:readonly Exercise[],block:boolean){
  if(!items.length)return 0;
  const byId=new Map(catalog.map(e=>[e.id,e]));
  let seconds=300;
  for(const [i,item] of items.entries()){
    const move=byId.get(item.exerciseId);
    const both=move&&(isUnilateralMovement(move)||(block&&movementFamily(move)==='lunge'));
    seconds+=item.sets*((item.seconds??((item.reps??0)+(block?2:0))*3*(both?2:1))+item.restSec);
    if(i===items.length-1)seconds-=item.restSec;
    else if(!block)seconds+=Math.max(0,25-item.restSec);
  }
  return Math.ceil(seconds/60);
}

export function editedPlan(plan:CoachPlanResult,items:PlanExercise[],catalog:Exercise[],en:boolean){
  const fromModel=plan.week?.fromModel?.filter(id=>items.some(item=>item.exerciseId===id));
  const block=plan.week?.phase!==undefined;
  const minutes=workingTime(items,catalog,block)+(plan.cardio?.seconds??0)/60;
  return {...plan,summary:en?'Adjusted locally. Check the new prescription.':'Alterado no aparelho. Confira as novas metas.',
    exercises:items,estimatedMinutes:minutes,referenceComparison:undefined,
    week:plan.week?{...plan.week,variation:'exercises' as const,accepted:fromModel?.length,fromModel}:undefined};
}
