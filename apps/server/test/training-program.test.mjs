import assert from 'node:assert/strict';
import {test} from 'node:test';
import { SEED_EXERCISES } from '../../web/src/db/seed-exercises.ts';
import { eligiblePlanExercises, matchesPlanRole, planCandidates } from '../../web/src/lib/coach-catalog.ts';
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

import { trainingGoals,trainingRoles,roleFocus,adaptation,summarizeTraining } from '../../../packages/core/src/training.ts';
import { checkedPerformance } from '../src/training-program.mjs';
function request(goal,role,venue='home',trainingLevel='advanced'){
  const available=eligiblePlanExercises(fullCatalog,inventory,'full',venue==='home',venue,trainingLevel)
    .filter(e=>matchesPlanRole(e,role));
  const exercises=planCandidates(available,venue==='home'?names:[],[],new Set(),venue==='home');
  return {model:'fixture',goal,venue,trainingLevel,minutes:60,focus:roleFocus[role],exercises,
    week:{role,variant:0,days:3,previous:[],recovery:'normal'}};
}
function fixture(check=()=>{}){
  return createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},
    async generate(_model,system,input){
      check(input,system);
      return {name:'Teste',exercises:[{exerciseId:'unavailable'},...input.exercises.slice(-4).map(e=>({exerciseId:e.id,reps:95,sets:99,restSec:1}))]};
    }});
}

for(const goal of ['strength','hybrid','endurance'])for(const role of trainingRoles){
  test(goal+' / '+role+' respects role, prescription, time, recovery and equipment at home and gym',async()=>{
    for(const venue of ['home','gym']){
      const payload=request(goal,role,venue);
      const coach=fixture(input=>{
        assert.equal(input.week.role,role);
        assert.equal(input.goal,goal);
        assert.equal(input.performance,undefined);
      });
      for(let i=0;i<3;i++){
        payload.week.variant=i;
        if(i===2)payload.week.recovery='light';
        const result=await coach.plan(payload);
        assert.equal(result.week.phase,i);
        assert(result.estimatedMinutes<=payload.minutes);
        assert(result.exercises.length>=3);
        const movements=result.exercises.map(e=>payload.exercises.find(m=>e.exerciseId===m.id));
        assert(movements.every(Boolean));
        if(role==='full'){
          assert(movements.some(m=>['squat','lunge','hinge','leg-press','hip-extension'].includes(m.family)));
          assert(movements.some(m=>['chest-press','overhead-press'].includes(m.family)));
          assert(movements.some(m=>['row','vertical-pull'].includes(m.family)));
        }
        for(const [index,e] of result.exercises.entries()){
          assert(i===2?e.sets===1:e.sets>=2&&e.sets<=3);
          const m=movements[index];
          if(goal==='endurance'){
            if(m.family==='vertical-pull'&&m.resistance==='peso corporal')assert(e.reps<=6);
            else assert(e.reps>=15&&e.reps<=20);
          }else{
            if(index===0){assert(e.reps<=8&&e.reps>=4);assert(e.restSec>=120)}
            assert(e.reps<=(goal==='strength'?12:15));
          }
        }
        payload.week.previous.push({exercises:result.exercises});
      }
    }
  });
}

const summary={goal:'strength',role:'pull',sessions:3,completed:3,difficult:0,comfortable:2,plannedSets:21,doneSets:21};
test('bounded training counters, enforced scope, no arbitrary text, server computes trend',async()=>{
  const body=request('strength','pull');
  const performance={...summary,note:'ignored',trend:'consolidate'};
  assert.deepEqual(checkedPerformance(performance,'strength','pull'),{...summary,trend:'advance'});
  const coach=fixture((input,system)=>{
    assert.match(system,/Puxar/);
    assert.deepEqual(input.performance,{...summary,trend:'advance'});
  });
  await coach.plan({...body,performance});
  for(const invalid of [{goal:'muscle'},{role:'push'},{sessions:7},{doneSets:28},{comfortable:4},{difficult:1.2},{plannedSets:-1}]){
    await assert.rejects(coach.plan({...body,performance:{...performance,...invalid}}));
  }
  await assert.rejects(coach.plan({...body,week:{...body.week,role:'push'}}));
});

test('six comparable workouts only, effort is required for an increase, reset, recovery and missing history',()=>{
  const log=(rir,extra={})=>({trainingGoal:'strength',trainingRole:'pull',dateISO:'2026-12-16',createdAt:42,
    entries:[{target:{sets:1,reps:'5–7'},sets:[{done:true,reps:6,effort:{rir}}]}],...extra});
  const stats=(logs,since)=>summarizeTraining(logs,'strength','pull','2026-11-05','2026-12-16',since);
  const omit=[log(2,{trainingRole:'push'}),log(1,{trainingGoal:'hybrid'}),log(2,{dateISO:'2025-11-16'}),log(2,{dateISO:'2026-12-17'}),log(2,{trainingGoal:undefined})];
  const recovery=log(2);
  recovery.entries[0].target.recovery=true;
  assert.equal(stats([...omit,recovery]).sessions,0);
  assert.equal(stats([log(2),log(2)],42).sessions,0);
  assert.equal(stats(Array(9).fill(log(3))).sessions,6);
  assert.equal(adaptation(stats([log(2)])),'steady');
  assert.equal(adaptation(stats([log(),log()])),'steady');
  assert.equal(adaptation(stats([log(0),log(0)])),'consolidate');
  assert.equal(adaptation(stats([log(2),log(3)])),'advance');
});

test('20 minute shortcut in strength preserves three patterns and at least two minute main rests',async()=>{
  for(const venue of ['home','gym']){
    const body=request('strength','full',venue,'beginner');
    const plan=await fixture().plan({...body,minutes:20});
    assert(plan.estimatedMinutes<=20&&plan.exercises.length>=3);
    assert(plan.exercises.slice(0,3).every(e=>e.restSec>=120&&e.sets===2));
    await assert.rejects(fixture().plan({...body,minutes:15}),{code:'SESSION_DURATION_TOO_SHORT'});
  }
});

test('review preserves type and role, verifies bounded counters and drops untrusted fields',async()=>{
  const candidate={routineId:'r',index:0,fromId:'a',toId:'b',fromName:'Remada',toName:'Remada unilateral',goal:'strength',role:'pull'};
  const body={model:'fixture',start:'2026-12-10',end:'2026-12-16',workouts:2,sets:8,volume:40,
    candidates:[candidate],performance:[{...summary,notes:'private'}]};
  const coach=createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},
    async generate(_,system,input){
      assert.deepEqual(input.performance,[{...summary,trend:'advance'}]);
      assert.deepEqual(input.candidates,[candidate]);
      return {summary:'Revisado',suggestions:[{...candidate,kind:'replaceExercise',reason:'Compatível'}]};
    }});
  assert.equal((await coach.review(body)).suggestions[0].role,'pull');
  await assert.rejects(coach.review({...body,candidates:[{...candidate,role:'invalid'}]}),{code:'INVALID_DATA'});
  await assert.rejects(coach.review({...body,performance:[{...summary,sessions:100}]}),{code:'INVALID_DATA'});
});

test('gym rotates machine, bar and dumbbell bench, omitting inventory even if sent by a stale client',async()=>{
  const body=request('strength','push','gym');
  const coach=createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},
    async generate(_,system,input){
      assert.equal(input.inventory,undefined);
      assert.match(system,/Ignore totalmente o inventário/);
      return {name:'Supino',exercises:[{exerciseId:'supino-reto-barra',sets:3,reps:6,restSec:180}]};
    }});
  const ids=[];
  for(let i=0;i<3;i++){
    body.week.variant=i;
    const plan=await coach.plan({...body,inventory});
    ids.push(plan.exercises.map(e=>body.exercises.find(x=>x.id===e.exerciseId)).find(m=>m.family==='chest-press').resistance);
    body.week.previous.push({exercises:plan.exercises});
  }
  assert.deepEqual(ids,['maquina','barra reta','halter']);
  const mixed=request('hybrid','upper','gym');
  const first=body.week.previous[0].exercises.find(e=>body.exercises.find(m=>m.id===e.exerciseId).family==='chest-press');
  const next=await coach.plan({...mixed,gymPrevious:[first.exerciseId]});
  assert(next.exercises.some(e=>e.exerciseId==='supino-reto-barra'));
  await assert.rejects(coach.plan({...mixed,gymPrevious:['invalid']}),{code:'INVALID_DATA'});
});

test('gym six-day hypertrophy keeps A/B/C stable and respects exclusions',async()=>{
  const input=request('muscle','full','gym');
  input.week.days=6;
  input.rotation={weekdays:[1,2,3,4,5,6],cycleWeeks:6};
  const coach=createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},
    async generate(){return {blocks:['A','B','C'].map(block=>({block,exercises:[{exerciseId:'supino-reto-barra',reps:6}]}))}}});
  const {plans}=await coach.plan(input);
  const benches=plans.map(p=>p.exercises.map(e=>input.exercises.find(x=>x.id===e.exerciseId)).find(m=>m.family==='chest-press').resistance);
  assert.deepEqual(benches,['maquina','barra reta','halter','maquina','barra reta','halter']);
  for(const [index,day] of plans.entries()){
    assert.deepEqual(day.exercises,plans[index%3].exercises);
    assert(day.estimatedMinutes<=60);
  }
  const available=input.exercises.filter(e=>e.resistance!=='maquina');
  const limited=await coach.plan({...input,exercises:available});
  for(const p of limited.plans)assert(p.exercises.every(e=>available.some(m=>m.id===e.exerciseId)));
});

test('advice accepts only supported schedules and explicit context',async()=>{
  const good={goal:'strength',trainingLevel:'advanced',minutes:60,venue:'gym',days:[1,2,3]};
  const answer={split:'push-pull-legs',cycle:6,reason:'Alterna os padrões.'};
  const coach=createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},
    async generate(_,system,input){
      assert.deepEqual(input,{...good,choices:['full-body','upper-lower','push-pull-legs']});
      return {...answer,unexpected:'discard'};
    }});
  assert.deepEqual(await coach.advice({...good,inventory,privateNote:'omit',model:'fixture'}),answer);
  await assert.rejects(coach.advice({...good,model:'fixture',days:[1,1]}),{code:'INVALID_DATA'});
  answer.split='unavailable';
  await assert.rejects(coach.advice({...good,model:'fixture'}),{code:'INVALID_PROVIDER_RESPONSE'});
});

test('short sessions cover all goals, roles, levels, locations and six durations', async () => {
  const coach = fixture();
  let checked = 0;
  for (const venue of ['home','gym']) for (const level of ['beginner','intermediate','advanced']) {
    for (const role of trainingRoles) {
      const payload = request('strength', role, venue, level);
      const allowed = new Set(payload.exercises.map(e => e.id));
      for (const goal of trainingGoals) for (const minutes of [15,20,30,45,60,90]) {
        const minimum = goal === 'weight-loss' ? 30 : 20;
        const context = [venue, level, role, goal, minutes].join('/');
        const body = { ...payload, goal, minutes, fitDuration: true, week: { ...payload.week, days: 1 },
          cardioCandidates: [{id:'walk', name:'Caminhada'}] };
        checked++;
        if (minutes < minimum) {
          await assert.rejects(coach.plan(body), {code:'SESSION_DURATION_TOO_SHORT'}, context);
          continue;
        }
        const result = await coach.plan(body);
        assert(result.estimatedMinutes <= minutes && result.estimatedMinutes > 0, context);
        const moves = result.exercises;
        assert(moves.length >= 3, context);
        assert.equal(new Set(moves.map(e => e.exerciseId)).size, moves.length, context);
        for (const move of moves) {
          assert(allowed.has(move.exerciseId), context);
          assert(move.sets >= 2 && move.sets <= 4 && move.restSec >= 60, context);
          assert(move.reps >= 4 && move.reps <= 20, context);
        }
        assert.equal(result.cardio?.exerciseId, goal === 'weight-loss' ? 'walk' : undefined, context);
        if (role === 'full') {
          const families = moves.map(e => payload.exercises.find(m => m.id === e.exerciseId).family);
          for (const choices of [['squat','lunge','hinge','leg-press','hip-extension'],
            ['chest-press','overhead-press'], ['row','vertical-pull']]) {
            assert(families.some(family => choices.includes(family)), context);
          }
        }
      }
    }
  }
  assert.equal(checked, 1296);
});

test('time fitting never silently discards pinned movements', async () => {
  const body = request('muscle','full');
  const coach = fixture();
  const initial = await coach.plan({...body,minutes:90});
  const pins = initial.exercises.map(e => e.exerciseId);
  await assert.rejects(coach.plan({...body, minutes:20, pins, fitDuration:true}),
    {code:'SESSION_DURATION_TOO_SHORT'});
  await assert.rejects(coach.plan({...body,fitDuration:'yes'}),{code:'INVALID_DATA'});
});
