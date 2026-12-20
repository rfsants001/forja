import { addDays, adaptation, summarizeTraining, type TrainingGoal, type TrainingRole, type WorkoutLog, type Settings, type Exercise } from '@forja/core';
import { usesExternalLoad, type CoachPlanResult } from './coach-plan';
import { workingTime } from './week-review';

export function trainingStats(logs:WorkoutLog[],settings:Settings|undefined,goal:TrainingGoal,role:TrainingRole,today:string){
  const data=summarizeTraining(settings?.adaptTraining===false?[]:logs,goal,role,addDays(today,-41),today,settings?.trainingMemorySince);
  return {goal,role,...data};
}
export type Stats=ReturnType<typeof trainingStats>;
export function sharedStats(stats:Stats,settings?:Settings){
  if(settings?.adaptTraining!==false&&settings?.shareTrainingSummary===true&&stats.sessions)return stats;
}

// Keep the proposed plan immutable. Repeated days use the original prescription.
export function adaptDraft(plan:CoachPlanResult,stats:Stats,catalog:Exercise[],minutes:number,en:boolean,progress:boolean){
  const trend=adaptation(stats);
  if(trend==='steady'||(trend==='advance'&&!progress))return plan;
  const items=plan.exercises.map(e=>({...e}));
  let note='';
  if(trend==='consolidate'){
    const item=items.find(e=>e.sets>2&&!e.seconds);
    if(item){
      item.sets--;
      note=en?'One fewer set after recent difficulty.':'Uma série a menos após dificuldades recentes.';
    }else{
      const move=items.find(e=>e.reps&&e.reps>(stats.goal==='endurance'?15:stats.goal==='strength'||stats.goal==='hybrid'?4:6)&&e.reps!==8);
      if(move?.reps){move.reps--;note=en?'One fewer rep after recent difficulty.':'Uma repetição a menos após dificuldades recentes.'}
    }
  }else{
    const index=items.findIndex((e,i)=>{
      const ex=catalog.find(m=>m.id===e.exerciseId);
      const cap=stats.goal==='strength'||(stats.goal==='hybrid'&&i<2)?(e.reps!<8?7:11):
        stats.goal==='endurance'||stats.goal==='muscle'?19:14;
      return e.reps&&e.reps<cap&&ex&&usesExternalLoad(ex);
    });
    if(index>=0){
      items[index]!.reps!++;
      note=en?'One extra rep on a weighted movement after consistent sessions.':'Uma repetição a mais em um movimento com carga após sessões consistentes.';
    }
  }
  if(!note)return plan;
  const block=plan.week?.phase!==undefined;
  const estimate=workingTime(items,catalog,block)+(plan.cardio?.seconds??0)/60;
  if(estimate>minutes)return plan;
  return {...plan,exercises:items,estimatedMinutes:Math.ceil(estimate),summary:plan.summary+' '+note};
}
