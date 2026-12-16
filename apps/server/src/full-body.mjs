import { movementIdentity, movementFamilyFor, isUnilateralMovement } from '../../../packages/core/src/coach-movements.ts';
import { assert } from './storage.mjs';

// A short, repeatable rotation for frequent hypertrophy weeks. Slot order is
// priority when time is limited. A slot always refers to the submitted catalog.
const templates = [
  ['knee', 'vertical', 'chest', 'hamstrings', 'press', 'calves', 'biceps', 'triceps'],
  ['knee', 'row', 'chest', 'glutes', 'lateral', 'abs', 'triceps', 'biceps'],
  ['knee', 'vertical', 'chest', 'hamstrings', 'calves', 'glutes', 'biceps', 'triceps'],
];
// A home setup can use different grips between blocks, but keep them fixed on the repeat.
const preferences = [
  ['home-goblet-squat','barra-fixa','home-supine-floor-press','home-dumbbell-press','home-ez-curl','home-ez-floor-triceps','home-wrist-curl'],
  ['home-sumo-squat','home-ez-row','home-neutral-floor-press','home-lateral-raise','home-hammer-curl','home-overhead-triceps','home-wrist-extension'],
  ['home-dumbbell-reverse-lunge','home-chinup','home-supine-floor-press','home-dumbbell-curl','home-floor-triceps'],
];
const group = slot => ({ knee:'quads', vertical:'back', row:'back', press:'shoulders', lateral:'shoulders' })[slot] ?? slot;
const families = {
  knee:['squat','leg-press','lunge'], vertical:['vertical-pull','row'], row:['row','vertical-pull'],
  chest:['chest-press'], hamstrings:['hinge','leg-curl'], glutes:['hip-extension','hinge'],
  press:['overhead-press','lateral-raise'], lateral:['lateral-raise','overhead-press'],
  calves:['calf-raise'], biceps:['biceps-curl'], triceps:['triceps-extension'],
  abs:['core-flexion','core-stability'], forearms:['wrist-flexion','wrist-extension'],
};
const major = new Set(['chest-press','overhead-press','row','vertical-pull','squat','leg-press','lunge','hinge','hip-extension']);
const normal = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

export function frequentHypertrophy(input) {
  return input.goal==='muscle' && input.trainingLevel && input.week?.role==='full' && input.week.days>=4;
}

export function fullBodyBlock(input, model, limit) {
  const {variant,previous,days,recovery}=input.week;
  const reduced=recovery==='light';
  const period=days===4?2:3;
  const phase=variant%period;
  const compact=input.minutes<40;
  const requested=input.emphasis?.frequency==='daily' ? [...new Set(input.emphasis.requested)] : [];
  const prior=previous[variant-period]?.exercises;
  const template=templates[phase];
  const catalog=new Map(input.exercises.map(c=>[c.id,c]));
  const selected=[];
  const identities=new Set();
  const modelIDs=new Set(model.map(e=>e.exerciseId));
  const reference=input.reference?.exercises??[];
  const required=new Set(['knee', 'vertical', 'row', 'chest', ...requested]);
  const matches=(slot,c)=>{
    const muscle=group(slot);
    if(muscle==='back')return ['back','lats'].includes(c.muscle)&&families[slot].includes(c.family);
    if(slot==='knee')return ['quads','glutes'].includes(c.muscle)&&families.knee.includes(c.family);
    return c.muscle===muscle && !['front-raise','shrug','core-rotation'].includes(c.family)
      && (slot!=='chest'||c.family==='chest-press'||c.family==='chest-fly');
  };
  function choose(slot) {
    const preferred=slot==='knee' && phase===2 && !compact?['lunge','squat','leg-press']:
      slot==='forearms'&&phase===1?['wrist-extension','wrist-flexion']:families[slot];
    function score(c) {
      const rank=preferred.indexOf(c.family);
      const name=normal(c.name);
      const same=prior?.some(e=>e.exerciseId===c.id);
      const exact=reference.some(r=>normal(r.name)===name);
      const similar=reference.some(r=>c.family&&movementFamilyFor(r)===c.family);
      return (exact?200:similar?15:0)+(same?100:0)+(rank<0?0:32-9*rank)
        +(input.venue==='home'&&preferences[phase].includes(c.id)?14:0)
        +(group(slot)===c.muscle?4:0)+(modelIDs.has(c.id)?5:0)
        +(c.id.startsWith('home-')?7:0)+(c.id.startsWith('ds-')?-3:0)
        +(c.resistance==='anilha'&&slot==='biceps'?-20:0)
        +(c.resistance==='peso corporal'&&slot==='knee'?-10:0)
        +(c.resistance==='barra ez'&&['biceps','triceps','row'].includes(slot)?6:0)
        -(isUnilateralMovement(c)?(compact?30:4):0);
    }
    return input.exercises.filter(c=>matches(slot,c)&&!identities.has(movementIdentity(c)))
      .sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id))[0];
  }
  // A daily request takes an actual exercise slot, never credit from a secondary muscle.
  const order=[...new Set([...template.slice(0,3),...requested,...template.slice(3),'hamstrings','glutes','calves','abs','lateral'])];
  // Keep the two main patterns for the posterior chain, shoulders and calves
  // in the rotation even when all three arm groups were explicitly requested.
  const emphasisSlots=requested.filter(x=>!template.slice(0,6).includes(x)).length;
  const capacity=Math.min(10,Math.max(limit,(limit===8?6:4)+emphasisSlots));
  for(const slot of order){
    if(selected.length>=capacity)break;
    if(selected.some(s=>group(s.slot)===group(slot)))continue;
    const candidate=choose(slot);
    if(!candidate)continue;
    identities.add(movementIdentity(candidate));
    const main=major.has(candidate.family);
    const unilateral=isUnilateralMovement(candidate)||candidate.family==='lunge';
    const muscle=candidate.muscle;
    const standard=main?[8,10,10][phase]:['calves','forearms','abs','shoulders'].includes(muscle)?12:10;
    const matched=prior?.find(e=>e.exerciseId===candidate.id)??model.find(e=>e.exerciseId===candidate.id);
    const reps=Math.min(standard+2,Math.max(standard,matched?.reps??standard));
    // Spread volume across repeats, with more sets for less frequent slots.
    const three=days<=5 && main || phase===0 && slot==='hamstrings'
      || phase===1 && ['glutes','lateral'].includes(slot) || phase===2 && slot==='calves';
    const sets=reduced?1:requested.includes(slot)?2:three?3:2;
    const restSec=main?(compact?90:120):60;
    selected.push({slot,unilateral,priority:required.has(slot),entry:{exerciseId:candidate.id,sets,reps,restSec}});
  }
  const covered=slot=>selected.some(s=>s.slot===slot);
  assert(template.slice(0,3).every(covered)&&requested.every(covered),'PLAN_COMPOSITION_UNAVAILABLE',422);
  // Compounds precede isolation work.
  const rank=s=>template.slice(0,3).includes(s.slot)?0:major.has(catalog.get(s.entry.exerciseId).family)?1:2;
  selected.sort((a,b)=>rank(a)-rank(b));
  const seconds=()=>300+selected.reduce((sum,{entry:e,unilateral},i)=>
    sum+e.sets*((e.reps+2)*3*(unilateral?2:1)+e.restSec)-(i===selected.length-1?e.restSec:0),0);
  // Never fill an arbitrary exercise count by stripping the working sets.
  while(seconds()>input.minutes*60){
    const third=selected.findLast(s=>s.entry.sets>2);
    if(third){third.entry.sets=2;continue}
    const drop=selected.findLastIndex(s=>!s.priority);
    assert(drop>=0,'SESSION_DURATION_TOO_SHORT',422);
    selected.splice(drop,1);
  }
  const exercises=selected.map(s=>s.entry);
  const repeated=!!prior&&prior.length===exercises.length&&prior.every(e=>exercises.some(x=>x.exerciseId===e.exerciseId));
  const estimatedMinutes=Math.ceil(seconds()/60);
  assert(estimatedMinutes<=input.minutes,'SESSION_DURATION_TOO_SHORT',422);
  return {exercises,estimatedMinutes,week:{role:'full',variant,phase,variation:repeated?'repeat':variant?'exercises':'initial',
    changedExercises:exercises.filter(e=>!previous.at(-1)?.exercises.some(p=>p.exerciseId===e.exerciseId)).length}};
}
