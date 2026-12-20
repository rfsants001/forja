import assert from 'node:assert/strict';
import {test} from 'node:test';
import { SEED_EXERCISES } from '../../web/src/db/seed-exercises.ts';
import { eligiblePlanExercises, matchesPlanRole, planCandidates } from '../../web/src/lib/coach-catalog.ts';
import { homeMovements } from '../../web/src/lib/home-exercises.ts';
import { minimizeChanges } from '../../web/src/lib/plate-order.ts';
import { lockBackup, unlockBackup } from '../../web/src/lib/backup-envelope.ts';
import { createCoach } from '../src/coach.mjs';
const inventory = [
  { id: 'dumbbells', name: 'barra de haltere (haltere customizado com anilhas)', quantity: 2 },
  { id: 'ez', name: 'Barra W', quantity: 1 },
  { id: 'pullup', name: 'Barra fixa', quantity: 1 },
  { id: 'plates-3', name: 'Anilhas', quantity: 4, unitWeightKg: 3 },
  { id: 'plates-4', name: 'Anilhas', quantity: 4, unitWeightKg: 4 },
  { id: 'plates-5', name: 'Anilhas', quantity: 4, unitWeightKg: 5 },
  { id: 'plates-10', name: 'Anilhas', quantity: 2, unitWeightKg: 10 },
  { id: 'handles', name: 'suporte para flexão', quantity: 2 },
];
const names = inventory.map(({ name }) => name);

const catalog = SEED_EXERCISES.map(exercise => ({ ...exercise, createdAt: 0, updatedAt: 0 }));
const { createRequire } = await import('node:module');
const dataset = createRequire(import.meta.url)('../../web/src/data/exercises.generated.json');
const fullCatalog = [...catalog, ...dataset];
const allArms=['biceps','triceps','forearms'];
function weeklyFixture(venue='home',days=6){
  const available=eligiblePlanExercises(fullCatalog,inventory,'full',venue==='home',venue,'advanced').filter(e=>matchesPlanRole(e,'full'));
  const requested=[...allArms,'abs'];
  for(const id of ['home-plank','home-side-plank'])available.push(homeMovements.get(id));
  const keep=new Set(['home-plank','home-side-plank','home-reverse-crunch','home-weighted-glute-bridge','home-dumbbell-rdl','home-standing-calf']);
  for(const g of requested)keep.add(available.find(e=>e.primaryMuscle===g).id);
  const exercises=planCandidates(available,venue==='home'?names:[],[],keep,venue==='home');
  return {model:'fixture',goal:'muscle',venue,trainingLevel:'advanced',minutes:60,focus:'full',exercises,
    week:{role:'full',variant:0,days,previous:[],recovery:'normal'},emphasis:{frequency:'daily',requested,volume:[]},
    rotation:{weekdays:[1,2,3,4,5,6,0].slice(0,days),cycleWeeks:6}};
}

function weeklyCoach(generate){
  return createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},generate});
}


test('64 full body scenarios preserve daily sets and strength time, with explicit refusal on infeasible days',async()=>{
const result=[];
const coach=weeklyCoach(async(_m,_s,input)=>({blocks:['A','B','C'].map((block,i)=>({block,exercises:[
 {exerciseId:['home-goblet-squat','home-sumo-squat','home-goblet-squat'][i],reps:6+i*3},
 {exerciseId:['home-ez-curl','home-hammer-curl','home-dumbbell-curl'][i],reps:10},
 {exerciseId:input.exercises.find(e=>e.muscle==='biceps').id,reps:10}
]}))}));
for(const venue of ['home','gym'])for(const days of [4,5,6,7])for(const minutes of [20,30,35,40,45,50,60,75]){
 const body=weeklyFixture(venue,days); body.minutes=minutes;
 const s={venue,days,minutes};
 try{
  const {plans}=await coach.plan(body);
  const totals={};s.sets=[];s.times=[];s.daily=true;
  for(const day of plans){
    const byGroup={};
    for(const e of day.exercises){
      const m=body.exercises.find(c=>c.id===e.exerciseId).muscle;
      totals[m]=(totals[m]||0)+e.sets;byGroup[m]=(byGroup[m]||0)+e.sets;
    }
    s.daily&&=body.emphasis.requested.every(g=>byGroup[g]===2);
    s.sets.push(day.exercises.reduce((n,e)=>n+e.sets,0));
    s.times.push(day.estimatedMinutes);
  }
  s.over=s.times.some(t=>t>minutes);
  s.noLower=days>4&&s.sets[2]>=s.sets[0];
  s.higher=days>4&&s.sets[2]>s.sets[0];
  s.totals=totals;
 }catch(e){s.error=e.code||e.message}
 result.push(s)
}
assert.equal(result.length,64);
for(const row of result){
  if(row.minutes===20){assert.equal(row.error,'SESSION_DURATION_TOO_SHORT');continue}
  assert.equal(row.error,undefined);
  assert(row.daily&&!row.over&&!row.higher);
  assert.equal(row.sets.length,row.days);
  if(row.days===6&&row.minutes===40){
    for(const m of ['hamstrings','shoulders','glutes','calves'])assert(row.totals[m]>0,m);
  }
}
});

test('encrypted backups isolate incorrect passwords and malformed input',async()=>{
  const pass='offline test 123!';
  const json='{"data":{"private":"test marker"}}';
  const locked=await lockBackup(json,pass);
  assert(!locked.includes('test marker'));
  assert.equal(await unlockBackup(locked,pass),json);
  await assert.rejects(unlockBackup(locked,'incorrect'));
  await assert.rejects(unlockBackup(locked.slice(0,-20),pass));
  const broken=JSON.parse(locked);
  broken.data=broken.data.slice(4);
  await assert.rejects(unlockBackup(JSON.stringify(broken),pass));
  await assert.rejects(lockBackup(json,'short'));
});

test('setup order preserves barriers and only combines equivalent accessory setups',()=>{
  const blocks=[undefined,'A','B','A',undefined,'A','C','B','C'];
  const {before,after,order}=minimizeChanges(blocks);
  assert.deepEqual(order,[0,1,3,2,4,5,6,8,7]);
  assert.equal(before,5);assert.equal(after,3);
});
