import type { Exercise, MuscleGroup } from '@forja/core';
import type { CoachPlanResult } from '../lib/coach-plan';
import { muscleLabelI18n } from '../lib/labels';
import type { Group } from '../lib/weekly-extras';

type Props = {
  plans: CoachPlanResult[];
  catalog: readonly Exercise[];
  english: boolean;
  daily: Group[];
  minimum: number;
  hypertrophy: boolean;
  complete: boolean;
};

const bucket=(group:MuscleGroup)=>group==='lats'?'back':group;
const reference:MuscleGroup[]=['chest','back','quads','hamstrings','glutes','shoulders','calves'];

export function WeeklyVolume({plans,catalog,english,daily,minimum,hypertrophy,complete}:Props){
  const days=plans.filter(p=>p.exercises.length>0);
  if(!days.length)return null;
  const byId=new Map(catalog.map(e=>[e.id,e]));
  const muscles=new Set<MuscleGroup>([...daily,...(hypertrophy?reference:[])]);
  const stats=days.map(day=>{
    const direct=new Map<MuscleGroup,number>(),indirect=new Map<MuscleGroup,number>();
    for(const entry of day.exercises){
      const move=byId.get(entry.exerciseId);
      if(!move)continue;
      const key=bucket(move.primaryMuscle);
      muscles.add(key);
      direct.set(key,(direct.get(key)??0)+entry.sets);
      for(const other of new Set((move.secondaryMuscles??[]).map(bucket))){
        if(other!==key)indirect.set(other,(indirect.get(other)??0)+entry.sets);
      }
    }
    return {direct,indirect};
  });
  const label=(m:MuscleGroup)=>m==='back'?(english?'Back incl. lats':'Costas e dorsais'):muscleLabelI18n(m,english?'en':'pt');
  const totals=[...muscles].map(m=>{
    const direct=stats.reduce((n,d)=>n+(d.direct.get(m)??0),0);
    const indirect=stats.reduce((n,d)=>n+(d.indirect.get(m)??0),0);
    const fixed=daily.some(g=>g===m);
    const coverage=stats.filter(d=>(d.direct.get(m)??0)>=(fixed?minimum:1)).length;
    return {m,direct,indirect,fixed,coverage};
  });
  const below=totals.filter(t=>reference.includes(t.m)&&t.direct<10).map(t=>label(t.m));
  // Display the raw columns separately. Half credit is a planning heuristic
  // for the warning only, never a multiplier applied to logged training.
  const high=totals.filter(t=>t.direct>=18||t.direct+t.indirect/2>=18);
  const scale=Math.max(10,...totals.map(t=>t.direct));
  const count=days.reduce((n,day)=>n+day.exercises.reduce((sum,e)=>sum+e.sets,0),0);
  return <section className="weekly-volume">
    <h3>{complete?(english?'Weekly sets':'Séries na semana'):(english?'Partial volume':'Volume parcial')}</h3>
    <div className="dose-week">
      <strong>{count} {english?'strength sets':'séries de musculação'}</strong>
      <span>{days.map(p=>p.exercises.reduce((n,e)=>n+e.sets,0)).join(' · ')} {english?'by day':'por dia'}</span>
    </div>
    <p className="hint">{english?'Primary and secondary work are shown separately. Do not add the two columns.':'Diretas contam o músculo principal. Indiretas mostram participação secundária. Não some as duas colunas.'}</p>
    <table>
      <thead><tr><th scope="col">{english?'Muscle':'Grupo'}</th><th scope="col">{english?'Direct':'Diretas'}</th><th scope="col">{english?'Indirect':'Indiretas'}</th><th scope="col">{english?'Days':'Dias'}</th></tr></thead>
      <tbody>{totals.map(({m,direct,indirect,fixed,coverage})=>
        <tr key={m} data-muscle={m} className={fixed?'fixed-group':''}>
          <th scope="row">{label(m)}</th><td><span className="review-meter"><i aria-hidden style={{width:(100*direct/scale)+'%'}}/>{direct}</span></td><td>{indirect}</td><td>{coverage}/{days.length}</td>
        </tr>)}</tbody>
    </table>
    {high.length>0&&<details className="dose-alert">
      <summary>{english?'Review recovery':'Atenção à recuperação'} · {high.map(t=>label(t.m)).join(', ')}</summary>
      <p>{english?'Forja flags 18 direct sets or an equivalent estimate counting half of secondary work. This is a reminder, not an individual limit. If performance drops, reassess effort and volume.':
        'O aviso aparece com 18 séries diretas ou uma estimativa equivalente contando metade do trabalho indireto. É um lembrete do Forja. Se o desempenho cair, reavalie esforço e volume.'}</p>
    </details>}
    {daily.length>0&&<p className="hint">{english?'Highlighted days count sessions meeting the direct set minimum':'Nos grupos destacados, os dias contam apenas sessões com o mínimo de séries diretas'} · {minimum}</p>}
    {complete&&hypertrophy&&<>
      <p className="hint">{english?'About 10 weekly sets per group is a hypertrophy reference. Adjust for overlap and recovery.':'Cerca de 10 séries semanais por grupo é uma referência para hipertrofia. Considere também a sobreposição e sua recuperação.'} <a href="https://pubmed.ncbi.nlm.nih.gov/41843416/" target="_blank" rel="noreferrer">ACSM 2026</a></p>
      {below.length>0&&<p className="hint">{english?'Fewer than 10 direct sets':'Abaixo de 10 séries diretas'} · {below.join(', ')}. {english?'Review your priorities and available strength time.':'Revise as prioridades e o tempo disponível para musculação.'}</p>}
    </>}
  </section>;
}
