import { movementIdentity, isUnilateralMovement } from '../../../packages/core/src/coach-movements.ts';

const tools=['maquina','barra reta','halter','polia','smith machine','barra ez','kettlebell'];
const rotate=new Set(['chest-press','overhead-press','row','vertical-pull','squat','biceps-curl','triceps-extension','chest-fly','lateral-raise','calf-raise']);
const benches=['ds-0577','ds-0576','supino-reto-barra','ds-0025','supino-halter','ds-0289'];
const benchScore=e=>benches.includes(e.id)?0:/incline|decline|inclinad|declinad|close|wide|hammer|standing|seated|floor|chão|chao|push.up/i.test(e.name)?2:1;

// Rank equipment for each movement using only earlier drafts of this week.
// Different names for the same lift do not count as a new implement.
export function gymChoices(input,original,candidates,previous){
  if(input.venue!=='gym'||!original||!rotate.has(original.family))return original;
  const byId=new Map(input.exercises.map(e=>[e.id,e]));
  const used=(input.gymPrevious?.length?input.gymPrevious:previous.flatMap(day=>day.exercises.map(e=>e.exerciseId)))
    .map(id=>byId.get(id)).filter(e=>e&&e.family===original.family);
  const fixed=input.pins??[];
  const options=candidates.filter(c=>c.family===original.family&&c.muscle===original.muscle
    &&tools.includes(c.resistance)&&!isUnilateralMovement(c));
  const pinned=candidates.find(c=>fixed.includes(c.id)&&c.family===original.family&&c.muscle===original.muscle&&!used.some(x=>x.id===c.id));
  if(pinned)return pinned;
  const bench=original.family==='chest-press';
  if(!options.length||(!bench&&!tools.includes(original.resistance)))return original;
  if(!bench&&!used.some(e=>e.resistance===original.resistance))return original;
  const basic=options.filter(c=>benchScore(c)===0);
  const pool=bench&&basic.length>=2?basic:options;
  const last=c=>used.findLastIndex(e=>e.resistance===c.resistance);
  return pool.sort((a,b)=>last(a)-last(b)
    ||(bench?benchScore(a)-benchScore(b):0)
    ||tools.indexOf(a.resistance)-tools.indexOf(b.resistance)
    ||Number(b.id===original.id)-Number(a.id===original.id))[0];
}

export function rotateGymSession(entries,input){
  if(input.venue!=='gym')return;
  const byId=new Map(input.exercises.map(e=>[e.id,e]));
  const seen=new Set();
  for(const entry of entries){
    const original=byId.get(entry.exerciseId);
    if(!original.family||seen.has(original.family))continue;
    seen.add(original.family);
    const taken=new Set(entries.filter(e=>e!==entry).map(e=>movementIdentity(byId.get(e.exerciseId))));
    const options=input.exercises.filter(e=>!taken.has(movementIdentity(e)));
    const pick=gymChoices(input,original,options,input.week?.previous??[]);
    entry.exerciseId=pick.id;
  }
}
