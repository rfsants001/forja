import type { WorkoutLog } from './types.js';

export const trainingGoals=['strength','muscle','hybrid','endurance','general','weight-loss'] as const;
export type TrainingGoal=typeof trainingGoals[number];
export const trainingRoles=['full','upper','lower','push','pull','legs'] as const;
export type TrainingRole=typeof trainingRoles[number];
export type TrainingTags={trainingVenue?:'home'|'gym';trainingGoal?:TrainingGoal;trainingRole?:TrainingRole};
export type Adaptation='steady'|'consolidate'|'advance';

export const goalRanges:Record<TrainingGoal,readonly [number,number]>={
  strength:[4,8],muscle:[6,20],hybrid:[4,15],endurance:[15,20],general:[6,15],'weight-loss':[6,15]
};
export const roleFocus:Record<TrainingRole,'full'|'upper'|'lower'>={
  full:'full',upper:'upper',lower:'lower',push:'upper',pull:'upper',legs:'lower'
};

export interface TrainingSummary {
  sessions:number;
  completed:number;
  difficult:number;
  comfortable:number;
  plannedSets:number;
  doneSets:number;
}
export function adaptation(data:TrainingSummary):Adaptation {
  if(data.sessions<2)return 'steady';
  if(data.difficult>=2||data.doneSets*4<data.plannedSets*3)return 'consolidate';
  return !data.difficult&&data.completed===data.sessions&&data.comfortable>=2?'advance':'steady';
}

// Use only a few comparable sessions. Neither an unrecorded effort nor a
// partially completed set is evidence that an increase is warranted.
export function summarizeTraining(logs:readonly WorkoutLog[],goal:TrainingGoal,role:TrainingRole,start:string,end:string,after=0){
  const result:TrainingSummary={sessions:0,completed:0,difficult:0,comfortable:0,plannedSets:0,doneSets:0};
  const relevant=logs.filter(w=>w.trainingGoal===goal&&w.trainingRole===role&&w.createdAt>after&&w.dateISO>=start&&w.dateISO<=end)
    .sort((a,b)=>b.dateISO.localeCompare(a.dateISO)||b.createdAt-a.createdAt);
  for(const log of relevant){
    const entries=log.entries.filter(e=>!e.target.unknown&&typeof e.target.reps==='string'&&e.target.sets>0);
    if(!entries.length||entries.some(e=>e.target.recovery))continue;
    let planned=0,done=0,hard=false,comfortable=true;
    for(const e of entries){
      const goal=Number.parseInt(e.target.reps!,10);
      if(!Number.isFinite(goal)||goal<=0)continue;
      planned+=e.target.sets;
      for(const s of e.sets.filter(s=>s.done).slice(0,e.target.sets)){
        done++;
        const effort=s.effort;
        const raw=effort?.rir??(typeof effort?.rpe==='number'?10-effort.rpe:undefined);
        const rir=typeof raw==='number'&&raw>=0&&raw<=10?raw:undefined;
        if((s.reps!==undefined&&s.reps<goal)||rir===0)hard=true;
        if(rir===undefined||rir<2||(s.reps??0)<goal)comfortable=false;
      }
    }
    if(!done||result.plannedSets+planned>10000)continue;
    result.sessions++;
    result.plannedSets+=planned;
    result.doneSets+=done;
    if(done===planned)result.completed++;
    if(hard)result.difficult++;
    else if(done===planned&&comfortable)result.comfortable++;
    if(result.sessions===6)break;
  }
  return result;
}
