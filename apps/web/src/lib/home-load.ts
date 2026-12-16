import type { Exercise, EquipmentItem, WorkoutLog } from '@forja/core';
import { equipmentKey, exerciseRequirements, unitsPerItem, dumbbellHandle } from './equipment.ts';
import { needsDumbbellPair } from './home-exercises.ts';

// Weights in grams avoid accumulating floating point errors. One load per hand.
export function availableLoads(exercise: Exercise, inventory: readonly EquipmentItem[]) {
  const needs=exerciseRequirements(exercise);
  const key=needs.find(k=>['halter','barra ez','barra reta','barra hexagonal','kettlebell','anilha'].includes(k));
  const copies=key==='halter' && needsDumbbellPair(exercise,needs)?2:1;
  const counts=new Map<number,number>();
  const bases=new Map<number,number>();
  const plates=new Map<number,number>();
  for(const item of inventory) {
    const kind=equipmentKey(item.name);
    if(!item.unitWeightKg || !item.quantity || !key)continue;
    const g=Math.round(item.unitWeightKg*1000);
    const n=item.quantity*unitsPerItem(item.name);
    if(kind==='anilha')plates.set(g,(plates.get(g)??0)+n);
    if(kind!==key) continue;
    const table=kind.startsWith('barra ')||dumbbellHandle(item.name)||/ajust[aá]ve|mont[aá]ve|adjustable/i.test(item.name)?bases:counts;
    table.set(g,(table.get(g)??0)+n);
  }
  const result=new Map<number,string>();
  for(const [weight,n] of counts) if(n>=copies) result.set(weight/1000,'');
  if(!bases.size)return [...result].sort(([a],[b])=>a-b);
  const sides=new Map<number,string>([[0,'']]);
  for(const [g,n] of plates) {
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
    const sets=entry?.sets.filter(s=>s.done&&s.weightKg!==undefined)??[];
    if(sets.length){
      const latest=sets[sets.length-1]!;
      return {...latest,highEffort:sets.some(s=>(s.effort?.rir??10)<=1||(s.effort?.rpe??0)>=9)};
    }
  }
}
