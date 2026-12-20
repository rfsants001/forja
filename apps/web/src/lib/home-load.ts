import { isCounterweight } from '../../../../packages/core/src/coach-movements.ts';
import type { Exercise, EquipmentItem, WorkoutLog, RoutineExercise, Prescription } from '@forja/core';
import { equipmentKey, exerciseRequirements, unitsPerItem, dumbbellHandle } from './equipment.ts';
import { needsDumbbellPair } from './home-exercises.ts';

// Weights in grams avoid accumulating floating point errors. One load per hand.
const adjustable=(name:string)=>equipmentKey(name).startsWith('barra ')||dumbbellHandle(name)||/ajust[aá]ve|mont[aá]ve|adjustable/i.test(name);
export function availableLoads(exercise: Exercise, inventory: readonly EquipmentItem[]) {
  return combinations(exercise,inventory,false);
}

// Added mass is deliberately separate from usable total loads when the empty
// handle/bar was never weighed. A missing base is never treated as a 0 kg bar.
export function loosePlates(exercise:Exercise, inventory:readonly EquipmentItem[]) {
  return combinations(exercise,inventory,true).filter(([kg])=>kg>0);
}

function combinations(exercise: Exercise, inventory: readonly EquipmentItem[], platesOnly:boolean) {
  const needs=exerciseRequirements(exercise);
  const key=needs.find(k=>['halter','barra ez','barra reta','barra hexagonal','kettlebell','anilha'].includes(k));
  const copies=key==='halter' && needsDumbbellPair(exercise,needs)?2:1;
  const counts=new Map<number,number>();
  const bases=new Map<number,number>();
  const plates=new Map<number,number>();
  for(const item of inventory) {
    const kind=equipmentKey(item.name);
    if(!item.quantity || !key)continue;
    const n=item.quantity*unitsPerItem(item.name);
    if(platesOnly && kind===key && adjustable(item.name) && !item.unitWeightKg)
      bases.set(0,(bases.get(0)??0)+n);
    if(!item.unitWeightKg)continue;
    const g=Math.round(item.unitWeightKg*1000);
    if(kind==='anilha')plates.set(g,(plates.get(g)??0)+n);
    if(platesOnly || kind!==key) continue;
    const table=adjustable(item.name)?bases:counts;
    table.set(g,(table.get(g)??0)+n);
  }
  const result=new Map<number,string>();
  for(const [weight,n] of counts) if(n>=copies) result.set(weight/1000,'');
  if(!bases.size)return [...result].sort(([a],[b])=>a-b);
  const sides=new Map<number,string>([[0,'']]);
  for(const [g,n] of [...plates].sort(([a],[b])=>b-a)) {
    const prior=[...sides];
    for(let i=1;i<=Math.min(30,Math.floor(n/(2*copies))) && sides.size<2048;i++){
      for(const [sum,parts] of prior) {
        const next=sum+g*i;
        if(!sides.has(next)) sides.set(next,[parts,i+' × '+g/1000+' kg'].filter(Boolean).join(' + '));
        if(sides.size>=2048) break;
      }
    }
  }
  for(const [base,n] of bases) if(n>=copies) for(const [side,parts] of sides){
    const total=(base+side*2)/1000;
    if(!result.has(total))result.set(total,parts);
  }
  return [...result].sort(([a],[b])=>a-b);
}

export function lastLoad(logs:readonly WorkoutLog[],id:string,routineId?:string) {
  // Prefer the same A/B/C block; fall back to the exercise history for a new routine.
  if(routineId){
    const scoped=latestMeasured(logs.filter(w=>w.routineId===routineId),id);
    if(scoped)return scoped;
  }
  return latestMeasured(logs,id);
}

function latestMeasured(logs:readonly WorkoutLog[], id:string){
  for(const row of [...logs].sort((a,b)=>b.dateISO.localeCompare(a.dateISO)||b.createdAt-a.createdAt)){
    const entry=row.entries.find(e=>e.exerciseId===id);
    if(entry?.target?.recovery)continue;
    const sets=entry?.sets.filter(s=>s.done&&s.weightKg!==undefined)??[];
    if(sets.length){
      const latest=sets[sets.length-1]!;
      return {...latest,routineId:row.routineId,
        minRir:Math.min(...sets.map(s=>s.effort?.rir??(10-(s.effort?.rpe??0)))),
        highEffort:sets.some(s=>(s.effort?.rir??10)<=1||(s.effort?.rpe??0)>=9)};
    }
  }
}


type ProgressionContext={
  exercise:Exercise; config:RoutineExercise; routineId:string; inventory:readonly EquipmentItem[];
  logs:readonly WorkoutLog[]; prescription:Prescription; min:number; max:number;
  en:boolean; phase?:number; recovery:boolean; calibration:boolean; strained:boolean;
};

// Confirm any progression against the actual working sets of this block. A
// heavier day cannot become the default load of a new light day by accident.
export function guidedLoad(ctx:ProgressionContext):Prescription {
  const {config,exercise,routineId,inventory,logs,prescription,min,max,en,phase,recovery,calibration,strained}=ctx;
  const assisted=isCounterweight(exercise.id);
  const home=!assisted&&!!config.homeLoad;
  const loads=home?availableLoads(exercise,inventory).map(([kg])=>kg):[];
  const previous=lastLoad(logs,exercise.id,routineId);
  const scoped=previous?.routineId===routineId;
  const measured=previous?.weightKg;
  const global=lastLoad(logs,exercise.id);
  const increment=config.incrementKg??2.5;
  const fatigue=strained||previous?.highEffort||global?.highEffort||((previous?.minRir??10)<(phase??0)+1);
  const goal=prescription.reason?.key;
  let weightKg=measured??prescription.weightKg;
  let reps=Math.max(min,Math.min(max,prescription.reps??min));
  let why=assisted?(en?'Confirm the last assistance.':'Confirme a última assistência.')
    :(en?'Confirm the last working weight.':'Confira a última carga de trabalho.');
  if(recovery||(!scoped && phase!==undefined && phase>0)){
    reps=min;
    weightKg=undefined;
    if(assisted && measured!==undefined){
      weightKg=measured+increment;
    }else if(measured!==undefined && measured>0){
      weightKg=home?loads.filter(kg=>kg<measured&&measured-kg<=increment+1e-6).at(-1):measured>increment?measured-increment:undefined;
    }
    why=assisted?(en?'Use more assistance to reduce effort.':'Use mais assistência para reduzir o esforço.')
      :en?'Use a lighter weight and verify the target effort.':'Use uma carga menor e confira o esforço proposto.';
  }else if(!scoped||measured===undefined){
    reps=min;
    why=en?'Calibrate the first set before starting.':'Calibre a primeira série antes de começar.';
  }else if(fatigue||calibration){
    reps=Math.min(reps,Math.max(min,previous?.reps??min));
    if(goal==='doubleWeight')reps=Math.min(max,previous?.reps??min);
    why=fatigue?(en?'Hold after high effort or repeated missed targets.':'Sem aumento após esforço alto ou metas perdidas.')
      :(en?'Calibration week. Repeat and confirm the effort.':'Semana de calibração. Repita e confira o esforço.');
  }else if(assisted && prescription.kind==='double' && !goal && prescription.weightKg!==undefined && prescription.weightKg>measured){
    weightKg=prescription.weightKg;
    reps=min;
    why=en?'Increase assistance after missed targets.':'Aumente a assistência após metas perdidas.';
  }else if(goal==='doubleWeight'){
    // Mixed weights or a newly increased set count require a full comparison first.
    const entry=[...logs].filter(w=>w.routineId===routineId).sort((a,b)=>b.dateISO.localeCompare(a.dateISO)||b.createdAt-a.createdAt)
      .flatMap(w=>w.entries).find(e=>e.exerciseId===exercise.id&&!e.target.recovery);
    const done=entry?.sets.filter(s=>s.done).slice(0,config.sets)??[];
    const complete=done.length===config.sets&&done.every(s=>s.weightKg===measured&&(s.reps??0)>=max);
    const next=assisted?Math.max(0,measured-increment):home?loads.find(kg=>kg>measured):measured+increment;
    const raise=complete&&next!==undefined&&next!==measured&&Math.abs(next-measured)<=increment+1e-6;
    weightKg=raise?next:measured;
    reps=raise?min:max;
    why=assisted?(raise
      ?(en?'Reduce assistance and restart the rep range.':'Diminua a assistência e retome o início da faixa.')
      :measured===0?(en?'No assistance left. Keep the movement unassisted.':'Assistência zerada. Mantenha o movimento sem ajuda.')
      :(en?'Confirm the same assistance on every set.':'Confirme a mesma assistência em todas as séries.'))
      :raise?(en?'All sets reached the top. Increase and restart the range.':'Todas as séries chegaram ao topo. Suba a carga e retome o início da faixa.')
      :!complete?(en?'Reach the top on every set at the same weight.':'Alcance o topo em todas as séries com a mesma carga.')
      :(en?'Stay at the top of the range until a compatible load is available.':'Mantenha o topo da faixa até confirmar uma carga compatível.');
  }else if(goal==='doubleReps'){
    why=assisted?(en?'Add one rep at the same assistance.':'Some uma repetição com a mesma assistência.')
      :(en?'Target met. Add a repetition before increasing weight.':'Meta cumprida. Some uma repetição antes de subir a carga.');
  }else if(goal==='doubleMiss'){
    why=en?'Repeat the target until all sets are complete.':'Repita a meta até completar todas as séries.';
  }
  if(home&&weightKg!==undefined&&!loads.includes(weightKg))weightKg=undefined;
  if(weightKg===undefined)why+=' '+(assisted?(en?'Select the assistance on the machine.':'Selecione a assistência na máquina.')
    :home&&!loads.length
    ?(en?'Check inventory and empty bar weights.':'Confira o inventário e o peso das barras vazias.')
    :(en?'Choose a compatible weight manually.':'Escolha uma carga compatível manualmente.'));
  return {...prescription,weightKg,reps,why,reason:undefined};
}
