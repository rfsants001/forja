import { gymChoices } from './gym-rotation.mjs';
import { movementIdentity, movementFamilyFor, isUnilateralMovement } from '../../../packages/core/src/coach-movements.ts';
import { assert } from './storage.mjs';

// A short, repeatable rotation for frequent hypertrophy weeks. Slot order is
// priority when time is limited. A slot always refers to the submitted catalog.
const templates = [
  ['knee', 'vertical', 'chest', 'hamstrings', 'press', 'calves', 'biceps', 'triceps'],
  ['knee', 'row', 'chest', 'glutes', 'lateral', 'hamstrings', 'triceps', 'biceps'],
  ['knee', 'vertical', 'chest', 'glutes', 'calves', 'abs', 'biceps', 'triceps'],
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

// Choose which two blocks will share each accessory group from the model's
// joint proposal. Each combination preserves two exposures per ABC rotation.
export function accessoryLayout(input, choices) {
  if(input.week.days<5||input.emphasis?.requested.includes('calves'))return;
  const catalog=new Map(input.exercises.map(e=>[e.id,e.muscle]));
  const selected=['A','B','C'].map(key=>new Set((choices.get(key)??[]).map(e=>catalog.get(e.exerciseId))));
  const groups=['hamstrings','glutes','calves'];
  let best;
  let bestScore=-1;
  for(const ab of groups)for(const bc of groups){
    if(ab===bc)continue;
    const ac=groups.find(m=>m!==ab&&m!==bc);
    const layout=[[ab,ac],[bc,ab],[bc,ac]];
    const score=layout.reduce((n,row,i)=>n+row.filter(m=>selected[i].has(m)).length,0);
    if(score>bestScore){bestScore=score;best={hamstrings:ab,glutes:bc,calves:ac};}
  }
  return best;
}

// Compare complete rotations after time fitting. Each candidate still uses the
// normal catalog, daily priorities and set rules. Repeats reuse the winner.
export function balancedBlocks(input,choices,limit,period){
  const layout=accessoryLayout(input,choices);
  const muscle=new Map(input.exercises.map(e=>[e.id,e.muscle==='lats'?'back':e.muscle]));
  const original=[],options=[];
  for(let variant=0;variant<period;variant++){
    const data={...input,week:{...input.week,variant,previous:[...original]}};
    const make=(priority,short)=>fullBodyBlock(data,choices.get('ABC'[variant])??[],limit,layout,priority,short);
    const base=make();
    original.push(base);
    const candidates=new Map([[JSON.stringify(base.exercises),base]]);
    if(input.week.recovery!=='light'&&(input.minutes<55||input.pins?.length)){
      for(const priority of ['hamstrings','glutes','lateral','calves','press']){
        for(const short of input.minutes>=40&&input.minutes<45?[false,true]:[false]){
          const plan=make(priority,short);
          const key=JSON.stringify(plan.exercises);
          if(!candidates.has(key))candidates.set(key,plan);
        }
      }
    }
    options.push([...candidates.values()]);
  }
  let best=original,bestScore=-Infinity;
  function evaluate(blocks){
    const weekly=new Map(),present=new Set(),sets=[];
    let score=0;
    for(const [i,block] of blocks.entries()){
      const copies=Math.ceil((input.week.days-i)/period);
      let total=0;
      for(const ex of block.exercises){
        const m=muscle.get(ex.exerciseId);
        weekly.set(m,(weekly.get(m)??0)+copies*ex.sets);
        total+=ex.sets;
        present.add(ex.exerciseId);
      }
      sets.push(total);
      score+=block.week.accepted*2+(block===original[i]?3:0);
      if(block.exercises.some(e=>e.restSec>=120))score+=2;
    }
    for(const id of input.pins??[])if(present.has(id))score+=5000;
    for(const key of ['quads','back','chest','hamstrings','glutes','shoulders','calves','biceps','triceps']){
      const n=weekly.get(key)??0;
      score+=(n?500:0)+Math.min(n,10)*3;
    }
    if(period===3)score-=Math.max(0,sets[2]-sets[0])*40+Math.max(0,sets[2]-sets[1])*20;
    if(score>bestScore){bestScore=score;best=blocks}
  }
  for(const a of options[0])for(const b of options[1]){
    if(period===2)evaluate([a,b]);
    else for(const c of options[2])evaluate([a,b,c]);
  }
  return best;
}

export function fullBodyBlock(input, model, limit, layout, priority,short=false) {
  const {variant,previous,days,recovery}=input.week;
  const reduced=recovery==='light';
  const period=days===4?2:3;
  const phase=variant%period;
  const compact=input.minutes<40;
  const requested=input.emphasis?.frequency==='daily' ? [...new Set(input.emphasis.requested)] : [];
  const prior=previous[variant-period]?.exercises;
  // Reserve the shortest day for a smaller number of bilateral movements.
  const template=templates[phase].map(slot=>layout?.[slot]??slot);
  const periodized=days>=5;
  const core=['home-reverse-crunch','home-plank','home-side-plank'][phase];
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
    const preferred=slot==='knee' && phase===2?['squat','leg-press','lunge']:
      slot==='forearms'&&phase===1?['wrist-extension','wrist-flexion']:families[slot];
    function score(c) {
      const rank=preferred.indexOf(c.family);
      const name=normal(c.name);
      const same=prior?.some(e=>e.exerciseId===c.id);
      const exact=reference.some(r=>normal(r.name)===name);
      const similar=reference.some(r=>c.family&&movementFamilyFor(r)===c.family);
      const suggested=modelIDs.has(c.id);
      const recentlyUsed=previous.slice(0,phase).some(day=>day.exercises.some(e=>e.exerciseId===c.id));
      // A model choice can override equipment preferences, but not an exact repeat, a
      // reference or the rotation of core work when the same drill was already used.
      return (input.pins?.includes(c.id)&&!recentlyUsed?600:0)+(exact?400:similar?15:0)+(same?300:0)+(rank<0?0:32-9*rank)
        +(suggested?70:0)+(slot==='abs'&&c.id===core?60:0)
        -(recentlyUsed?(slot==='abs'?180:12):0)
        +(input.venue==='home'&&preferences[phase].includes(c.id)?14:0)
        +(group(slot)===c.muscle?4:0)
        +(c.id.startsWith('home-')?7:0)+(c.id.startsWith('ds-')?-3:0)
        +(c.resistance==='anilha'&&slot==='biceps'?-20:0)
        +(c.resistance==='peso corporal'&&slot==='knee'?-10:0)
        +(c.resistance==='barra ez'&&['biceps','triceps','row'].includes(slot)?6:0)
        -((isUnilateralMovement(c)||c.family==='lunge')?(compact||phase===2?40:4):0);
    }
    const candidates=input.exercises.filter(c=>matches(slot,c)&&!identities.has(movementIdentity(c)));
    if(slot==='forearms' && !prior && !candidates.some(c=>input.pins?.includes(c.id))){
      const used = previous.slice(0,phase).flatMap(day=>day.exercises)
        .map(entry=>catalog.get(entry.exerciseId)).filter(c=>c?.muscle==='forearms');
      // A unilateral copy takes longer without changing wrist direction or
      // equipment. Keep the bilateral version for compact sessions.
      const bilateral=compact?candidates.filter(c=>!isUnilateralMovement(c)):[];
      const available=bilateral.length?bilateral:candidates;
      const fresh=available.filter(c=>!used.some(old=>old.family===c.family && old.resistance===c.resistance));
      const pool=fresh.length?fresh:available;
      const last=used.at(-1)?.family;
      const alternate=pool.filter(c=>c.family && c.family!==last && preferred.includes(c.family));
      return (alternate.length?alternate:pool).sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id))[0];
    }
    // Prefer a bridge or thrust over a third Romanian deadlift.
    const bridges=slot==='glutes'?candidates.filter(c=>c.family==='hip-extension'):[];
    const pool=bridges.length?bridges:candidates;
    const first=pool.sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id))[0];
    // Keep the chosen implement and the repeatable ABC structure. A provider
    // repeating the same home press cannot hide another available grip.
    if(input.venue==='home' && slot==='chest' && phase>0 && !prior && !reference.length
        && first?.family==='chest-press' && !input.pins?.includes(first.id)){
      const used=previous.slice(0,phase).flatMap(day=>day.exercises)
        .map(e=>catalog.get(e.exerciseId)).filter(c=>c?.family==='chest-press');
      const alreadyUsed=c=>used.some(old=>movementIdentity(old)===movementIdentity(c));
      if(alreadyUsed(first)){
        const alternatives=pool.filter(c=>c.family===first.family && c.resistance===first.resistance
          && !alreadyUsed(c) && (!isUnilateralMovement(c) || (phase===2 && input.minutes>=50)));
        if(alternatives.length)return alternatives[0];
      }
    }
    if(input.venue!=='gym'||prior||!first)return first;
    const press=slot==='chest'&&!input.pins?.includes(first.id)?pool.find(e=>e.family==='chest-press'):undefined;
    return gymChoices(input,press??first,pool,previous);
  }
  // A daily request takes an actual exercise slot, never credit from a secondary muscle.
  const order=[...new Set([...template.slice(0,3),...requested,...(priority?[priority]:[]),...template.slice(3),'hamstrings','glutes','calves','abs','lateral'])];
  // Keep the two main patterns for the posterior chain, shoulders and calves
  // in the rotation even when all three arm groups were explicitly requested.
  const emphasisSlots=requested.filter(x=>!template.slice(0,6).includes(x)).length;
  const base=Math.min(10,Math.max(limit,(limit===8?6:4)+emphasisSlots));
  const capacity=phase===2 ? Math.max(3+requested.length,Math.min(9,base)) : base;
  for(const slot of order){
    if(selected.length>=capacity)break;
    if(selected.some(s=>group(s.slot)===group(slot)))continue;
    const candidate=choose(slot);
    if(!candidate)continue;
    identities.add(movementIdentity(candidate));
    const main=major.has(candidate.family);
    const unilateral=isUnilateralMovement(candidate)||candidate.family==='lunge';
    const muscle=candidate.muscle;
    const bodyweight=main&&['peso corporal','barra fixa','paralelas'].includes(candidate.resistance);
    // A fixed resistance cannot be made easier by prescribing twice as many reps.
    const standard=bodyweight?[6,5,4][phase]:main?[6,9,12][phase]:['calves','forearms','abs','shoulders'].includes(muscle)?12:10;
    const matched=prior?.find(e=>e.exerciseId===candidate.id)??model.find(e=>e.exerciseId===candidate.id);
    const reps=bodyweight?standard:Math.min(standard+(main?1:2),Math.max(standard,matched?.reps??standard));
    // Move work towards A and B. C has no third sets. Never trim the daily dose to
    // meet a time budget. When a week is explicitly reduced, use one set instead.
    const three=phase===0 && template.slice(3,6).includes(slot)
      || phase===1 && slot===template[3] || !periodized && main;
    const sets=reduced?1:requested.includes(slot)?2:three?3:2;
    const restSec=main?(compact?90:short?[105,105,90][phase]:[135,120,90][phase]):60;
    const dose=candidate.timed ? {seconds:30} : {reps};
    selected.push({slot,unilateral,priority:required.has(slot),entry:{exerciseId:candidate.id,sets,...dose,restSec}});
  }
  const covered=slot=>selected.some(s=>s.slot===slot);
  assert(template.slice(0,3).every(covered)&&requested.every(covered),'PLAN_COMPOSITION_UNAVAILABLE',422);
  // Compounds precede isolation work.
  const rank=s=>template.slice(0,3).includes(s.slot)?0:major.has(catalog.get(s.entry.exerciseId).family)?1:2;
  const orderOf=s=>model.findIndex(e=>e.exerciseId===s.entry.exerciseId);
  const modelRank=s=>orderOf(s)<0?Infinity:orderOf(s);
  selected.sort((a,b)=>rank(a)-rank(b)||modelRank(a)-modelRank(b));
  const seconds=()=>300+selected.reduce((sum,{entry:e,unilateral},i)=>
    sum+e.sets*((e.seconds??(e.reps+2)*3*(unilateral?2:1))+e.restSec)-(i===selected.length-1?e.restSec:0),0);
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
  const fromModel=exercises.filter(e=>modelIDs.has(e.exerciseId)).map(e=>e.exerciseId);
  return {exercises,estimatedMinutes,week:{role:'full',variant,phase,accepted:fromModel.length,fromModel,variation:repeated?'repeat':variant?'exercises':'initial',
    changedExercises:exercises.filter(e=>!previous.at(-1)?.exercises.some(p=>p.exerciseId===e.exerciseId)).length}};
}
