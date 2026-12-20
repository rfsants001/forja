import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEED_EXERCISES } from '../../web/src/db/seed-exercises.ts';
import { eligiblePlanExercises, matchesPlanRole, planCandidates } from '../../web/src/lib/coach-catalog.ts';
import { equipmentNames, suggestEquipment, recognizedEquipment, equipmentKey, exerciseRequirements, hasDumbbellPair, inventoryKeys, supportsEquipment } from '../../web/src/lib/equipment.ts';
import { isCoachWorkingExercise } from '../../../packages/core/src/coach-exercises.ts';
import { availableLoads,lastLoad,guidedLoad,loosePlates } from '../../web/src/lib/home-load.ts';
import { homeMovements, pairedDumbbellExercises } from '../../web/src/lib/home-exercises.ts';
import { recentWork, cycleStatus, sessionStage } from '../../web/src/lib/training-cycle.ts';
import { createCoach } from '../src/coach.mjs';
import { exerciseIdentity } from '../src/week-programming.mjs';

test('movement families preserve genuine grip, support and exercise variants', () => {
  const key = (name, family = 'biceps-curl') => exerciseIdentity({ name, family, resistance: 'halter' });
  const curls = ['Rosca direta', 'Rosca martelo', 'Rosca inversa', 'Rosca concentrada', 'Rosca Scott'];
  assert.equal(new Set(curls.map(name => key(name))).size, curls.length);
  assert.equal(key('Rosca martelo'), key('Hammer curl'));
  assert.equal(key('Rosca martelo'), key('Rosca martelo pesada com pausa no topo'));
  assert.equal(key('Rosca direta'), key('Dumbbell biceps curl'));
  assert.notEqual(key('Pull-up pegada larga', 'vertical-pull'), key('Chin-up pegada supinada', 'vertical-pull'));
  assert.notEqual(key('Desenvolvimento Arnold', 'overhead-press'), key('Desenvolvimento com halteres', 'overhead-press'));
  assert.notEqual(key('Afundo lateral', 'lunge'), key('Afundo reverso', 'lunge'));
  assert.equal(key('Supino com halter', 'chest-press'), key('Dumbbell bench press', 'chest-press'));
});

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
const available = inventoryKeys(names);
const catalog = SEED_EXERCISES.map(exercise => ({ ...exercise, createdAt: 0, updatedAt: 0 }));
const candidates = (role) => {
  const focus = role === 'legs' ? 'lower' : 'upper';
  const eligible = eligiblePlanExercises(catalog, inventory, focus, true, 'home', 'advanced').filter(exercise => matchesPlanRole(exercise, role));
  assert(eligible.every(exercise => supportsEquipment(exerciseRequirements(exercise), available)));
  return planCandidates(eligible, names, [], undefined, true);
};

for (const id of ['ollama', 'codex-cli', 'compatible']) {
  test(id + ': advanced home Pull/Push/Legs A/B retains eight exercises with dumbbells, EZ bar, pull-up bar and plates', async () => {
    const coach = createCoach({ id,
      async listModels() { return { available: true, models: ['fixture'] }; },
      async generate(_model, _system, input) {
        assert(input.exercises.every(exercise => isCoachWorkingExercise(exercise, 'advanced')));
        return { name: 'Home workout', summary: 'A stale model explanation of the initial order',
          exercises: input.exercises.slice(0, 3).map(({ id }) => ({ exerciseId: id, sets: 3, reps: 8, restSec: 90 })) };
      },
    });
    const prior = new Map();
    for (const role of ['pull', 'push', 'legs', 'pull', 'push', 'legs']) {
      const previous = prior.get(role) ?? [];
      const exercises = candidates(role);
      const plan = await coach.plan({ model: 'fixture', goal: 'muscle', venue: 'home', trainingLevel: 'advanced',
        focus: role === 'legs' ? 'lower' : 'upper', minutes: 75, exercises,
        week: { role, variant: previous.length, previous } });
      assert.equal(plan.exercises.length, 8);
      const first = exercises.find(({ id }) => id === plan.exercises[0].exerciseId);
      assert(plan.summary.startsWith('Comece por ' + first.name + '.'));
      assert(!plan.summary.includes('stale model explanation'));
      if (role === 'pull') {
        const families = plan.exercises.map(({ exerciseId }) => exercises.find(({ id }) => id === exerciseId).family);
        assert(families.includes('row') && families.includes('vertical-pull'));
      }
      if(previous.length)assert.notDeepEqual(plan.exercises.map(e=>e.exerciseId).sort(),previous[0].exercises.map(e=>e.exerciseId).sort());
      assert.equal(new Set(plan.exercises.map(({ exerciseId }) => exerciseIdentity(exercises.find(({ id }) => id === exerciseId)))).size, 8);
      assert(plan.estimatedMinutes <= 75);
      prior.set(role, [...previous, { exercises: plan.exercises }]);
    }
  });
}

test('pull admits rear delts without admitting shoulder presses', async () => {
  const coach = createCoach({ id: 'fixture', async listModels() { throw new Error('must not call model'); } });
  await assert.rejects(coach.plan({ model: 'fixture', goal: 'muscle', venue: 'home', trainingLevel: 'advanced',
    focus: 'upper', minutes: 75, exercises: [...candidates('pull'), candidates('push').find(({ family }) => family === 'overhead-press')],
    week: { role: 'pull', variant: 0, previous: [] } }), { code: 'INVALID_DATA' });
});

test('the user’s adjustable dumbbell handles and push-up supports are recognized without renaming', () => {
  assert.equal(equipmentKey(inventory[0].name), 'halter');
  assert.equal(equipmentKey('barra de haltere'), 'halter');
  assert.equal(equipmentKey('suporte para flexão'), 'apoio de flexao');
  assert(hasDumbbellPair(inventory));
  assert(available.has('halter') && available.has('apoio de flexao'));
  assert.equal(equipmentKey('barra W'), 'barra ez');
  const customCurl = { ...homeMovements.get('home-dumbbell-curl'), name: 'Rosca com barra de haltere', equipment: ['barra de haltere'] };
  assert.deepEqual(exerciseRequirements(customCurl), ['halter']);
  const noPlates = inventory.filter(item => equipmentKey(item.name) !== 'anilha');
  assert(!inventoryKeys(noPlates.map(({ name }) => name)).has('halter'));
  assert(!hasDumbbellPair(noPlates));
});

test('unassisted pull-up aliases do not become extra exercises by switching equipment labels', () => {
  assert.equal(exerciseIdentity({ name: 'Barra Fixa (Puxada)', family: 'vertical-pull', resistance: 'barra fixa' }),
    exerciseIdentity({ name: 'pull-up', family: 'vertical-pull', resistance: 'peso corporal' }));
});

test('the real home catalog filter respects inventory quantities and absent fixtures', () => {
  const single = inventory.map(item => item.id === 'dumbbells' ? { ...item, quantity: 1 } : item);
  assert.equal(hasDumbbellPair(single), false);
  const eligible = eligiblePlanExercises(catalog, single, 'full', true, 'home');
  assert(eligible.length > 0);
  assert(eligible.every(exercise => !pairedDumbbellExercises.has(exercise.id)));
  assert(eligible.every(exercise => !exerciseRequirements(exercise).some(key => ['banco', 'banco inclinado', 'rack', 'barra reta', 'polia', 'maquina'].includes(key))));
  const withoutBar = single.filter(item => item.id !== 'pullup');
  assert(eligiblePlanExercises(catalog, withoutBar, 'upper', true, 'home').every(exercise => !exerciseRequirements(exercise).includes('barra fixa')));
  assert(matchesPlanRole(homeMovements.get('home-rear-delt-fly'), 'pull'));
  assert(!matchesPlanRole(homeMovements.get('home-dumbbell-press'), 'pull'));
});

// Regressions from the 2026-12-01 home review: real inventory names, registered supports and loaded variants.
const { createRequire } = await import('node:module');
const dataset = createRequire(import.meta.url)('../../web/src/data/exercises.generated.json');
const fullCatalog = [...catalog, ...dataset];
const homeEligible = (items, level = 'intermediate', focus = 'full') => eligiblePlanExercises(fullCatalog, items, focus, true, 'home', level);
const inv = (...entries) => entries.map(([name, quantity, unitWeightKg], index) => ({ id: 'r' + index, name, quantity, unitWeightKg }));

test('common inventory names are recognized and a named pair counts as two dumbbells', () => {
  for (const name of ['Par de halteres', '2 halteres de 8kg', 'Halteres 10 kg cada', 'Pair of dumbbells']) assert.equal(equipmentKey(name), 'halter', name);
  for (const name of ['Elásticos de resistência', 'Mini band', 'Kit de elásticos']) assert.equal(equipmentKey(name), 'elastica', name);
  assert.equal(equipmentKey('Kettlebell de 16 kg'), 'kettlebell');
  assert(hasDumbbellPair(inv(['Par de halteres', 1])));
  assert(hasDumbbellPair(inv(['2 halteres de 8kg', 1])));
  assert(!hasDumbbellPair(inv(['Halteres', 1])));
  assert(!hasDumbbellPair(inv(['Paralelas', 1])));
});

test('registered bench, band and kettlebell open vetted catalog rows without assuming other supports', () => {
  const names = (items) => new Set(homeEligible(items).map(({ name }) => name.toLowerCase()));
  const dumbbells = names(inv(['Halteres', 2]));
  const bench = names(inv(['Halteres', 2], ['Banco regulável', 1]));
  for (const name of ['dumbbell incline bench press', 'dumbbell bench press']) {
    assert(bench.has(name), name);
    assert(!dumbbells.has(name), name);
  }
  for (const name of dumbbells) {
    assert(!/\b(seated|lying|incline|decline|preacher|bench|cable|machine)\b/.test(name) || /\b(floor|chao|standing)\b/.test(name), name);
  }
  const band = homeEligible(inv(['Elástico', 1]));
  assert(band.filter(({ equipment }) => equipment.some(key => equipmentKey(key) === 'elastica')).length >= 20);
  const kettlebell = homeEligible(inv(['Kettlebell', 1, 16]));
  assert(kettlebell.some(({ name }) => /kettlebell goblet squat/i.test(name)));
  assert(!kettlebell.some(({ name }) => /\b(snatch|clean|jerk|renegade|alternating|double)\b/i.test(name)));
  const single = homeEligible(inv(['Halteres', 1]));
  assert(!single.some(({ id, name }) => id.startsWith('ds-') && /^dumbbell (?!.*\b(one arm|single|goblet|concentration)\b)/i.test(name)
    && /\b(bench press|bent over row|shrug)\b/i.test(name)));
});

test('past beginner, loaded variants replace unloaded regressions and full-body keeps two lower patterns', async () => {
  const items = inv(['Par de halteres', 1, 10]);
  const eligible = homeEligible(items);
  for (const id of ['home-wall-pushup', 'home-air-squat', 'home-reverse-lunge']) assert(!eligible.some(exercise => exercise.id === id), id);
  assert(homeEligible(items, 'beginner').some(({ id }) => id === 'home-air-squat'));
  assert(homeEligible(inv(), 'intermediate').some(({ id }) => id === 'home-air-squat'));
  const options = planCandidates(eligible, items.map(({ name }) => name), [], undefined, true);
  const coach = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
    async generate(_model, _system, input) {
      return { name: 'Casa', summary: 's', exercises: input.exercises.slice(0, 2).map(({ id }) => ({ exerciseId: id, sets: 3, reps: 10, restSec: 90 })) };
    } });
  const plan = await coach.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'intermediate', focus: 'full', minutes: 60, exercises: options });
  const byId = new Map(options.map(option => [option.id, option]));
  const chosen = plan.exercises.map(({ exerciseId }) => byId.get(exerciseId));
  assert(chosen.filter(({ muscle }) => ['quads', 'glutes', 'hamstrings'].includes(muscle)).length >= 2);
  assert(chosen.every(({ resistance }) => resistance !== 'peso corporal'), chosen.map(({ name }) => name).join(', '));
});

test('imperfect model output is repaired instead of failing the generation', async () => {
  const items = inv(['Halteres', 2]);
  const options = planCandidates(homeEligible(items), items.map(({ name }) => name), [], undefined, true);
  const outputs = [
    (list) => list.slice(0, 4).map(({ id }) => ({ exerciseId: id, sets: 7, reps: 30, restSec: 10 })),
    (list) => [{ exerciseId: 'not-in-the-list', sets: 3, reps: 10, restSec: 90 }, ...list.slice(0, 2).map(({ id }) => ({ exerciseId: id, sets: '3', reps: '12', restSec: 90 }))],
    (list) => [list[0], list[0], list[1]].map(({ id }) => ({ exerciseId: id, sets: 3, reps: 10, restSec: 90 })),
    (list) => list.slice(0, 12).map(({ id }) => ({ exerciseId: id, sets: 3, reps: 10, restSec: 90 })),
  ];
  for (const output of outputs) {
    const coach = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
      async generate(_model, _system, input) { return { summary: 's', exercises: output(input.exercises) }; } });
    const plan = await coach.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'intermediate', focus: 'full', minutes: 60, exercises: options });
    assert.equal(plan.exercises.length, 6);
    assert.equal(plan.name, 'Treino');
    assert(plan.exercises.every(({ exerciseId, sets, reps, restSec }) => options.some(({ id }) => id === exerciseId)
      && sets >= 2 && sets <= 4 && reps >= 6 && reps <= 20 && restSec >= 60 && restSec <= 240));
  }
  const empty = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
    async generate() { return { name: 'x', summary: 's', exercises: [{ exerciseId: 'nope', sets: 3, reps: 10, restSec: 90 }] }; } });
  await assert.rejects(empty.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'intermediate', focus: 'full', minutes: 60, exercises: options }),
    { code: 'INVALID_PROVIDER_RESPONSE' });
});

test('a held-plate squat gives way to dumbbell squats and completed exercises follow the model prescription', async () => {
  const handles = inv(['Barra de halter (rosca para anilhas)', 2], ['Anilhas', 4, 5], ['Anilhas', 2, 10]);
  assert(!homeEligible(handles, 'advanced').some(({ id }) => id === 'home-plate-squat'));
  assert(homeEligible(inv(['Anilhas', 2, 10]), 'advanced').some(({ id }) => id === 'home-plate-squat'));
  const eligible = homeEligible(handles, 'advanced', 'full').filter(exercise => matchesPlanRole(exercise, 'legs'));
  const options = planCandidates(eligible, handles.map(({ name }) => name), [], undefined, true);
  const coach = createCoach({ id: 'fixture', async listModels() { return { available: true, models: ['m'] }; },
    async generate(_model, _system, input) {
      const pick = input.exercises.filter(({ muscle }) => muscle !== 'calves').slice(0, 3);
      return { name: 'Pernas', summary: 's', exercises: pick.map(({ id }) => ({ exerciseId: id, sets: 4, reps: 10, restSec: 120 })) };
    } });
  const plan = await coach.plan({ model: 'm', goal: 'muscle', venue: 'home', trainingLevel: 'advanced', focus: 'lower', minutes: 90,
    exercises: options, week: { role: 'legs', variant: 0, previous: [] } });
  const byId = new Map(options.map(option => [option.id, option]));
  const calf = plan.exercises.find(({ exerciseId }) => byId.get(exerciseId).muscle === 'calves');
  assert(calf, 'legs keep a calf slot');
  assert(calf.reps >= 10 && calf.sets >= 3, JSON.stringify(calf));
  assert(plan.exercises.every(({ reps }) => reps > 6), JSON.stringify(plan.exercises));
});

const allArms=['biceps','triceps','forearms'];
async function fullBlock({minutes=60,recovery='normal',days=6,requested=allArms,venue='home',level='advanced'}={}){
  const eligible=eligiblePlanExercises(fullCatalog,inventory,'full',venue==='home',venue,level).filter(e=>matchesPlanRole(e,'full'));
  const byId=new Map(eligible.map(e=>[e.id,e]));
  const previous=[];
  const coach=createCoach({id:'fixture',async listModels(){return {models:['fixture'],available:true}},
    async generate(_model,_system,input){
      const pick=input.exercises.filter(e=>['front-raise','shrug','biceps-curl'].includes(e.family));
      return {name:'Home',summary:'Full body',exercises:(pick.length?pick:input.exercises).slice(0,3).map(({id})=>({exerciseId:id,sets:1,reps:8,restSec:90}))};
    }});
  for(let variant=0;variant<days;variant++){
    const retained=new Set(previous.flatMap(p=>p.exercises.map(e=>e.exerciseId)));
    for(const g of requested)retained.add(eligible.find(e=>e.primaryMuscle===g).id);
    const exercises=planCandidates(eligible,names,[],retained,venue==='home');
    const day=await coach.plan({model:'fixture',goal:'muscle',venue,trainingLevel:level,minutes,focus:'full',inventory,exercises,
      emphasis:{frequency:'daily',requested,volume:[]},week:{role:'full',variant,days,previous,recovery}});
    assert(day.estimatedMinutes<=minutes);
    const chosen=day.exercises.map(e=>byId.get(e.exerciseId));
    if(venue==='home')assert(chosen.every(e=>e&&supportsEquipment(exerciseRequirements(e),available)));
    assert.equal(new Set(day.exercises.map(e=>e.exerciseId)).size,day.exercises.length);
    assert(day.exercises.every(e=>recovery==='light'?e.sets===1:e.sets>=2));
    for(const g of requested)assert.equal(day.exercises.filter(e=>byId.get(e.exerciseId).primaryMuscle===g)
      .reduce((n,e)=>n+e.sets,0),recovery==='light'?1:2);
    assert(!chosen.some(e=>/elevação frontal|front raise|shrug|encolhimento/i.test(e.name)));
    previous.push(day);
  }
  return {previous,byId};
}

test('six hypertrophy sessions repeat ABC, preserve direct arm work and cover the major groups',async()=>{
  const {previous,byId}=await fullBlock();
  for(const i of [0,1,2]){
    assert.deepEqual(previous[i].exercises,previous[i+3].exercises);
    assert.equal(previous[i+3].week.variation,'repeat');
  }
  const totals={};
  for(const entry of previous.flatMap(p=>p.exercises)){
    const m=byId.get(entry.exerciseId).primaryMuscle;
    const key=m==='lats'?'back':m;
    totals[key]=(totals[key]??0)+entry.sets;
  }
  for(const m of allArms)assert.equal(totals[m],12);
  for(const m of ['chest','back','quads','glutes','hamstrings','shoulders','calves'])assert(totals[m]>=10,m);
});
test('short sessions remove optional movements before sets or reject the time budget',async()=>{
  const {previous}=await fullBlock({minutes:30});
  assert(previous.every(day=>day.exercises.length<8));
  await assert.rejects(fullBlock({minutes:15}),{code:'SESSION_DURATION_TOO_SHORT'});
});
test('only explicit recovery reduces all sets, with or without a gym',async()=>{
  await fullBlock({recovery:'light'});
  await fullBlock({venue:'gym',days:4});
  await fullBlock({days:5,level:'intermediate',requested:[]});
});
test('the load for A follows A, not a more recent C using the same movement',()=>{
  const history=['A','C'].map((routineId,i)=>({routineId,createdAt:i,dateISO:'2026-12-0'+(i+1),
    entries:[{exerciseId:'press',sets:[{done:true,weightKg:i?9:12}]}]}));
  assert.equal(lastLoad(history,'press','A').weightKg,12);
  assert.equal(lastLoad(history,'press','B').weightKg,9);
});

test('home loads allocate four matching plates per pair and include each handle',()=>{
  const pair=homeMovements.get('home-supine-floor-press');
  const single=homeMovements.get('home-single-arm-floor-press');
  const kit=[{name:'barra de haltere',quantity:2,unitWeightKg:1.5},{name:'Anilhas',quantity:2,unitWeightKg:1.25}];
  assert.deepEqual(availableLoads(pair,kit),[[1.5,'']]);
  assert.deepEqual(availableLoads(single,kit),[[1.5,''],[4,'1 × 1.25 kg']]);
  kit[1].quantity=4;
  assert.deepEqual(availableLoads(pair,kit),[[1.5,''],[4,'1 × 1.25 kg']]);
  assert.deepEqual(availableLoads(pair,inventory),[]);
  assert.deepEqual(availableLoads(pair,[{name:'Par de halteres',quantity:1,unitWeightKg:8}]),[[8,'']]);
});
test('history ignores unfinished sets and retains effort across all working sets',()=>{
  const previous=lastLoad([{dateISO:'2026-12-15',entries:[{exerciseId:'a',sets:[
    {done:true,weightKg:8,effort:{rir:1}},{done:true,weightKg:7},{done:false,weightKg:9}]}]}],'a');
  assert.equal(previous.weightKg,7);
  assert.equal(previous.highEffort,true);
});

test('short dumbbell handles require plates and registration suggestions are valid',()=>{
  const name='barras curtas pra montar halteres';
  const pair={id:'pair',name,quantity:2};
  assert.equal(equipmentKey(name),'halter');
  assert.equal(equipmentKey('2 barras curtas para montar halteres'),'halter');
  assert.equal(hasDumbbellPair([pair]),false);
  assert.equal(hasDumbbellPair([pair,{id:'plates',name:'Anilhas',quantity:4}]),true);
  assert.equal(suggestEquipment(name)[0],'Barras para montar halteres');
  assert(suggestEquipment('barras curt').includes('Barras para montar halteres'));
  for(const en of [true,false])for(const {label} of equipmentNames(en))assert(recognizedEquipment(label),label);
});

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

test('one model call plans six days, lighter C, timed core, daily dose and exact repeats',async()=>{
  let calls=0;
  const body=weeklyFixture();
  const coach=weeklyCoach(async (_model,_system,input,schema)=>{
    calls++;
    assert(schema.properties.blocks);
    assert.deepEqual(input.schedule.map(d=>d.block),['A','B','C','A','B','C']);
    assert.equal(input.cycleWeeks,6);
    return {blocks:['A','B','C'].map(block=>({block,exercises:[
      {exerciseId:'invalid',reps:90},{exerciseId:'home-hammer-curl',reps:12},
      {exerciseId:'home-hammer-curl',reps:99},{exerciseId:'home-reverse-crunch',reps:13},
    ]}))};
  });
  const {plans}=await coach.plan(body);
  assert.equal(calls,1);
  const totals=plans.map(p=>p.exercises.reduce((n,e)=>n+e.sets,0));
  assert.deepEqual(totals,[23,21,18,23,21,18]);
  assert(plans[2].estimatedMinutes<plans[1].estimatedMinutes);
  assert(plans[1].estimatedMinutes<plans[0].estimatedMinutes);
  const weekly={};
  for(const [i,p] of plans.entries()){
    assert(p.estimatedMinutes<=60);
    const phase=i%3;
    assert.equal(p.week.phase,phase);
    assert.deepEqual(p.exercises,plans[phase].exercises);
    if(i>=3)assert.equal(p.week.variation,'repeat');
    const byMuscle={};
    for(const move of p.exercises){
      const item=body.exercises.find(e=>e.id===move.exerciseId);
      assert(item);
      const group=item.muscle==='lats'?'back':item.muscle;
      byMuscle[group]=(byMuscle[group]??0)+move.sets;
      weekly[group]=(weekly[group]??0)+move.sets;
    }
    for(const key of body.emphasis.requested)assert.equal(byMuscle[key],2,key);
    const abs=p.exercises.find(e=>body.exercises.find(c=>c.id===e.exerciseId).muscle==='abs');
    assert.equal(abs.exerciseId,['home-reverse-crunch','home-plank','home-side-plank'][phase]);
    if(phase)assert.equal(abs.seconds,30);
    if(phase===2)assert(p.exercises.some(e=>body.exercises.find(c=>c.id===e.exerciseId).family==='hip-extension'));
    const pull=p.exercises.find(e=>body.exercises.find(c=>c.id===e.exerciseId).resistance==='barra fixa');
    if(pull&&phase===2)assert.equal(pull.reps,4);
  }
  assert.equal(plans[0].exercises.find(e=>e.exerciseId==='home-hammer-curl').reps,12);
  for(const key of ['chest','back','quads','glutes','hamstrings','shoulders','calves'])assert(weekly[key]>=10,key);
});

test('weekly validation rejects invalid schedules, empty provider choices and infeasible budgets',async()=>{
  let calls=0;
  const coach=weeklyCoach(async()=>{calls++;return {blocks:[{block:'A',exercises:[{exerciseId:'alien'}]}]}});
  const body=weeklyFixture();
  await assert.rejects(coach.plan({...body,rotation:{weekdays:[1,1,2,3,4,5]}}));
  await assert.rejects(coach.plan({...body,rotation:null}));
  assert.equal(calls,0);
  await assert.rejects(coach.plan(body),{code:'INVALID_PROVIDER_RESPONSE'});
  const partial=weeklyCoach(async(_,__,input)=>({blocks:[{block:'B',exercises:[{exerciseId:input.exercises[0].id,reps:8}]}]}));
  await assert.rejects(partial.plan({...body,minutes:15}),{code:'SESSION_DURATION_TOO_SHORT'});
  const gym=weeklyFixture('gym',4);
  const {plans}=await partial.plan(gym);
  assert.deepEqual(plans.map(p=>p.week.phase),[0,1,0,1]);
  assert(plans.every(p=>p.estimatedMinutes<=60));
  assert.equal(plans[0].week.accepted,0);
  const light=await partial.plan({...body,week:{...body.week,recovery:'light'}});
  assert(light.plans.every(p=>p.exercises.every(e=>e.sets===1)));
});

test('unknown handle weights expose plate-only assemblies without fabricating a total',()=>{
  const pair=homeMovements.get('home-supine-floor-press');
  assert.equal(availableLoads(pair,inventory).length,0);
  const weights=loosePlates(pair,inventory);
  assert.deepEqual(weights.map(([kg])=>kg),[6,8,10,14,16,18,24]);
  assert(!weights.some(([,side])=>side.includes('× 10 kg')));
  const bar=homeMovements.get('home-ez-curl');
  assert(loosePlates(bar,inventory).some(([kg,side])=>kg===20&&side==='1 × 10 kg'));
  assert(availableLoads(bar,inventory.map(item=>item.id==='ez'?{...item,unitWeightKg:6}:item)).some(([kg])=>kg===26));
});

test('progression respects effort, available increments, all sets and the light block',()=>{
  const exercise=homeMovements.get('home-ez-curl');
  const set={done:true,reps:12,weightKg:12,effort:{rir:3}};
  const ctx={exercise,config:{exerciseId:exercise.id,sets:2,homeLoad:true},routineId:'A',min:10,max:12,
    prescription:{weightKg:14.5,reps:10,reason:{key:'doubleWeight'}},
    inventory:[{name:'Barra W',quantity:1,unitWeightKg:10},{name:'Anilhas',quantity:4,unitWeightKg:1}]};
  function next(sets,extra={}){
    return guidedLoad({...ctx,logs:[{routineId:'A',dateISO:'2026-12-01',entries:[{exerciseId:exercise.id,sets,target:{sets:2}}]}],...extra});
  }
  assert.equal(next([set,set]).weightKg,14);
  assert.equal(next([set,{...set,reps:11}]).weightKg,12);
  assert.equal(next([set,{...set,done:false}]).weightKg,12);
  assert.equal(next([set,{...set,effort:{rir:0}}]).weightKg,12);
  assert.equal(next([set,set],{strained:true}).weightKg,12);
  assert.equal(next([set,set],{calibration:true}).weightKg,12);
  assert.equal(next([set,set],{recovery:true}).weightKg,10);
  assert.equal(next([set,set],{routineId:'C',phase:2}).weightKg,10);
  assert.equal(next([set,set],{inventory}).weightKg,undefined);
  assert.equal(next([set,set],{inventory:ctx.inventory.slice(0,1)}).weightKg,undefined);
});

test('cycle uses completed dates only, applies to its own routines and exits early recovery',()=>{
  const config={cycleRoutineIds:['A'],cycleStart:'2026-12-01',cycleWeeks:4};
  const exercises=new Map([['press',{primaryMuscle:'chest',secondaryMuscles:['triceps']}],['curl',{primaryMuscle:'biceps'}]]);
  const row={done:true,reps:7};
  const logs=['2026-12-01','2026-12-03'].map(dateISO=>({dateISO,routineId:'A',
    entries:['press','curl'].map(exerciseId=>({exerciseId,sets:[row,{...row,done:false}],target:{reps:'8'},warmupSets:[row]}))}));
  const stats=recentWork(logs,exercises,'2026-12-07');
  assert.equal(stats.get('chest').direct,2);
  assert.equal(stats.get('triceps').indirect,2);
  const stage=(date,history=logs)=>cycleStatus(config,date,history,exercises)?.stage;
  assert.equal(stage('2026-11-30'),undefined);
  assert.equal(stage('2026-12-07'),'base');
  assert.equal(stage('2026-12-08',[logs[0],logs[0]]),'build');
  assert.equal(stage('2026-12-08'),'early');
  assert.equal(stage('2026-12-14'),'early');
  assert.equal(stage('2026-12-15'),'build');
  assert.equal(stage('2026-12-22'),'recovery');
  assert.equal(stage('2026-12-29'),'complete');
  assert.equal(sessionStage({id:'B',trainingPhase:0},config,'2026-12-08',logs,exercises),undefined);
  assert.equal(sessionStage({id:'A',trainingPhase:0},config,'2026-12-08',logs,exercises),'early');
});

test('weekly model can place glutes on A and move calves to B while preserving frequency',async()=>{
  const body=weeklyFixture();
  const coach=weeklyCoach(async()=>({blocks:[
    {block:'A',exercises:[{exerciseId:'home-weighted-glute-bridge',reps:7},{exerciseId:'home-dumbbell-rdl',reps:8}]},
    {block:'B',exercises:[{exerciseId:'home-dumbbell-rdl',reps:10},{exerciseId:'home-standing-calf',reps:12}]},
    {block:'C',exercises:[{exerciseId:'home-weighted-glute-bridge',reps:12},{exerciseId:'home-standing-calf',reps:12}]}
  ]}));
  const {plans}=await coach.plan(body);
  assert(plans[0].week.fromModel.includes('home-weighted-glute-bridge'));
  assert(!plans[0].exercises.some(e=>e.exerciseId==='home-standing-calf'));
  assert(plans[1].week.fromModel.includes('home-standing-calf'));
  assert(plans[2].week.fromModel.includes('home-standing-calf'));
});

test('manual loads keep reps, counterweights invert progression and recovery', () => {
  const set = {done:true,reps:9,weightKg:10,effort:{rir:4}};
  const run = (id,homeLoad,recovery=false,sets=[set,set]) => guidedLoad({
    config:{sets:2,homeLoad},exercise:homeMovements.get(id)??{id},inventory,
    prescription:{weightKg:12.5,reps:7,reason:{key:'doubleWeight'}},
    min:7,max:9,routineId:'A',phase:0,recovery,
    logs:[{routineId:'A',dateISO:'2026-12-18',entries:[{exerciseId:id,sets,target:{sets:2}}]}],
  });
  assert.equal(run('ds-0015',false).weightKg,7.5);
  assert.equal(run('ds-0015',false,true).weightKg,12.5);
  assert.equal(run('ds-0015',false,false,[set,{...set,effort:{rir:0}}]).weightKg,10);
  const unconfirmed=run('home-supine-floor-press',true);
  assert.equal(unconfirmed.weightKg,undefined);
  assert.equal(unconfirmed.reps,9);
});

test('all providers share the same catalog, volume, wrist rotation and venue rules', async () => {
  const {coachName,hasCoachLabel}=await import('../../web/src/lib/coach-names.ts');
  const {catalogMuscles}=await import('../../web/src/lib/catalog-muscles.ts');
  const {movementIdentity}=await import('../../../packages/core/src/coach-movements.ts');
  const byId=id=>dataset.find(ex=>ex.id===id);
  assert.equal(movementIdentity(byId('ds-0079')),movementIdentity(byId('ds-0082')));
  for(const id of ['ds-0079','ds-0082','ds-0088','ds-0607'])assert.deepEqual(catalogMuscles(byId(id)).secondaryMuscles,[]);
  assert.deepEqual(catalogMuscles(byId('ds-0178')).secondaryMuscles,['traps']);
  const custom={...byId('ds-0088'),custom:true};
  assert.equal(catalogMuscles(custom),custom);
  assert.equal(catalogMuscles({...custom,id:'agachamento-summo',custom:false,primaryMuscle:'glutes'}).primaryMuscle,'quads');
  for(const venue of ['home','gym']){
    const body=weeklyFixture(venue);
    body.emphasis.requested=allArms;
    body.exercises=body.exercises.filter(e=>venue==='home'||!e.id.startsWith('home-'));
    const byID=new Map(body.exercises.map(e=>[e.id,e]));
    const wrist=body.exercises.find(e=>e.family==='wrist-extension');
    for(const id of ['ollama','compatible','claude-code','codex-cli','other']){
      const coach=createCoach({id,async listModels(){return {available:true,models:['fixture']}},
        async generate(){
          return {blocks:['A','B','C'].map(block=>({block,exercises:[
            {exerciseId:'invented-id',reps:50},{exerciseId:'home-supine-floor-press',reps:7},{exerciseId:wrist.id,reps:12},{exerciseId:wrist.id,reps:12},
          ]}))};
        }});
      const {plans}=await coach.plan(body);
      const weekly={};
      const wristChoices=[];
      for(const [i,p] of plans.entries()){
        const day={};
        assert.deepEqual(p.exercises,plans[i%3].exercises);
        for(const {exerciseId,sets} of p.exercises){
          const ex=byID.get(exerciseId);
          assert(ex && hasCoachLabel(ex),exerciseId);
          if(ex.id.startsWith('ds-'))assert.notEqual(coachName(ex,false),ex.name);
          const muscle=ex.muscle==='lats'?'back':ex.muscle;
          day[muscle]=(day[muscle]??0)+sets;
          weekly[muscle]=(weekly[muscle]??0)+sets;
          if(muscle==='forearms')wristChoices.push(ex);
        }
        for(const m of allArms)assert.equal(day[m],2);
      }
      for(const m of ['quads','chest','back',...allArms])assert.equal(weekly[m],12,id+' '+m);
      assert.notEqual(wristChoices[0].family,wristChoices[1].family);
      if(venue==='gym')assert.equal(new Set(wristChoices.map(movementIdentity)).size,3);
      else {
        const presses=plans.slice(0,3).map(p=>p.exercises.find(e=>byID.get(e.exerciseId).family==='chest-press').exerciseId);
        assert.deepEqual(presses,['home-supine-floor-press','home-neutral-floor-press','home-single-arm-floor-press']);
      }
    }
  }
});
