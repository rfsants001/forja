import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { readAgenda } from '../lib/agenda-versions';
import { targetRange } from '../lib/coach-plan';
import { workingTime, type Day } from '../lib/week-review';
import { coachName } from '../lib/coach-names';
import { useT } from '../lib/i18n';
import { usesExternalLoad } from '../lib/coach-plan';
import type { Exercise } from '@forja/core';

export function WeekDiff({days,catalog,en,progress,maxReps}:{days:Day[];catalog:Exercise[];en:boolean;progress:boolean;maxReps:number}){
  const t=useT();
  const before=useLiveQuery(async()=>{
    const {days,routines}=await readAgenda();
    const ids=[...new Set(routines.flatMap(r=>r.exercises.map(e=>e.exerciseId)))];
    const movements=(await db.exercises.bulkGet(ids)).flatMap(x=>x?[x]:[]);
    return {days,routines,movements};
  },[]);
  if(!before?.routines.length)return null;
  const lib=new Map([...before.movements,...catalog].map(e=>[e.id,e]));
  const name=(id:string)=>lib.has(id)?coachName(lib.get(id)!,en):id;
  const kept=before.days.filter(d=>d.routineId&&!days.some(day=>day.weekday===d.weekday));
  return <details className="review-panel week-compare">
    <summary>{en?'Compare with current schedule':'Comparar com a agenda atual'}</summary>
    <p className="hint">{en?'Previous times are estimates. The last schedule is saved locally.':'Tempos anteriores estimados. A versão atual fica salva neste aparelho.'}</p>
    {kept.length>0&&<p>{en?'Unchanged days':'Dias mantidos'} · {kept.map(d=>t('wd.short.'+d.weekday)).join(', ')}</p>}
    {days.map(day=>{
      const prev=before.routines.find(r=>r.id===before.days.find(d=>d.weekday===day.weekday)?.routineId);
      const next=day.result;
      if(!next)return null;
      const prior=prev?.exercises??[];
      const strength=prior.filter(x=>lib.get(x.exerciseId)?.mode!=='cardio');
      const cardio=prior.filter(x=>lib.get(x.exerciseId)?.mode==='cardio').reduce((n,x)=>n+(x.targetSec??0)*x.sets/60,0);
      const time=Math.ceil(workingTime(strength.map(e=>({...e,restSec:e.restSec??0,seconds:e.targetSec,reps:parseInt(e.targetReps??'0')||0})),before.movements,prev?.trainingPhase!==undefined)+cardio);
      const old=new Map(prior.map(e=>[e.exerciseId,e.sets+' × '+(e.targetReps??(e.targetSec??0)+' s')]));
      const fresh=new Map(next.exercises.map(e=>{
        const meta=lib.get(e.exerciseId);
        const goal=e.seconds?e.seconds+' s':progress&&meta&&usesExternalLoad(meta)?targetRange(e.reps??0,maxReps):String(e.reps);
        return [e.exerciseId,e.sets+' × '+goal];
      }));
      if(next.cardio)fresh.set(next.cardio.exerciseId,'1 × '+next.cardio.seconds+' s');
      const diff=[...new Set([...old.keys(),...fresh.keys()])].filter(id=>old.get(id)!==fresh.get(id));
      return <div key={day.weekday} className="review-diff">
        <b>{t('wd.short.'+day.weekday)} · {strength.reduce((n,e)=>n+e.sets,0)} → {next.exercises.reduce((n,e)=>n+e.sets,0)} {en?'sets':'séries'} · {time} → {next.estimatedMinutes} min</b>
        {diff.map(id=><p className="hint" key={id}>{name(id)} · {old.get(id)??'—'} → {fresh.get(id)??'—'}</p>)}
        {!diff.length&&<p className="hint">{en?'Same targets':'Metas mantidas'}</p>}
      </div>
    })}
  </details>
}
