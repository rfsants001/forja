import { useState } from 'react';
import type { EquipmentItem, Exercise, WorkoutLog } from '@forja/core';
import { availableLoads, lastLoad, loosePlates } from '../lib/home-load';
import { movementFamily, resistance } from '../lib/coach-movements';
import { coachName } from '../lib/coach-names';
import { needsDumbbellPair } from '../lib/home-exercises';
import { exerciseRequirements } from '../lib/equipment';
import { minimizeChanges } from '../lib/plate-order';
import type { PlanExercise } from '../lib/coach-plan';

const accessory=new Set(['biceps-curl','triceps-extension','wrist-flexion','wrist-extension','lateral-raise','rear-delt-fly','calf-raise','chest-fly']);
type Props={en:boolean;items:PlanExercise[];catalog:Exercise[];inventory:EquipmentItem[];workouts:WorkoutLog[];apply:(items:PlanExercise[])=>void};

export function PlateOrder({en,items,catalog,inventory,workouts,apply}:Props){
  const [loads,setLoads]=useState<Record<string,string>>({});
  const rows=items.map(item=>{
    const e=catalog.find(m=>m.id===item.exerciseId);
    if(!e||!accessory.has(movementFamily(e)??''))return;
    const key=resistance(e);
    if(!key||!['halter','barra ez','barra reta','barra hexagonal'].includes(key))return;
    const full=availableLoads(e,inventory).filter(([,parts])=>!!parts);
    const choices=full.length?full:loosePlates(e,inventory);
    if(!choices.length)return;
    const previous=full.length?lastLoad(workouts,e.id)?.weightKg:undefined;
    const value=loads[e.id]??(choices.some(([kg])=>kg===previous)?String(previous):'');
    const selected=choices.find(([kg])=>String(kg)===value);
    const count=key==='halter'&&needsDumbbellPair(e,exerciseRequirements(e))?2:1;
    const setup=selected?[key,count,selected[0],selected[1]].join('/'):undefined;
    return {id:e.id,name:coachName(e,en),choices,value,setup,added:!full.length,count};
  });
  if(rows.filter(Boolean).length<2)return null;
  const {before,after,order}=minimizeChanges(rows.map(r=>r?.setup));
  return <details className="review-panel plate-order">
    <summary>{en?'Plan plate changes':'Planejar trocas de anilhas'}</summary>
    <p className="hint">{en?'Check setups for consecutive accessories. Last compatible loads are prefilled. The order changes only, not the loads.':'Confira a montagem de acessórios consecutivos. A última carga compatível vem preenchida. A sugestão altera somente a ordem, preservando cargas e descansos.'}</p>
    {rows.map(row=>row&&<label key={row.id}>{row.name} · {row.count}×
      {row.added?(en?' Added mass only':' Apenas anilhas'):(en?' Total per implement':' Total por barra ou halter')}
      <select value={row.value} onChange={event=>setLoads({...loads,[row.id]:event.target.value})}>
        <option value="">{en?'Choose setup':'Selecionar montagem'}</option>
        {row.choices.map(([kg,parts])=><option key={kg} value={kg}>{kg} kg · {parts} {en?'per side':'por lado'}</option>)}
      </select></label>)}
    {rows.some(r=>r&&!r.setup)?<p className="hint">{en?'Select each setup to compare.':'Selecione as montagens para comparar.'}</p>:
      <><p role="status">{en?'Setup changes':'Trocas de montagem'} · {before} → {after}</p>
      {after<before?<><p>{order.map(i=>rows[i]?.name).filter(Boolean).join(' → ')}</p>
        <button type="button" className="btn ghost" onClick={()=>apply(order.map(i=>items[i]!))}>{en?'Apply order to block':'Aplicar ordem ao bloco'}</button></>:
        <p className="hint">{en?'Keep the current order.':'Mantenha a ordem atual.'}</p>}</>}
  </details>
}
